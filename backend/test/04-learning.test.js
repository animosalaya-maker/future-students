import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PDF, as, dateIn, notificationsOf, q, setup, teardown, upload } from './helpers.js';

before(setup);
after(teardown);

const id = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id;
const section = async (cls, name) => (await q('SELECT s.id FROM sections s JOIN classes c ON c.id = s.class_id WHERE c.name = $1 AND s.name = $2', [cls, name]))[0].id;
const subject = async (name) => (await q('SELECT id FROM subjects WHERE name = $1', [name]))[0].id;

describe('homework', () => {
  let asg; let sec1A; let math;
  before(async () => { sec1A = await section('الصف الأول', 'A'); math = await subject('رياضيات'); });

  it('teacher sends homework with a PDF → students and parents notified, logged for the principal', async () => {
    const t = await as('teacher.math@demo-school.test');
    const f = await upload(t, 'worksheet.pdf', 'application/pdf', PDF);
    const r = await t.post('/api/assignments', {
      section_id: sec1A, subject_id: math, title: 'تمارين الجمع', description: 'حل التمارين 1-10',
      due_at: new Date(Date.now() + 3 * 86400000).toISOString(), file_ids: [f.id],
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    asg = r.body;
    assert.ok(asg.published_at);
    for (const email of ['student1@demo-school.test', 'student2@demo-school.test', 'parent@demo-school.test', 'parent2@demo-school.test']) {
      assert.ok((await notificationsOf(email)).some((n) => n.type === 'assignment_created' && n.data.assignment_id === asg.id), email);
    }
    assert.ok(!(await notificationsOf('student3@demo-school.test')).some((n) => n.data.assignment_id === asg.id), 'other class not notified');
    const log = (await (await as('principal@demo-school.test')).get(`/api/audit?entity_id=${asg.id}`)).body;
    assert.equal(log[0].action, 'assignment.created');
    assert.equal(log[0].actor_name, 'الآنسة ليلى (رياضيات)');
  });

  it('rejects uploads that are not really the declared type', async () => {
    const t = await as('teacher.math@demo-school.test');
    await assert.rejects(upload(t, 'evil.pdf', 'application/pdf', Buffer.from('MZ\x90\x00 not a pdf')), /file_type_not_allowed/);
  });

  it('appears for the student, the parent and the class page; other classes cannot see it', async () => {
    const s = await as('student1@demo-school.test');
    assert.ok((await s.get('/api/assignments')).body.some((a) => a.id === asg.id));
    const p = await as('parent@demo-school.test');
    assert.ok((await p.get(`/api/assignments?student_id=${await id('student1@demo-school.test')}`)).body.some((a) => a.id === asg.id));
    const other = await as('student3@demo-school.test');
    assert.ok(!(await other.get('/api/assignments')).body.some((a) => a.id === asg.id));
    assert.equal((await other.get(`/api/assignments/${asg.id}`)).status, 404);
    const detail = (await s.get(`/api/assignments/${asg.id}`)).body;
    assert.equal(detail.attachments.length, 1);
    assert.equal((await s.get(`/api/files/${detail.attachments[0].id}/link`)).status, 200);
    assert.equal((await other.get(`/api/files/${detail.attachments[0].id}/link`)).status, 403);
  });

  it('student submits a solution with an image; teacher sees who did and did not submit, grades it', async () => {
    const s = await as('student1@demo-school.test');
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const img = await upload(s, 'answer.png', 'image/png', png);
    const sub = await s.post(`/api/assignments/${asg.id}/submit`, { answer_text: 'الحل', file_ids: [img.id] });
    assert.equal(sub.status, 201);
    assert.equal(sub.body.status, 'submitted');
    assert.ok((await notificationsOf('teacher.math@demo-school.test')).some((n) => n.type === 'submission_received'));

    const t = await as('teacher.math@demo-school.test');
    const d = (await t.get(`/api/assignments/${asg.id}`)).body;
    const yes = d.students.filter((x) => x.submission_id).map((x) => x.full_name);
    const no = d.students.filter((x) => !x.submission_id).map((x) => x.full_name);
    assert.deepEqual(yes, ['يوسف الطالب']);
    assert.deepEqual(no, ['مريم الطالبة']);
    assert.equal(d.students.find((x) => x.submission_id).files.length, 1);

    const tooHigh = await t.post(`/api/assignments/${asg.id}/submissions/${sub.body.id}/grade`, { score: 101 });
    assert.equal(tooHigh.body.error.code, 'score_above_max');
    const g = await t.post(`/api/assignments/${asg.id}/submissions/${sub.body.id}/grade`, { score: 90, feedback: 'ممتاز' });
    assert.equal(g.body.status, 'graded');
    const p = await as('parent@demo-school.test');
    const file = (await p.get(`/api/grades/student/${await id('student1@demo-school.test')}`)).body;
    assert.equal(file.subjects[0].items[0].score, 90);
    assert.equal(file.subjects[0].percent, 90);
    assert.equal((await s.post(`/api/assignments/${asg.id}/submit`, { answer_text: 'changed' })).body.error.code, 'already_graded');
  });

  it('reminds students who have not submitted before the due date', async () => {
    const { runDueReminders } = await import('../src/scheduler.js');
    const t = await as('teacher.math@demo-school.test');
    const soon = (await t.post('/api/assignments', { section_id: sec1A, subject_id: math, title: 'واجب سريع', due_at: new Date(Date.now() + 3 * 3600000).toISOString() })).body;
    const s1 = await as('student1@demo-school.test');
    await s1.post(`/api/assignments/${soon.id}/submit`, { answer_text: 'done' });
    await runDueReminders();
    const remindedMaryam = (await notificationsOf('student2@demo-school.test')).some((n) => n.type === 'assignment_due_soon' && n.data.assignment_id === soon.id);
    const remindedYusuf = (await notificationsOf('student1@demo-school.test')).some((n) => n.type === 'assignment_due_soon' && n.data.assignment_id === soon.id);
    assert.equal(remindedMaryam, true);
    assert.equal(remindedYusuf, false);
    await runDueReminders();
    const count = (await notificationsOf('student2@demo-school.test')).filter((n) => n.type === 'assignment_due_soon' && n.data.assignment_id === soon.id).length;
    assert.equal(count, 1, 'sent only once');
  });
});

describe('timetable', () => {
  it('shows the six-period day from the spec for a student', async () => {
    const s = await as('student1@demo-school.test');
    let d; for (let i = 0; i < 7; i++) { d = await dateIn(i); if (new Date(`${d}T12:00:00Z`).getUTCDay() <= 4) break; }
    const r = (await s.get(`/api/timetables/my?date=${d}`)).body;
    assert.deepEqual(r.periods.map((p) => p.subject_name), ['رياضيات', 'علوم', 'عربي', 'رياضيات', 'عربي', 'إنجليزي']);
    assert.equal(r.periods[0].teacher_name, 'الآنسة ليلى (رياضيات)');
    assert.equal(r.periods[0].room_name, 'غرفة 101');
  });

  it('a one-day change notifies students, parents and teachers and replaces that period only on that date', async () => {
    const principal = await as('principal@demo-school.test');
    const sec = await section('الصف الأول', 'A');
    let d; for (let i = 1; i < 8; i++) { d = await dateIn(i); if (new Date(`${d}T12:00:00Z`).getUTCDay() <= 4) break; }
    const r = await principal.post(`/api/timetables/section/${sec}/periods`, {
      specific_date: d, period_no: 2, subject_id: await subject('إنجليزي'), teacher_user_id: await id('teacher.lang@demo-school.test'), starts_at: '09:00', ends_at: '09:45',
    });
    // teacher.lang is free at 09:00? she teaches 1A periods 3,5,6 only, so yes
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const s = await as('student1@demo-school.test');
    const day = (await s.get(`/api/timetables/my?date=${d}`)).body.periods;
    assert.equal(day.find((p) => p.period_no === 2).subject_name, 'إنجليزي');
    assert.equal(day.length, 6);
    for (const email of ['student1@demo-school.test', 'parent@demo-school.test', 'teacher.lang@demo-school.test']) {
      assert.ok((await notificationsOf(email)).some((n) => n.type === 'timetable_changed'), email);
    }
  });

  it('refuses double-booking a teacher', async () => {
    const principal = await as('principal@demo-school.test');
    const sec1B = await section('الصف الأول', 'B');
    const r = await principal.post(`/api/timetables/section/${sec1B}/periods`, {
      day_of_week: 0, period_no: 1, subject_id: await subject('رياضيات'), teacher_user_id: await id('teacher.math@demo-school.test'), starts_at: '08:15', ends_at: '09:00',
    });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'teacher_clash');
  });

  it('teachers cannot edit the timetable', async () => {
    const t = await as('teacher.math@demo-school.test');
    const sec = await section('الصف الأول', 'A');
    assert.equal((await t.put(`/api/timetables/section/${sec}`, { periods: [] })).status, 403);
  });
});

describe('exams', () => {
  it('auto-grades objective questions, teacher grades the written one, results published to parents', async () => {
    const t = await as('teacher.math@demo-school.test');
    const sec = await section('الصف الأول', 'A');
    const e = (await t.post('/api/exams', {
      section_id: sec, subject_id: await subject('رياضيات'), title: 'اختبار قصير', duration_minutes: 20,
      starts_at: new Date(Date.now() - 60000).toISOString(), ends_at: new Date(Date.now() + 3600000).toISOString(),
      questions: [
        { type: 'mcq', prompt: '2+2', options: ['3', '4', '5'], correct_answer: 1, points: 2 },
        { type: 'true_false', prompt: '5>3', correct_answer: true, points: 1 },
        { type: 'text', prompt: 'اشرح الجمع', points: 3 },
      ],
    })).body;
    assert.equal(e.status, 'draft');
    const s = await as('student1@demo-school.test');
    assert.equal((await s.post(`/api/exams/${e.id}/start`)).status, 404, 'drafts are invisible to students');
    await t.post(`/api/exams/${e.id}/publish`);
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'exam_scheduled'));

    const before = (await s.get(`/api/exams/${e.id}`)).body;
    assert.equal(before.questions.length, 0, 'questions hidden until the attempt starts');
    const attempt = (await s.post(`/api/exams/${e.id}/start`)).body;
    const qs = (await s.get(`/api/exams/${e.id}`)).body.questions;
    assert.equal(qs.length, 3);
    assert.ok(qs.every((x) => x.correct_answer === undefined), 'answers never sent to students');
    const [mcq, tf, text] = qs;
    await s.put(`/api/exams/attempts/${attempt.id}/answers`, { answers: { [mcq.id]: 1 } });
    const sub = await s.post(`/api/exams/attempts/${attempt.id}/submit`, { answers: { [tf.id]: false, [text.id]: 'الجمع هو...' } });
    assert.equal(sub.body.status, 'submitted');
    assert.equal(sub.body.auto_score, undefined, 'score hidden until results are published');
    assert.equal((await s.post(`/api/exams/${e.id}/start`)).body.error.code, 'no_attempts_left');

    assert.equal((await t.post(`/api/exams/${e.id}/publish-results`)).body.error.code, 'ungraded_attempts');
    const graded = await t.post(`/api/exams/attempts/${attempt.id}/grade`, { scores: { [text.id]: 2.5 } });
    assert.equal(graded.body.auto_score, 2);
    assert.equal(graded.body.total_score, 4.5);
    assert.equal((await t.post(`/api/exams/${e.id}/publish-results`)).body.published, 1);
    const mine = (await s.get(`/api/exams/attempts/${attempt.id}`)).body;
    assert.equal(mine.total_score, 4.5);
    const p = await as('parent@demo-school.test');
    const grades = (await p.get(`/api/grades/student/${await id('student1@demo-school.test')}`)).body;
    assert.ok(grades.subjects[0].items.some((g) => g.source === 'exam' && g.score === 4.5 && g.max_score === 6));
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'exam_results'));
  });
});

