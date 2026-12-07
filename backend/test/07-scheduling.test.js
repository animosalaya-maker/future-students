import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { as, dateIn, login, notificationsOf, q, request, setup, teardown } from './helpers.js';

before(setup);
after(teardown);

const id = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id;
const subject = async (name) => (await q("SELECT s.id FROM subjects s JOIN institutions i ON i.id = s.institution_id WHERE s.name = $1 AND i.code = 'demo-school'", [name]))[0].id;
const classId = async (name) => (await q('SELECT id FROM classes WHERE name = $1', [name]))[0].id;
const sections = async () => (await q("SELECT s.id, c.name || ' – ' || s.name AS n FROM sections s JOIN classes c ON c.id = s.class_id JOIN institutions i ON i.id = s.institution_id WHERE i.code = 'demo-school' ORDER BY c.level, s.name"));

/** independent checker: no class or teacher is in two places at once */
function clashes(periods) {
  const seen = new Set(); const out = [];
  for (const p of periods) {
    for (const key of [`s|${p.section_id}|${p.day_of_week}|${p.period_no}`, p.teacher_user_id && `t|${p.teacher_user_id}|${p.day_of_week}|${p.period_no}`].filter(Boolean)) {
      if (seen.has(key)) out.push(key); seen.add(key);
    }
  }
  return out;
}

