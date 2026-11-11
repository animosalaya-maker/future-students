import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { as, login, q, request, setup, teardown, withTx } from './helpers.js';

before(setup);
after(teardown);

const instId = async (code) => (await q('SELECT id FROM institutions WHERE code = $1', [code]))[0].id;
const userId = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id;

describe('institution data isolation', () => {
  it('database row-level security hides other institutions even without a WHERE clause', async () => {
    const school = await instId('demo-school');
    const uni = await instId('demo-university');
    const seen = await withTx({ institutionId: school }, async (db) => ({
      users: (await db.query('SELECT DISTINCT institution_id FROM users')).rows.map((r) => r.institution_id),
      sections: (await db.query('SELECT count(*)::int AS n FROM sections WHERE institution_id = $1', [uni])).rows[0].n,
      institutions: (await db.query('SELECT id FROM institutions')).rows.map((r) => r.id),
    }));
    assert.deepEqual(seen.users, [school]);
    assert.equal(seen.sections, 0);
    assert.deepEqual(seen.institutions, [school]);
  });

  it('database refuses writing rows into another institution', async () => {
    const school = await instId('demo-school');
    const uni = await instId('demo-university');
    await assert.rejects(
      withTx({ institutionId: school }, (db) => db.query("INSERT INTO subjects (institution_id, name) VALUES ($1, 'hack')", [uni])),
      /row-level security/,
    );
  });

  it('a principal cannot read another institution’s students, sections or requests through the API', async () => {
    const school = await as('principal@demo-school.test');
    const uniStudent = await userId('student@demo-university.test');
    assert.equal((await school.get(`/api/users/${uniStudent}`)).status, 404);
    assert.equal((await school.get(`/api/grades/student/${uniStudent}`)).status, 403);
    assert.equal((await school.get(`/api/attendance/student/${uniStudent}`)).status, 403);
    const uniSection = (await q("SELECT s.id FROM sections s JOIN institutions i ON i.id = s.institution_id WHERE i.code = 'demo-university'"))[0].id;
    assert.equal((await school.get(`/api/structure/sections/${uniSection}`)).status, 404);
    const names = (await school.get('/api/users')).body.map((u) => u.full_name);
    assert.ok(!names.includes('ليان الطالبة الجامعية'));
  });

  it('a school teacher cannot post homework into a university section', async () => {
    const t = await as('teacher.math@demo-school.test');
    const uniSection = (await q("SELECT s.id FROM sections s JOIN institutions i ON i.id = s.institution_id WHERE i.code = 'demo-university'"))[0].id;
    const uniSubject = (await q("SELECT s.id FROM subjects s JOIN institutions i ON i.id = s.institution_id WHERE i.code = 'demo-university'"))[0].id;
    const r = await t.post('/api/assignments', { section_id: uniSection, subject_id: uniSubject, title: 'Homework', due_at: new Date(Date.now() + 86400000).toISOString() });
    assert.equal(r.status, 403);
  });

  it('super admin sees all institutions and can act inside one with X-Institution-Id', async () => {
    const admin = await as('admin@platform.test');
    const stats = (await admin.get('/api/platform/stats')).body;
    assert.equal(stats.schools, 1);
    assert.equal(stats.universities, 1);
    assert.ok(stats.students >= 4);
    assert.equal((await admin.get('/api/users')).status, 403, 'needs an institution scope');
    const uni = await instId('demo-university');
    const r = await admin.get('/api/users', undefined, { headers: { 'x-institution-id': uni } });
    assert.equal(r.status, 200);
    assert.ok(r.body.every((u) => !u.full_name.includes('مدرسة')));
    assert.ok(r.body.some((u) => u.full_name === 'ليان الطالبة الجامعية'));
  });

  it('principals cannot use the platform API', async () => {
    const school = await as('principal@demo-school.test');
    assert.equal((await school.get('/api/platform/institutions')).status, 403);
  });
});

