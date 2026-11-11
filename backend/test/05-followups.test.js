import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PDF, as, dateIn, q, request, setup, teardown, upload } from './helpers.js';

before(setup);
after(teardown);

const id = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id;
const section = async (cls, name) => (await q('SELECT s.id FROM sections s JOIN classes c ON c.id = s.class_id WHERE c.name = $1 AND s.name = $2', [cls, name]))[0].id;
const subject = async (name) => (await q('SELECT id FROM subjects WHERE name = $1', [name]))[0].id;

describe('follow-ups from the dashboard review', () => {
  it('platform: list payments, edit plans, page through the audit log', async () => {
    const admin = await as('admin@platform.test');
    const inst = (await admin.get('/api/platform/institutions')).body[0];
    await admin.post('/api/platform/payments', { institution_id: inst.id, amount: 49, method: 'bank' });
    const pays = (await admin.get('/api/platform/payments')).body;
    assert.equal(pays[0].amount, 49);
    assert.equal(pays[0].institution_name, inst.name);
    const plan = (await admin.get('/api/platform/plans')).body[0];
    const edited = await admin.patch(`/api/platform/plans/${plan.id}`, { price_monthly: 59 });
    assert.equal(edited.body.price_monthly, 59);
    const page1 = (await admin.get('/api/platform/audit')).body;
    const page2 = (await admin.get(`/api/platform/audit?before_id=${page1[0].id}`)).body;
    assert.ok(page2.every((r) => r.id < page1[0].id));
  });

  it('teacher edits a draft exam (questions replaced), not a published one', async () => {
    const t = await as('teacher.math@demo-school.test');
    const e = (await t.post('/api/exams', {
      section_id: await section('الصف الأول', 'A'), subject_id: await subject('رياضيات'), title: 'مسودة', duration_minutes: 10,
      starts_at: new Date(Date.now() + 3600000).toISOString(), ends_at: new Date(Date.now() + 7200000).toISOString(),
      questions: [{ type: 'true_false', prompt: 'old', correct_answer: true }],
    })).body;
    const r = await t.patch(`/api/exams/${e.id}`, { title: 'معدّل', questions: [{ type: 'mcq', prompt: 'new', options: ['a', 'b'], correct_answer: 0, points: 2 }, { type: 'text', prompt: 'why' }] });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.title, 'معدّل');
    assert.equal(r.body.total_points, 3);
    await t.post(`/api/exams/${e.id}/publish`);
    assert.equal((await t.patch(`/api/exams/${e.id}`, { title: 'x2' })).body.error.code, 'only_drafts_editable');
  });

  it('absence list pages; images and PDFs can be previewed inline', async () => {
    const principal = await as('principal@demo-school.test');
    const parent = await as('parent@demo-school.test');
    for (const days of [1, 2, 3]) {
      await parent.post('/api/absence-requests', { student_user_id: await id('student1@demo-school.test'), absence_date: await dateIn(days), reason: 'family' });
    }
    const p1 = (await principal.get('/api/absence-requests?limit=2')).body;
    const p2 = (await principal.get('/api/absence-requests?limit=2&offset=2')).body;
    assert.equal(p1.length, 2);
    assert.equal(p2.length, 1);
    assert.ok(!p2.some((r) => p1.some((x) => x.id === r.id)));
    const f = await upload(parent, 'r.pdf', 'application/pdf', PDF);
    const link = new URL((await parent.get(`/api/files/${f.id}/link`)).body.url);
    const dl = await request('GET', `${link.pathname}${link.search}&inline=1`);
    assert.match(dl.headers.get('content-disposition'), /^inline/);
    assert.match(dl.headers.get('content-security-policy'), /sandbox/);
  });

  it('teacher profile fields are editable; plan completion only counts planned work', async () => {
    const principal = await as('principal@demo-school.test');
    const tid = await id('teacher.science@demo-school.test');
    await principal.patch(`/api/users/${tid}`, { employee_no: 'E-77', specialization: 'فيزياء' });
    const t = (await q('SELECT employee_no, specialization FROM teachers WHERE user_id = $1', [tid]))[0];
    assert.deepEqual(t, { employee_no: 'E-77', specialization: 'فيزياء' });
    // math teacher plans 12 homework per class; 15 in one class should still count as 12
    const math = await id('teacher.math@demo-school.test');
    const sec = await section('الصف الأول', 'A');
    const sub = await subject('رياضيات');
    for (let i = 0; i < 15; i++) {
      await q(`INSERT INTO assignments (institution_id, teacher_user_id, section_id, subject_id, title, due_at)
               SELECT institution_id, $1, $2, $3, 'x', now() + interval '1 day' FROM sections WHERE id = $2`, [math, sec, sub]);
    }
    const row = (await principal.get('/api/monitoring/teachers')).body.find((r) => r.id === math);
    assert.equal(row.plan_done, 12 + 1); // 12 capped homework + the exam created above
    assert.equal(row.plan_completion, Math.round((13 / (48 + 12)) * 100));
  });
});