describe('attendance', () => {
  it('records daily attendance with who recorded it and notifies parents of absences', async () => {
    const t = await as('teacher.math@demo-school.test');
    const sec = await section('الصف الأول', 'A');
    const today = await dateIn(0);
    const r = await t.post('/api/attendance', {
      section_id: sec, date: today,
      records: [{ student_user_id: await id('student1@demo-school.test'), status: 'present' }, { student_user_id: await id('student2@demo-school.test'), status: 'absent' }],
    });
    assert.equal(r.status, 201);
    assert.equal(r.body[1].recorded_by, await id('teacher.math@demo-school.test'));
    assert.ok((await notificationsOf('parent2@demo-school.test')).some((n) => n.type === 'absence_recorded'));
    assert.ok(!(await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'absence_recorded'));
    const p2 = await as('parent2@demo-school.test');
    const hist = (await p2.get(`/api/attendance/student/${await id('student2@demo-school.test')}`)).body;
    assert.equal(hist.summary.absent, 1);
    // changing a mark is audited
    await t.post('/api/attendance', { section_id: sec, date: today, records: [{ student_user_id: await id('student2@demo-school.test'), status: 'late' }] });
    const log = await q("SELECT details FROM audit_logs WHERE action = 'attendance.changed' ORDER BY id DESC LIMIT 1");
    assert.equal(log[0].details.from, 'absent');
    assert.equal(log[0].details.to, 'late');
  });

  it('a teacher cannot take attendance for a class they do not teach', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.post('/api/users', { full_name: 'New Teacher', email: 'newteacher@test.example', password: 'Teach1234', roles: ['teacher'] });
    const { login, request } = await import('./helpers.js');
    const token = await login('newteacher@test.example', 'Teach1234');
    const sec2A = await section('الصف الثاني', 'A');
    const r = await request('POST', '/api/attendance', { token, body: { section_id: sec2A, date: await dateIn(0), records: [{ student_user_id: await id('student3@demo-school.test'), status: 'present' }] } });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'not_assigned_to_section');
  });
});