describe('roles and permissions', () => {
  it('parents and students cannot list users', async () => {
    assert.equal((await (await as('parent@demo-school.test')).get('/api/users')).status, 403);
    assert.equal((await (await as('student1@demo-school.test')).get('/api/users')).status, 403);
  });

  it('teachers see the directory without student/parent contact details', async () => {
    const t = await as('teacher.math@demo-school.test');
    const list = (await t.get('/api/users?role=parent')).body;
    assert.ok(list.length > 0);
    assert.ok(list.every((u) => u.email === null && u.phone === null));
  });

  it('staff can create students but not principal accounts', async () => {
    const staff = await as('staff@demo-school.test');
    assert.equal((await staff.post('/api/users', { full_name: 'Another Principal', email: 'p2@test.example', roles: ['school_principal'] })).status, 403);
    assert.equal((await staff.post('/api/users', { full_name: 'New Student', email: 'ns@test.example', roles: ['student'], student_no: 'S-9999' })).status, 201);
  });

  it('university-only roles are rejected for a school', async () => {
    const school = await as('principal@demo-school.test');
    const r = await school.post('/api/users', { full_name: 'Dr X', email: 'drx@test.example', roles: ['professor'] });
    assert.equal(r.body.error.code, 'role_not_for_school');
  });

  it('a teacher cannot send homework to a class they are not assigned to', async () => {
    const t = await as('teacher.math@demo-school.test');
    const sec2A = (await q("SELECT s.id FROM sections s JOIN classes c ON c.id = s.class_id WHERE c.name = 'الصف الثاني' AND s.name = 'A'"))[0].id;
    const science = (await q("SELECT id FROM subjects WHERE name = 'علوم'"))[0].id;
    const r = await t.post('/api/assignments', { section_id: sec2A, subject_id: science, title: 'Not mine', due_at: new Date(Date.now() + 86400000).toISOString() });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'not_assigned_to_section');
  });

  it('parents only see their own (verified) children', async () => {
    const p2 = await as('parent2@demo-school.test');
    const notMine = await userId('student1@demo-school.test');
    assert.equal((await p2.get(`/api/grades/student/${notMine}`)).status, 403);
    assert.equal((await p2.get(`/api/attendance/student/${notMine}`)).status, 403);
    const kids = (await p2.get('/api/me/children')).body;
    assert.deepEqual(kids.map((k) => k.full_name), ['مريم الطالبة']);
  });

  it('an unverified parent link grants no access until staff verify it', async () => {
    const school = await as('principal@demo-school.test');
    const created = (await school.post('/api/users', { full_name: 'Uncle', email: 'uncle@test.example', password: 'Uncle1234', roles: ['parent'] })).body.user;
    const token = await login('uncle@test.example', 'Uncle1234');
    const uncle = { get: (p) => request('GET', p, { token }), post: (p, body) => request('POST', p, { token, body }) };
    const req = await uncle.post('/api/parent-links/request', { student_no: 'S-1002', date_of_birth: '2019-07-22', relation: 'guardian' });
    assert.equal(req.status, 201);
    assert.equal(req.body.verified, false);
    const kid = await userId('student2@demo-school.test');
    assert.equal((await uncle.get(`/api/grades/student/${kid}`)).status, 403);
    const wrongDob = await uncle.post('/api/parent-links/request', { student_no: 'S-1001', date_of_birth: '2000-01-01' });
    assert.equal(wrongDob.status, 404);
    await school.post(`/api/parent-links/${req.body.id}/verify`);
    assert.equal((await uncle.get(`/api/grades/student/${kid}`)).status, 200);
    assert.ok(created.id);
  });

  it('audit logs cannot be edited or deleted, even directly in the database', async () => {
    const before = (await q('SELECT count(*)::int AS n FROM audit_logs'))[0].n;
    // no UPDATE/DELETE policy exists, so even platform-level code cannot touch a row...
    await q("UPDATE audit_logs SET action = 'tampered'").catch(() => {});
    await q('DELETE FROM audit_logs').catch(() => {});
    assert.equal((await q("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'tampered'"))[0].n, 0);
    assert.equal((await q('SELECT count(*)::int AS n FROM audit_logs'))[0].n >= before, true);
    // ...and a trigger rejects it for anyone who bypasses row security (e.g. a database superuser)
    const trig = await q("SELECT tgname FROM pg_trigger WHERE tgrelid = 'audit_logs'::regclass AND NOT tgisinternal ORDER BY tgname");
    assert.deepEqual(trig.map((t) => t.tgname), ['audit_logs_no_truncate', 'audit_logs_no_update']);
    await assert.rejects(q('TRUNCATE audit_logs'), /append-only/);
    const t = await as('teacher.math@demo-school.test');
    assert.equal((await t.get('/api/audit')).status, 403);
    assert.equal((await t.del('/api/audit/1')).status, 404);
  });

  it('records sensitive actions in the audit log with user and time', async () => {
    const school = await as('principal@demo-school.test');
    const rows = (await school.get('/api/audit?action=user.created')).body;
    assert.ok(rows.length > 0);
    assert.ok(rows[0].actor_name && rows[0].created_at && rows[0].actor_roles.includes('school_principal'));
  });
});
