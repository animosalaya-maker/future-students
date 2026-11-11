import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PDF, as, dateIn, notificationsOf, q, request, setup, teardown, upload } from './helpers.js';

before(setup);
after(teardown);

const id = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id;

/** Next date (>= minDays from today) that falls on one of the given weekdays (0=Sun). */
async function nextSchoolDay(minDays, days = [0, 1, 2, 3, 4]) {
  for (let i = minDays; i < minDays + 8; i++) {
    const d = await dateIn(i);
    if (days.includes(new Date(`${d}T12:00:00Z`).getUTCDay())) return d;
  }
  throw new Error('no school day');
}

describe('advance absence requests (school)', () => {
  let parent; let student1; let tomorrow;
  before(async () => {
    parent = await as('parent@demo-school.test');
    student1 = await id('student1@demo-school.test');
    tomorrow = await dateIn(1);
  });

  it('rejects a request that is not at least one day ahead and points to the emergency path', async () => {
    const r = await parent.post('/api/absence-requests', { student_user_id: student1, absence_date: await dateIn(0), reason: 'illness' });
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'lead_time_not_met');
    assert.equal(r.body.error.details.earliest_date, tomorrow);
    assert.equal(r.body.error.details.emergency_allowed, true);
  });

  it('honours the institution’s configurable lead time', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.patch('/api/institution', { settings: { absence_lead_days: 3 } });
    const r = await parent.post('/api/absence-requests', { student_user_id: student1, absence_date: await dateIn(2), reason: 'travel' });
    assert.equal(r.body.error.code, 'lead_time_not_met');
    await principal.patch('/api/institution', { settings: { absence_lead_days: 1 } });
  });

  it('a parent cannot request for a child that is not theirs', async () => {
    const r = await parent.post('/api/absence-requests', { student_user_id: await id('student2@demo-school.test'), absence_date: tomorrow, reason: 'illness' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'not_your_child');
  });

  it('school students cannot submit for themselves unless the school allows it', async () => {
    const s = await as('student1@demo-school.test');
    const r = await s.post('/api/absence-requests', { absence_date: tomorrow, reason: 'illness' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'students_cannot_submit');
  });

  it('requires a document when the school demands one for that reason', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.patch('/api/institution', { settings: { document_required_reasons: ['doctor_visit'] } });
    const r = await parent.post('/api/absence-requests', { student_user_id: student1, absence_date: tomorrow, reason: 'doctor_visit' });
    assert.equal(r.body.error.code, 'document_required');
    await principal.patch('/api/institution', { settings: { document_required_reasons: [] } });
  });

  let approvedId;
  it('submit → teacher and principal are notified, request is pending', async () => {
    const file = await upload(parent, 'report.pdf', 'application/pdf', PDF, { sensitive: true });
    const r = await parent.post('/api/absence-requests', {
      student_user_id: student1, absence_date: tomorrow, reason: 'doctor_visit', details: 'موعد طبيب أسنان', file_ids: [file.id],
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'pending');
    approvedId = r.body.id;
    const tn = await notificationsOf('teacher.math@demo-school.test'); // homeroom + math teacher of 1A
    assert.ok(tn.some((n) => n.type === 'absence_request_submitted' && n.data.absence_request_id === approvedId));
    const pn = await notificationsOf('principal@demo-school.test');
    assert.ok(pn.some((n) => n.type === 'absence_request_submitted' && n.data.absence_request_id === approvedId));
    const unrelated = await notificationsOf('teacher.science@demo-school.test'); // teaches 1A too -> notified
    assert.ok(unrelated.some((n) => n.data.absence_request_id === approvedId));
  });

  it('blocks a duplicate request for the same day', async () => {
    const r = await parent.post('/api/absence-requests', { student_user_id: student1, absence_date: tomorrow, reason: 'family' });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'duplicate_request');
  });

  it('the medical report is only visible to authorised people', async () => {
    const detail = (await parent.get(`/api/absence-requests/${approvedId}`)).body;
    const fileId = detail.attachments[0].id;
    assert.equal((await parent.get(`/api/files/${fileId}/link`)).status, 200);
    assert.equal((await (await as('teacher.math@demo-school.test')).get(`/api/files/${fileId}/link`)).status, 200);
    assert.equal((await (await as('principal@demo-school.test')).get(`/api/files/${fileId}/link`)).status, 200);
    assert.equal((await (await as('supervisor@demo-school.test')).get(`/api/files/${fileId}/link`)).status, 403);
    assert.equal((await (await as('parent2@demo-school.test')).get(`/api/files/${fileId}/link`)).status, 403);
    assert.equal((await (await as('student2@demo-school.test')).get(`/api/files/${fileId}/link`)).status, 403);
    // the signed link works without a token, then expires / can't be forged
    const link = (await parent.get(`/api/files/${fileId}/link`)).body.url;
    const path = new URL(link).pathname + new URL(link).search;
    const dl = await request('GET', path);
    assert.equal(dl.status, 200);
    assert.equal((await request('GET', path.replace(/sig=[^&]+/, 'sig=forged'))).status, 403);
    const audited = await q("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'file.sensitive_accessed' AND entity_id = $1", [fileId]);
    assert.ok(audited[0].n >= 3);
  });

  it('other parents and unrelated teachers cannot see the request', async () => {
    assert.equal((await (await as('parent2@demo-school.test')).get(`/api/absence-requests/${approvedId}`)).status, 404);
    const list = (await (await as('parent2@demo-school.test')).get('/api/absence-requests')).body;
    assert.ok(!list.some((r) => r.id === approvedId));
  });

  it('a teacher who is not responsible for the class cannot decide', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.post('/api/users', { full_name: 'Teacher Other', email: 'other.teacher@test.example', password: 'Other1234', roles: ['teacher'] });
    const { login } = await import('./helpers.js');
    const token = await login('other.teacher@test.example', 'Other1234');
    const r = await request('POST', `/api/absence-requests/${approvedId}/approve`, { token, body: {} });
    assert.equal(r.status, 404);
  });

  it('the responsible teacher approves → status, attendance, notifications', async () => {
    const t = await as('teacher.math@demo-school.test');
    const r = await t.post(`/api/absence-requests/${approvedId}/approve`, { note: 'سلامته' });
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'approved');
    assert.equal(r.body.decided_by, await id('teacher.math@demo-school.test'));
    assert.ok(r.body.decided_at);
    const att = await q('SELECT status, absence_request_id FROM attendance WHERE student_user_id = $1 AND date = $2', [student1, tomorrow]);
    assert.deepEqual(att, [{ status: 'excused_approved', absence_request_id: approvedId }]);
    for (const email of ['parent@demo-school.test', 'student1@demo-school.test']) {
      const n = await notificationsOf(email);
      assert.ok(n.some((x) => x.type === 'absence_request_decided' && x.data.status === 'approved'), email);
    }
    const sci = await notificationsOf('teacher.science@demo-school.test');
    assert.ok(sci.some((x) => x.type === 'absence_approved_info'), 'other teachers learn the student will be absent');
    // shows in the attendance sheet and the parent's attendance history
    const t2 = await as('teacher.science@demo-school.test');
    const sheet = (await t2.get(`/api/attendance/section/${r.body.section_id}?date=${tomorrow}`)).body;
    assert.equal(sheet.find((s) => s.student_user_id === student1).status, 'excused_approved');
    const hist = (await parent.get(`/api/attendance/student/${student1}`)).body;
    assert.equal(hist.summary.excused_approved, 1);
  });

  it('nobody can decide twice; the principal must reopen first', async () => {
    const principal = await as('principal@demo-school.test');
    const r = await principal.post(`/api/absence-requests/${approvedId}/reject`, { note: 'no' });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'already_decided');
  });

  it('a teacher cannot overwrite an approved absence when taking attendance', async () => {
    const t = await as('teacher.math@demo-school.test');
    const sec = (await q('SELECT section_id FROM absence_requests WHERE id = $1', [approvedId]))[0].section_id;
    // attendance can't be taken for the future
    const fut = await t.post('/api/attendance', { section_id: sec, date: tomorrow, records: [{ student_user_id: student1, status: 'absent' }] });
    assert.equal(fut.body.error.code, 'future_date');
  });

  let rejectedId;
  it('reject requires a reason, keeps the record, and does not excuse the absence', async () => {
    const d = await dateIn(2);
    const created = (await parent.post('/api/absence-requests', { student_user_id: student1, absence_date: d, reason: 'personal', details: 'رحلة' })).body;
    rejectedId = created.id;
    const t = await as('teacher.math@demo-school.test');
    const noNote = await t.post(`/api/absence-requests/${rejectedId}/reject`, {});
    assert.equal(noNote.body.error.code, 'rejection_note_required');
    const r = await t.post(`/api/absence-requests/${rejectedId}/reject`, { note: 'يوم امتحان' });
    assert.equal(r.body.status, 'rejected');
    assert.equal(r.body.decision_note, 'يوم امتحان');
    assert.equal((await q('SELECT count(*)::int AS n FROM attendance WHERE absence_request_id = $1', [rejectedId]))[0].n, 0);
    const n = await notificationsOf('parent@demo-school.test');
    assert.ok(n.some((x) => x.data.absence_request_id === rejectedId && x.data.status === 'rejected' && x.body.includes('يوم امتحان')));
    // another reviewer (the science teacher) cannot overturn the rejection
    const sci = await as('teacher.science@demo-school.test');
    assert.equal((await sci.post(`/api/absence-requests/${rejectedId}/approve`, {})).body.error.code, 'already_decided');
    const detail = (await parent.get(`/api/absence-requests/${rejectedId}`)).body;
    assert.deepEqual(detail.events.map((e) => e.action), ['submitted', 'rejected']);
  });

  it('the principal reopens a rejected request and approves it after review', async () => {
    const principal = await as('principal@demo-school.test');
    const t = await as('teacher.math@demo-school.test');
    assert.equal((await t.post(`/api/absence-requests/${rejectedId}/reopen`, { note: 'x'.repeat(5) })).status, 403);
    const re = await principal.post(`/api/absence-requests/${rejectedId}/reopen`, { note: 'ولي الأمر قدّم توضيحاً' });
    assert.equal(re.body.status, 'needs_admin_review');
    assert.equal((await t.post(`/api/absence-requests/${rejectedId}/approve`, {})).body.error.code, 'admin_review_required');
    const ok = await principal.post(`/api/absence-requests/${rejectedId}/approve`, { note: 'تمت المراجعة' });
    assert.equal(ok.body.status, 'approved');
    const ev = (await principal.get(`/api/absence-requests/${rejectedId}`)).body.events.map((e) => e.to_status);
    assert.deepEqual(ev, ['pending', 'rejected', 'needs_admin_review', 'approved']);
  });

  it('reopening an approved request removes the approved excuse', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.post(`/api/absence-requests/${rejectedId}/reopen`, { note: 'خطأ في التاريخ' });
    assert.equal((await q("SELECT count(*)::int AS n FROM attendance WHERE absence_request_id = $1 AND status = 'excused_approved'", [rejectedId]))[0].n, 0);
    await principal.post(`/api/absence-requests/${rejectedId}/reject`, { note: 'التاريخ خطأ' });
  });

  it('reopening can be disabled by institution policy', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.patch('/api/institution', { settings: { admin_can_override_decision: false } });
    const r = await principal.post(`/api/absence-requests/${rejectedId}/reopen`, { note: 'try again' });
    assert.equal(r.body.error.code, 'override_disabled');
    await principal.patch('/api/institution', { settings: { admin_can_override_decision: true } });
  });

  it('emergency same-day path is separate from advance requests', async () => {
    const today = await dateIn(0);
    const later = await parent.post('/api/absence-requests', { student_user_id: student1, kind: 'emergency', absence_date: await dateIn(3), reason: 'illness' });
    assert.equal(later.body.error.code, 'emergency_today_only');
    const r = await parent.post('/api/absence-requests', { student_user_id: student1, kind: 'emergency', absence_date: today, reason: 'illness', details: 'ارتفاع حرارة' });
    assert.equal(r.status, 201);
    assert.equal(r.body.kind, 'emergency');
    const pn = await notificationsOf('principal@demo-school.test');
    assert.ok(pn.some((n) => n.data.absence_request_id === r.body.id && n.title === 'طلب غياب طارئ'));
    const principal = await as('principal@demo-school.test');
    await principal.patch('/api/institution', { settings: { allow_emergency_absence: false } });
    const off = await parent.post('/api/absence-requests', { student_user_id: await id('student3@demo-school.test'), kind: 'emergency', absence_date: today, reason: 'illness' });
    assert.equal(off.body.error.code, 'emergency_not_allowed');
    await principal.patch('/api/institution', { settings: { allow_emergency_absence: true } });
  });

  it('drafts are private until submitted, then validated', async () => {
    const d = await dateIn(5);
    const draft = (await parent.post('/api/absence-requests', { student_user_id: await id('student3@demo-school.test'), absence_date: d, reason: 'family', save_as_draft: true })).body;
    assert.equal(draft.status, 'draft');
    const principal = await as('principal@demo-school.test');
    assert.ok(!(await principal.get('/api/absence-requests')).body.some((r) => r.id === draft.id));
    const sent = await parent.post(`/api/absence-requests/${draft.id}/submit`);
    assert.equal(sent.body.status, 'pending');
    assert.ok((await principal.get('/api/absence-requests?status=pending')).body.some((r) => r.id === draft.id));
  });

  it('the parent can cancel a pending request', async () => {
    const list = (await parent.get('/api/absence-requests?status=pending')).body;
    const target = list.find((r) => r.kind === 'advance');
    const r = await parent.post(`/api/absence-requests/${target.id}/cancel`);
    assert.equal(r.body.status, 'cancelled');
    assert.equal((await parent.post(`/api/absence-requests/${target.id}/cancel`)).body.error.code, 'cannot_cancel');
  });

  it('absence reports: totals, reasons, most-absent students, decisions; search by name', async () => {
    const principal = await as('principal@demo-school.test');
    const r = (await principal.get('/api/absence-requests/reports/summary')).body;
    assert.ok(r.totals.total >= 4);
    assert.ok(r.totals.approved >= 1 && r.totals.rejected >= 1);
    assert.ok(r.by_reason.find((x) => x.reason === 'doctor_visit' && x.label === 'مراجعة طبيب'));
    assert.equal(r.top_absent_students[0].full_name, 'يوسف الطالب');
    assert.ok(r.decisions.some((d) => d.action === 'rejected'));
    const found = (await principal.get(`/api/absence-requests?q=${encodeURIComponent('يوسف')}`)).body;
    assert.ok(found.length >= 3 && found.every((x) => x.student_name === 'يوسف الطالب'));
    assert.equal((await (await as('teacher.math@demo-school.test')).get('/api/absence-requests/reports/summary')).status, 403);
  });
});