describe('teacher monitoring', () => {
  it('shows per-teacher activity and plan completion; teacher activity log comes from the audit log', async () => {
    const principal = await as('principal@demo-school.test');
    const rows = (await principal.get('/api/monitoring/teachers')).body;
    const math = rows.find((r) => r.full_name === 'الآنسة ليلى (رياضيات)');
    assert.equal(math.assignments_total, 2);
    assert.equal(math.exams_total, 1);
    assert.ok(math.last_assignment_at);
    assert.ok(math.attendance_records >= 2);
    assert.equal(math.teaching.length, 4);
    assert.equal(math.planned_assignments, 48);
    assert.equal(typeof math.plan_completion, 'number');
    const detail = (await principal.get(`/api/monitoring/teachers/${math.id}`)).body;
    assert.ok(detail.activity.some((a) => a.action === 'assignment.created'));
    assert.equal(detail.plan.find((p) => p.section_name === 'الصف الأول – A').assignments_given, 2);
    assert.equal((await (await as('teacher.math@demo-school.test')).get('/api/monitoring/teachers')).status, 403);
    assert.equal((await (await as('supervisor@demo-school.test')).get('/api/monitoring/teachers')).status, 200);
  });

  it('institution overview report', async () => {
    const principal = await as('principal@demo-school.test');
    const r = (await principal.get('/api/reports/overview')).body;
    assert.equal(r.students, 3);
    assert.equal(r.teachers, 4); // 3 demo teachers + one created in the attendance test
    assert.equal(r.attendance_today.present, 1);
  });
});