describe('automatic timetable', () => {
  let principal; let runId;
  before(async () => {
    principal = await as('principal@demo-school.test');
    // every day is a school day in these tests so "today" can be used for attendance checks
    await principal.put('/api/scheduling/settings', { school_days: [0, 1, 2, 3, 4, 5, 6] });
    await principal.put('/api/scheduling/bells', { periods: [1, 2, 3, 4, 5, 6].map((n) => ({ period_no: n, starts_at: `${String(7 + n).padStart(2, '0')}:00`, ends_at: `${String(7 + n).padStart(2, '0')}:45` })) });
  });

  it('teachers cannot generate timetables', async () => {
    const t = await as('teacher.math@demo-school.test');
    assert.equal((await t.post('/api/scheduling/generate', {})).status, 403);
  });

  it('subject plans: weekly hours per class', async () => {
    for (const cls of ['الصف الأول', 'الصف الثاني']) {
      const r = await principal.put(`/api/scheduling/plans/${await classId(cls)}`, { subjects: [
        { subject_id: await subject('رياضيات'), periods_per_week: 6, max_per_day: 2, prefer_morning: true },
        { subject_id: await subject('علوم'), periods_per_week: 4, max_per_day: 1 },
        { subject_id: await subject('عربي'), periods_per_week: 6, max_per_day: 2 },
        { subject_id: await subject('إنجليزي'), periods_per_week: 4, max_per_day: 1 },
      ] });
      assert.equal(r.body.total_periods, 20);
      assert.equal(r.body.week_capacity, 42);
    }
  });

  it('check explains an impossible load before generating', async () => {
    // the language teacher teaches Arabic + English in all 4 classes: 40 periods; cap her at 30
    await principal.put(`/api/scheduling/teachers/${await id('teacher.lang@demo-school.test')}`, { max_periods_per_week: 30 });
    const r = (await principal.post('/api/scheduling/check', {})).body;
    const w = r.warnings.find((x) => x.code === 'teacher_overloaded');
    assert.equal(w.teacher_name, 'الآنسة هدى (عربي وإنجليزي)');
    assert.equal(w.required, 40);
    assert.equal(w.available, 30);
    assert.ok(r.sections.every((s) => s.required === 20 && s.capacity === 42));
  });

  it('generates a clash-free week that respects every teacher limit', async () => {
    const lang = await id('teacher.lang@demo-school.test');
    const sci = await id('teacher.science@demo-school.test');
    // "the English teacher should only come 3 days", "the science teacher can't teach on Sunday mornings"
    const math = await id('teacher.math@demo-school.test');
    await principal.put(`/api/scheduling/teachers/${lang}`, { max_periods_per_week: null, max_periods_per_day: 8 });
    await principal.put(`/api/scheduling/teachers/${math}`, { unavailable: [{ day_of_week: 6 }] }); // never on Saturdays
    await principal.put(`/api/scheduling/teachers/${sci}`, { work_days: [1, 2, 3, 4], unavailable: [{ day_of_week: 2, period_no: 6 }] });
    const r = await principal.post('/api/scheduling/generate', { time_limit_ms: 2400 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    runId = r.body.id;
    assert.equal(r.body.status, 'draft');
    assert.equal(r.body.stats.required, 80);
    assert.equal(r.body.stats.placed, 80, JSON.stringify(r.body.unplaced));
    assert.deepEqual(clashes(r.body.periods), []);
    const sciDays = new Set(r.body.periods.filter((p) => p.teacher_user_id === sci).map((p) => p.day_of_week));
    assert.ok([...sciDays].every((d) => [1, 2, 3, 4].includes(d)));
    assert.ok(!r.body.periods.some((p) => p.teacher_user_id === sci && p.day_of_week === 2 && p.period_no === 6));
    assert.ok(!r.body.periods.some((p) => p.teacher_user_id === math && p.day_of_week === 6));
    assert.ok(Math.max(...[0, 1, 2, 3, 4, 5, 6].map((d) => r.body.periods.filter((p) => p.teacher_user_id === lang && p.day_of_week === d).length)) <= 8);
    // subjects never exceed their daily maximum
    const perDay = new Map();
    for (const p of r.body.periods) { const k = `${p.section_id}|${p.subject_name}|${p.day_of_week}`; perDay.set(k, (perDay.get(k) || 0) + 1); }
    for (const [k, n] of perDay) assert.ok(n <= (k.includes('علوم') || k.includes('إنجليزي') ? 1 : 2), k);
    // no holes inside a class's day; late starts only where unavoidable (e.g. Saturday: one teacher for every class)
    let lateStarts = 0; let holes = 0;
    for (const s of await sections()) {
      for (let d = 0; d < 7; d++) {
        const ps = r.body.periods.filter((p) => p.section_id === s.id && p.day_of_week === d).map((p) => p.period_no).sort((a, b) => a - b);
        if (!ps.length) continue;
        holes += ps[ps.length - 1] - ps[0] + 1 - ps.length;
        if (ps[0] > 1) lateStarts++;
      }
    }
    // the demo school has only 3 teachers for 4 classes over 7 days, so a few late starts can't be avoided;
    // engine quality on realistic data is checked in 07-engine.test.js
    assert.ok(holes <= 2, `holes: ${holes}`);
    assert.ok(lateStarts <= 10, `late starts: ${lateStarts}`);
  });

  it('warns when a teacher works fewer days than a subject needs', async () => {
    const sci = await id('teacher.science@demo-school.test');
    await principal.put(`/api/scheduling/teachers/${sci}`, { work_days: [1, 2, 3] });
    const r = (await principal.post('/api/scheduling/check', {})).body;
    const w = r.warnings.filter((x) => x.code === 'teacher_days_too_few');
    assert.equal(w.length, 4); // science needs 4 days (max 1 a day) in each of the 4 classes
    assert.equal(w[0].teacher_days, 3);
    await principal.put(`/api/scheduling/teachers/${sci}`, { work_days: [1, 2, 3, 4] });
  });

  it('reports what cannot fit when a teacher is limited (e.g. 3 periods a week)', async () => {
    const sci = await id('teacher.science@demo-school.test');
    await principal.put(`/api/scheduling/teachers/${sci}`, { max_periods_per_week: 3, unavailable: [{ day_of_week: 1, period_no: 1 }, { day_of_week: 1, period_no: 2 }] });
    const r = (await principal.post('/api/scheduling/generate', { time_limit_ms: 400 })).body;
    assert.equal(r.periods.filter((p) => p.teacher_user_id === sci).length, 3);
    assert.ok(!r.periods.some((p) => p.teacher_user_id === sci && p.day_of_week === 1 && p.period_no <= 2));
    assert.equal(r.unplaced.reduce((a, u) => a + u.missing, 0), 13);
    assert.ok(r.unplaced.every((u) => u.subject_name === 'علوم' && u.reasons.includes('teacher_overloaded')));
    await principal.post(`/api/scheduling/runs/${r.id}/discard`);
    await principal.put(`/api/scheduling/teachers/${sci}`, { max_periods_per_week: null, unavailable: [] });
  });

  it('applying the draft replaces the timetable, keeps locked periods, and notifies', async () => {
    const sec1A = (await sections())[0].id;
    // lock one existing period of 1A: it must survive the new timetable
    const locked = (await q("SELECT p.id, p.day_of_week, p.period_no FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id WHERE t.section_id = $1 AND p.day_of_week = 5 AND p.period_no = 6", [sec1A]))[0];
    assert.equal(locked, undefined, 'demo has no Friday periods');
    const r = await principal.post(`/api/scheduling/runs/${runId}/apply`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.periods, 80);
    const active = await q("SELECT p.*, t.section_id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active JOIN institutions i ON i.id = t.institution_id WHERE i.code = 'demo-school'");
    assert.equal(active.length, 80);
    assert.deepEqual(clashes(active), []);
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'timetable_changed' && n.title === 'جدول دراسي جديد'));
    assert.equal((await principal.post(`/api/scheduling/runs/${runId}/apply`)).body.error.code, 'run_not_draft');

    // lock a period, regenerate: it stays exactly where it is
    const pick = active.find((p) => p.section_id === sec1A);
    await q('UPDATE timetable_periods SET locked = true WHERE id = $1', [pick.id]);
    const r2 = (await principal.post('/api/scheduling/generate', { section_ids: [sec1A], time_limit_ms: 400 })).body;
    assert.ok(r2.periods.some((p) => p.locked && p.day_of_week === pick.day_of_week && p.period_no === pick.period_no && p.subject_id === pick.subject_id));
    assert.deepEqual(clashes([...r2.periods, ...active.filter((p) => p.section_id !== sec1A)]), [], 'other classes keep their teachers busy');
    await principal.post(`/api/scheduling/runs/${r2.id}/apply`);
    assert.equal((await q('SELECT count(*)::int AS n FROM timetable_periods WHERE id = $1', [pick.id]))[0].n, 1);
  });

  it('a one-off timetable for one week (teacher absent most of that week)', async () => {
    const math = await id('teacher.math@demo-school.test');
    const weekStart = await dateIn(14);
    const weekEnd = await dateIn(20);
    // math teacher comes only on the first day of that week
    await principal.post('/api/teacher-absences', { teacher_user_id: math, starts_on: await dateIn(15), ends_on: weekEnd, auto_assign: false, reason: 'دورة تدريبية' });
    const r = (await principal.post('/api/scheduling/generate', { scope: 'week', week_start: weekStart, time_limit_ms: 800 })).body;
    const firstDow = new Date(`${weekStart}T12:00:00Z`).getUTCDay();
    assert.ok(r.periods.filter((p) => p.teacher_user_id === math).every((p) => p.day_of_week === firstDow));
    assert.ok(r.unplaced.some((u) => u.teacher_id === math));
    const ap = await principal.post(`/api/scheduling/runs/${r.id}/apply`);
    assert.equal(ap.status, 200, JSON.stringify(ap.body));
    // that week shows the special timetable; the week after is back to normal
    const s = await as('student1@demo-school.test');
    const during = (await s.get(`/api/timetables/my?date=${await dateIn(16)}`)).body.periods;
    assert.ok(!during.some((p) => p.teacher_user_id === math));
    const afterWeek = (await s.get(`/api/timetables/my?date=${await dateIn(23)}`)).body.periods;
    assert.ok(afterWeek.length > 0);
  });
});