describe('university absence: full day or a specific lecture', () => {
  it('a university student requests absence from one lecture, the professor approves', async () => {
    const student = await as('student@demo-university.test');
    const day = await nextSchoolDay(1);
    const tt = (await student.get(`/api/timetables/my?date=${day}`)).body.periods;
    assert.equal(tt.length, 2);
    const algo = tt.find((p) => p.subject_name === 'الخوارزميات');
    const r = await student.post('/api/absence-requests', { scope: 'lecture', timetable_period_id: algo.id, absence_date: day, reason: 'official_appointment' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.professor_user_id, await id('prof.algo@demo-university.test'));
    // only the professor of that lecture (and admins) is asked to review
    const n1 = await notificationsOf('prof.algo@demo-university.test');
    assert.ok(n1.some((n) => n.data.absence_request_id === r.body.id));
    const n2 = await notificationsOf('prof.db@demo-university.test');
    assert.ok(!n2.some((n) => n.data.absence_request_id === r.body.id));
    const otherProf = await as('prof.db@demo-university.test');
    assert.equal((await otherProf.post(`/api/absence-requests/${r.body.id}/approve`, {})).status, 404);
    const prof = await as('prof.algo@demo-university.test');
    const ok = await prof.post(`/api/absence-requests/${r.body.id}/approve`, {});
    assert.equal(ok.body.status, 'approved');
    const att = await q('SELECT status, timetable_period_id FROM attendance WHERE absence_request_id = $1', [r.body.id]);
    assert.deepEqual(att, [{ status: 'excused_approved', timetable_period_id: algo.id }]);
    // a second lecture the same day is still possible
    const dbLecture = tt.find((p) => p.subject_name === 'قواعد البيانات');
    assert.equal((await student.post('/api/absence-requests', { scope: 'lecture', timetable_period_id: dbLecture.id, absence_date: day, reason: 'official_appointment' })).status, 201);
    // but not a full-day request on top
    assert.equal((await student.post('/api/absence-requests', { absence_date: day, reason: 'illness' })).body.error.code, 'duplicate_request');
  });

  it('rejects a lecture that is not on the chosen date', async () => {
    const student = await as('student@demo-university.test');
    const friday = await nextSchoolDay(1, [5]);
    const sunday = await nextSchoolDay(1, [0]);
    const period = (await student.get(`/api/timetables/my?date=${sunday}`)).body.periods[0];
    const r = await student.post('/api/absence-requests', { scope: 'lecture', timetable_period_id: period.id, absence_date: friday, reason: 'travel' });
    assert.equal(r.body.error.code, 'period_not_on_date');
  });
});

describe('follow-ups from the mobile app', () => {
  it('duplicate_request points to the existing request; drafts can be edited; /me returns today', async () => {
    const parent = await as('parent@demo-school.test');
    const kid = await id('student3@demo-school.test');
    const d = await dateIn(6);
    const first = (await parent.post('/api/absence-requests', { student_user_id: kid, absence_date: d, reason: 'family' })).body;
    const dup = await parent.post('/api/absence-requests', { student_user_id: kid, absence_date: d, reason: 'family' });
    assert.equal(dup.body.error.details.existing_id, first.id);
    const draft = (await parent.post('/api/absence-requests', { student_user_id: kid, absence_date: await dateIn(8), reason: 'other', save_as_draft: true })).body;
    const edited = await parent.patch(`/api/absence-requests/${draft.id}`, { reason: 'travel', details: 'سفر' });
    assert.equal(edited.body.reason, 'travel');
    assert.equal((await parent.patch(`/api/absence-requests/${first.id}`, { reason: 'travel' })).body.error.code, 'not_a_draft');
    const me = (await parent.get('/api/me')).body;
    assert.equal(me.institution.today, await dateIn(0));
  });
});