describe('messages and announcements', () => {
  it('students cannot message; parents can message their child’s teacher; reports go to moderators', async () => {
    const s = await as('student1@demo-school.test');
    const teacher = await id('teacher.math@demo-school.test');
    assert.equal((await s.post('/api/messages', { recipient_user_id: teacher, body: 'hi' })).status, 403);
    const p = await as('parent@demo-school.test');
    const sent = await p.post('/api/messages', { recipient_user_id: teacher, body: 'السلام عليكم' });
    assert.equal(sent.status, 201);
    assert.equal((await p.post('/api/messages', { recipient_user_id: await id('student2@demo-school.test'), body: 'hi' })).status, 403, 'no parent → other child messages');
    assert.equal((await p.post('/api/messages', { recipient_user_id: await id('parent2@demo-school.test'), body: 'hi' })).status, 403);
    const t = await as('teacher.math@demo-school.test');
    const conv = (await t.get('/api/messages/conversations')).body;
    assert.equal(conv[0].unread, 1);
    await t.post(`/api/messages/${sent.body.id}/report`, { reason: 'test report' });
    const principal = await as('principal@demo-school.test');
    const reports = (await principal.get('/api/messages/reports?status=open')).body;
    assert.equal(reports.length, 1);
    await principal.post(`/api/messages/reports/${reports[0].id}/resolve`, { action: 'hide_message' });
    assert.equal((await t.get(`/api/messages/with/${await id('parent@demo-school.test')}`)).body.length, 0);
  });

  it('teachers announce only to their own classes; class announcements reach students and parents', async () => {
    const t = await as('teacher.science@demo-school.test');
    assert.equal((await t.post('/api/announcements', { scope: 'institution', title: 'Hi all', body: 'x' })).status, 403);
    const sec = await section('الصف الأول', 'A');
    const r = await t.post('/api/announcements', { scope: 'section', section_id: sec, title: 'رحلة علمية', body: 'يوم الخميس' });
    assert.equal(r.status, 201);
    assert.ok((await notificationsOf('parent2@demo-school.test')).some((n) => n.type === 'announcement'));
    const other = await as('student3@demo-school.test');
    assert.ok(!(await other.get('/api/announcements')).body.some((a) => a.id === r.body.id));
  });
});