describe('teacher absent → automatic substitute', () => {
  it('assigns free teachers, tells the class, the substitute sees it and can take attendance', async () => {
    const principal = await as('principal@demo-school.test');
    const sci = await id('teacher.science@demo-school.test');
    const today = await dateIn(0);
    // the demo school is fully booked, so it gets a reserve teacher (no own lessons) like real schools have
    await principal.post('/api/users', { full_name: 'مدرس احتياط', email: 'reserve@test.example', password: 'Demo12345', roles: ['teacher'] });
    await principal.put('/api/scheduling/settings', { max_substitutions_per_teacher_day: 6 });
    const lessons = (await (await as('teacher.science@demo-school.test')).get(`/api/timetables/my?date=${today}`)).body.periods;
    const r = await principal.post('/api/teacher-absences', { teacher_user_id: sci, starts_on: today, ends_on: today, reason: 'مرض' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.lessons, lessons.length);
    if (!lessons.length) return; // science teacher doesn't work today
    const subs = (await principal.get(`/api/substitutions?date=${today}`)).body.filter((x) => x.original_teacher_id === sci);
    assert.equal(subs.length, lessons.length);
    const covered = subs.filter((x) => x.status === 'assigned');
    assert.equal(r.body.assigned, covered.length);
    assert.equal(covered.length, lessons.length, 'every lesson covered');
    // a substitute is never double-booked: not teaching their own lesson at that time
    for (const c of covered) {
      const theirs = (await q(
        `SELECT 1 FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
          WHERE p.teacher_user_id = $1 AND p.specific_date IS NULL AND p.day_of_week = extract(dow FROM $2::date) AND p.starts_at < $4 AND p.ends_at > $3`,
        [c.substitute_teacher_id, today, c.starts_at, c.ends_at]));
      assert.equal(theirs.length, 0);
    }
    const first = covered[0];
    const subEmail = (await q('SELECT email FROM users WHERE id = $1', [first.substitute_teacher_id]))[0].email;
    assert.ok((await notificationsOf(subEmail)).some((n) => n.type === 'substitution_assigned'));
    const student = (await q("SELECT u.email FROM enrollments e JOIN users u ON u.id = e.student_user_id WHERE e.section_id = $1 AND e.status = 'active' LIMIT 1", [first.section_id]))[0];
    if (student) {
      assert.ok((await notificationsOf(student.email)).some((n) => n.type === 'substitution_class'));
      const sp = (await (await as(student.email)).get(`/api/timetables/my?date=${today}`)).body.periods.find((p) => p.id === first.timetable_period_id);
      assert.equal(sp.substitution.status, 'assigned');
      assert.equal(sp.substitution.substitute_teacher_id, first.substitute_teacher_id);
    }
    // the substitute's day shows the cover; the absent teacher's lesson is marked
    const subDay = (await (await as(subEmail)).get(`/api/timetables/my?date=${today}`)).body.periods;
    assert.ok(subDay.some((p) => p.is_substitution && p.substitution_id === first.id));
    const sciDay = (await (await as('teacher.science@demo-school.test')).get(`/api/timetables/my?date=${today}`)).body.periods;
    assert.ok(sciDay.every((p) => p.teacher_absent));
    // substitute may take attendance for that class today
    const stu = (await q("SELECT student_user_id FROM enrollments WHERE section_id = $1 AND status = 'active' LIMIT 1", [first.section_id]))[0];
    if (stu) {
      const att = await (await as(subEmail)).post('/api/attendance', { section_id: first.section_id, date: today, records: [{ student_user_id: stu.student_user_id, status: 'present' }] });
      assert.equal(att.status, 201, JSON.stringify(att.body));
    }
    // candidates for a cover never include busy or absent teachers
    const cands = (await principal.get(`/api/substitutions/${first.id}/candidates`)).body;
    assert.ok(!cands.some((c) => c.teacher_user_id === sci));
    // reassign / free period / cancel
    const free = await principal.post(`/api/substitutions/${first.id}/free`, { note: 'دراسة ذاتية' });
    assert.equal(free.body.status, 'free_period');
    const overlapping = await principal.post('/api/teacher-absences', { teacher_user_id: sci, starts_on: today, ends_on: today });
    assert.equal(overlapping.body.error.code, 'absence_overlaps');
    const cancel = await principal.post(`/api/teacher-absences/${r.body.absence.id}/cancel`);
    assert.equal(cancel.body.cancelled, lessons.length);
    assert.ok((await notificationsOf(subEmail)).some((n) => n.type === 'substitution_cancelled') || covered.length === 1);
  });

  it('only admins manage absences; other teachers see only their own covers', async () => {
    const t = await as('teacher.math@demo-school.test');
    assert.equal((await t.post('/api/teacher-absences', { teacher_user_id: await id('teacher.lang@demo-school.test'), starts_on: await dateIn(1), ends_on: await dateIn(1) })).status, 403);
    assert.equal((await t.get('/api/substitutions')).status, 403);
    assert.equal((await t.get('/api/substitutions/mine')).status, 200);
  });
});

describe('school levels: ready-made K-12 structure and promotion', () => {
  it('creates kindergarten → primary → basic → secondary → baccalaureate (scientific/literary) with weekly plans', async () => {
    const admin = await as('admin@platform.test');
    const inst = (await admin.post('/api/platform/institutions', { name: 'مدرسة المستقبل', code: 'future-k12', type: 'school', timezone: 'Asia/Damascus' })).body;
    await admin.post(`/api/platform/institutions/${inst.id}/principal`, { full_name: 'مدير', email: 'k12@test.example', password: 'K12pass123' });
    const token = await login('k12@test.example', 'K12pass123');
    const call = (m, p, body) => request(m, p, { token, body });
    const r = await call('POST', '/api/scheduling/presets/school_k12', { sections_per_class: 2 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.stages, 5);
    assert.equal(r.body.classes, 16);
    assert.equal(r.body.sections, 32);
    const stages = (await call('GET', '/api/structure/stages')).body;
    assert.deepEqual(stages.map((s) => s.kind), ['kindergarten', 'primary', 'basic', 'secondary', 'baccalaureate']);
    const classes = (await call('GET', '/api/structure/classes')).body;
    assert.deepEqual(classes.filter((c) => c.level === 12).map((c) => c.track).sort(), ['literary', 'scientific']);
    const plans = (await call('GET', '/api/scheduling/plans')).body;
    const baccSci = plans.filter((p) => p.class_name === 'البكالوريا العلمي');
    assert.equal(baccSci.find((p) => p.subject_name === 'رياضيات').periods_per_week, 8);
    // running it again creates nothing new
    const again = (await call('POST', '/api/scheduling/presets/school_k12', { sections_per_class: 2 })).body;
    assert.deepEqual(again, { stages: 0, classes: 0, sections: 0, subjects: 0, plans: 0 });
    // generating without any teachers still builds the class timetables and says who is missing
    const g = (await call('POST', '/api/scheduling/generate', { time_limit_ms: 1500 })).body;
    assert.equal(g.stats.unplaced, 0, JSON.stringify(g.unplaced.slice(0, 3)));
    assert.ok(g.warnings.some((w) => w.code === 'no_teacher'));
    // the other school sees none of this
    const demo = await as('principal@demo-school.test');
    assert.ok(!(await demo.get('/api/structure/stages')).body.some((s) => s.name === 'البكالوريا'));
  });

  it('promotes a class to the next grade (keeping students who repeat the year)', async () => {
    const principal = await as('principal@demo-school.test');
    const [s1A, , s2A] = await sections();
    const keep = await id('student2@demo-school.test');
    const r = await principal.post('/api/structure/promote', { from_section_id: s1A.id, to_section_id: s2A.id, hold_back: [keep] });
    assert.deepEqual(r.body, { moved: 1, held_back: 1 });
    const yusuf = await id('student1@demo-school.test');
    assert.equal((await q("SELECT section_id FROM enrollments WHERE student_user_id = $1 AND status = 'active'", [yusuf]))[0].section_id, s2A.id);
    assert.equal((await q("SELECT section_id FROM enrollments WHERE student_user_id = $1 AND status = 'active'", [keep]))[0].section_id, s1A.id);
  });
});

describe('university GPA', () => {
  it('weights each course by its credits on a 4.0 scale', async () => {
    const prof = await as('prof.algo@demo-university.test');
    const prof2 = await as('prof.db@demo-university.test');
    const sec = (await q("SELECT s.id FROM sections s JOIN institutions i ON i.id = s.institution_id WHERE i.code = 'demo-university'"))[0].id;
    const stu = await id('student@demo-university.test');
    const subj = async (name) => (await q('SELECT id FROM subjects WHERE name = $1', [name]))[0].id;
    await prof.post('/api/grades', { section_id: sec, subject_id: await subj('الخوارزميات'), title: 'نهائي', max_score: 100, entries: [{ student_user_id: stu, score: 92 }] });
    await prof2.post('/api/grades', { section_id: sec, subject_id: await subj('قواعد البيانات'), title: 'نهائي', max_score: 100, entries: [{ student_user_id: stu, score: 71 }] });
    const r = (await (await as('student@demo-university.test')).get(`/api/grades/student/${stu}`)).body;
    // algorithms: 4 credits, A (4.0); databases: 3 credits, C (2.0) -> (16 + 6) / 7 = 3.14
    assert.equal(r.gpa, 3.14);
    assert.deepEqual(r.subjects.map((x) => x.letter).sort(), ['A', 'C']);
  });
});

describe('leave approved → teacher absence with substitutes', () => {
  it('approving a teacher leave records the absence and plans covers', async () => {
    const lang = await as('teacher.lang@demo-school.test');
    const d = await dateIn(30);
    const leave = await lang.post('/api/staff/leaves', { kind: 'sick', starts_on: d, ends_on: d, reason: 'عملية' });
    assert.equal(leave.status, 201, JSON.stringify(leave.body));
    const principal = await as('principal@demo-school.test');
    const ok = await principal.post(`/api/staff/leaves/${leave.body.id}/approve`, {});
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    const abs = (await principal.get(`/api/teacher-absences?from=${d}&to=${d}`)).body.find((a) => a.source === 'leave');
    assert.ok(abs, 'absence created from the leave');
    assert.equal(abs.teacher_name, 'الآنسة هدى (عربي وإنجليزي)');
    const lessons = (await lang.get(`/api/timetables/my?date=${d}`)).body.periods.length;
    assert.equal(abs.lessons, lessons);
  });
});

describe('fixes from the dashboard review', () => {
  it('lock/unlock a period, weekly periods per assignment, stage bells back to default', async () => {
    const principal = await as('principal@demo-school.test');
    const p = (await q("SELECT p.id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active JOIN institutions i ON i.id = t.institution_id WHERE i.code = 'demo-school' AND p.specific_date IS NULL LIMIT 1"))[0];
    assert.equal((await principal.patch(`/api/timetables/periods/${p.id}`, { locked: true })).body.locked, true);
    assert.equal((await principal.patch(`/api/timetables/periods/${p.id}`, { locked: false })).body.locked, false);
    const sec = (await sections())[3].id;
    const r = await principal.post('/api/teacher-assignments', { teacher_user_id: await id('teacher.math@demo-school.test'), section_id: sec, subject_id: await subject('رياضيات'), periods_per_week: 5 });
    assert.equal(r.body.periods_per_week, 5);
    const stage = (await q("SELECT s.id FROM stages s JOIN institutions i ON i.id = s.institution_id WHERE i.code = 'demo-school' LIMIT 1"))[0].id;
    await principal.put('/api/scheduling/bells', { stage_id: stage, periods: [{ period_no: 1, starts_at: '08:00', ends_at: '08:40' }] });
    assert.equal((await principal.put('/api/scheduling/bells', { stage_id: stage, periods: [] })).status, 200);
    assert.equal((await q('SELECT count(*)::int AS n FROM bell_periods WHERE stage_id = $1', [stage]))[0].n, 0);
    assert.equal((await principal.put('/api/scheduling/bells', { periods: [] })).status, 400, 'default times cannot be empty');
  });

  it('kindergarten pupils without email/phone; admissions can be closed; promotion validates input', async () => {
    const principal = await as('principal@demo-school.test');
    const kid = await principal.post('/api/users', { full_name: 'طفل الروضة', roles: ['student'], student_no: 'KG-1' });
    assert.equal(kid.status, 201, JSON.stringify(kid.body));
    assert.equal((await principal.post('/api/users', { full_name: 'ولي بلا تواصل', roles: ['parent'] })).body.error.code, 'email_or_phone_required');
    assert.equal((await principal.patch('/api/admissions/settings', { admissions_open: false })).status, 200);
    const pub = await request('POST', '/api/public/institutions/demo-school/admissions', { body: { child_name: 'طفل جديد', date_of_birth: '2020-01-01', guardian_name: 'ولي أمر', guardian_phone: '+963911111111' } });
    assert.equal(pub.body.error.code, 'admissions_closed');
    await principal.patch('/api/admissions/settings', { admissions_open: true });
    const [s1] = await sections();
    const bad = await principal.post('/api/structure/promote', { from_section_id: s1.id, to_section_id: s1.id });
    assert.equal(bad.body.error.code, 'same_section');
    const r = await principal.post('/api/structure/promote', { from_section_id: s1.id, graduate: true, hold_back: ['00000000-0000-4000-8000-000000000000'] });
    assert.equal(r.body.held_back, 0);
  });
});