describe('excel import', () => {
  it('imports students with a per-row report and skips duplicates', async () => {
    const ExcelJS = (await import('exceljs')).default;
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Students');
    ws.addRow(['الاسم', 'البريد', 'الدور', 'رقم الطالب', 'الشعبة']);
    ws.addRow(['طالب مستورد', 'imp1@test.example', 'طالب', 'S-5001', 'الصف الثاني – B']);
    ws.addRow(['طالب مكرر', 'student1@demo-school.test', 'طالب', 'S-5002', 'الصف الثاني – B']);
    ws.addRow(['شعبة خاطئة', 'imp3@test.example', 'طالب', 'S-5003', 'الصف العاشر – Z']);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    const staff = await as('staff@demo-school.test');
    const form = new FormData();
    form.append('file', new Blob([buf]), 'students.xlsx');
    const { request } = await import('./helpers.js');
    const dry = await request('POST', '/api/users/import?dry_run=true', { token: staff.token, form });
    assert.equal(dry.body.created, 1);
    assert.equal((await q("SELECT count(*)::int AS n FROM users WHERE email = 'imp1@test.example'"))[0].n, 0, 'dry run writes nothing');
    const form2 = new FormData();
    form2.append('file', new Blob([buf]), 'students.xlsx');
    const r = await request('POST', '/api/users/import', { token: staff.token, form: form2 });
    assert.equal(r.status, 200);
    assert.equal(r.body.created, 1);
    assert.equal(r.body.failed, 2);
    assert.deepEqual(r.body.results.filter((x) => !x.ok).map((x) => x.error), ['duplicate_account', 'unknown_section']);
    assert.ok(r.body.results[0].temporary_password);
    const sec2B = await section('الصف الثاني', 'B');
    const list = (await staff.get(`/api/users?section_id=${sec2B}`)).body;
    assert.ok(list.some((u) => u.full_name === 'طالب مستورد'));
  });
});

describe('follow-ups from the mobile app', () => {
  it('teacher grades a student who never submitted; student lists own exam attempts', async () => {
    const t = await as('teacher.math@demo-school.test');
    const sec = await section('الصف الأول', 'A');
    const a = (await t.post('/api/assignments', { section_id: sec, subject_id: await subject('رياضيات'), title: 'ورقة صفية', due_at: new Date(Date.now() + 86400000).toISOString() })).body;
    const maryam = await id('student2@demo-school.test');
    const g = await t.post(`/api/assignments/${a.id}/students/${maryam}/grade`, { score: 0, feedback: 'لم يسلم' });
    assert.equal(g.status, 200, JSON.stringify(g.body));
    assert.equal(g.body.status, 'graded');
    const s = await as('student1@demo-school.test');
    const exams = (await s.get('/api/exams')).body;
    const done = exams.find((e) => e.my_last_attempt_id);
    assert.ok(done);
    const mine = (await s.get(`/api/exams/${done.id}/my-attempts`)).body;
    assert.equal(mine.length, 1);
    assert.equal(mine[0].total_score, 4.5);
  });
});
