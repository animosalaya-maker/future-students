import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { as, q, request, setup, teardown } from './helpers.js';

before(setup);
after(teardown);

const google = (sub, email, name = 'Google User') => request('POST', '/api/auth/google', { body: { id_token: `test:${sub}:${email}:${name}` } });

/** Sign in with a new Google account and get the sign-up token. */
async function startSignup(sub, email, name) {
  const r = await google(sub, email, name);
  assert.equal(r.status, 404);
  assert.equal(r.body.error.code, 'google_signup_required');
  assert.equal(r.body.error.details.email, email);
  return r.body.error.details.signup_token;
}

describe('Google sign-in → "who are you?" → approval', () => {
  it('a new Google user is asked to sign up; existing users just log in', async () => {
    await startSignup('g-1', 'new.person@gmail.com', 'New Person');
    // the demo principal has no Google id yet: same verified email → logged in and linked
    const r = await google('g-principal', 'principal@demo-school.test');
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.user.roles, ['school_principal']);
    assert.equal((await q("SELECT google_sub FROM users WHERE email = 'principal@demo-school.test'"))[0].google_sub, 'g-principal');
  });

  it('finds schools by name for the "choose your school" step', async () => {
    const r = await request('GET', `/api/auth/institutions?q=${encodeURIComponent('النور')}`);
    assert.deepEqual(r.body.map((i) => i.code), ['demo-school']);
    assert.deepEqual((await request('GET', '/api/auth/institutions?q=x')).body, [], 'needs 2+ characters');
  });

  it('parent: signs up, names a child, waits for the school, then sees the child after approval', async () => {
    const token = await startSignup('g-parent', 'mama.yusuf@gmail.com', 'أم يوسف');
    const r = await request('POST', '/api/auth/google/register', { body: {
      signup_token: token, role: 'parent', institution_code: 'demo-school',
      children: [{ student_no: 'S-1001', date_of_birth: '2019-03-10', relation: 'mother' }, { student_no: 'NOPE', date_of_birth: '2019-01-01' }],
    } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.waiting_for, 'institution');
    assert.deepEqual(r.body.child_links, [{ student_no: 'S-1001', found: true }, { student_no: 'NOPE', found: false }]);
    const blocked = await google('g-parent', 'mama.yusuf@gmail.com');
    assert.equal(blocked.body.error.code, 'account_pending_approval');

    const principal = await as('principal@demo-school.test');
    const pending = (await principal.get('/api/users?status=pending')).body.find((u) => u.email === 'mama.yusuf@gmail.com');
    assert.ok(pending);
    assert.equal(pending.signup_note.role, 'parent');
    assert.ok((await (await as('staff@demo-school.test')).get('/api/notifications')).body.some((n) => n.type === 'registration_pending'));
    await principal.patch(`/api/users/${pending.id}`, { status: 'active' });

    const ok = await google('g-parent', 'mama.yusuf@gmail.com');
    assert.equal(ok.status, 200);
    const token2 = ok.body.access_token;
    assert.deepEqual((await request('GET', '/api/me/children', { token: token2 })).body, [], 'child visible only after the link is verified');
    const link = (await principal.get('/api/parent-links?pending=true')).body.find((l) => l.parent_user_id === pending.id);
    await principal.post(`/api/parent-links/${link.id}/verify`);
    const kids = (await request('GET', '/api/me/children', { token: token2 })).body;
    assert.deepEqual(kids.map((k) => k.full_name), ['يوسف الطالب']);
  });

  it('teacher at a university becomes a professor; duplicates are refused', async () => {
    const token = await startSignup('g-prof', 'dr.new@gmail.com', 'Dr New');
    const r = await request('POST', '/api/auth/google/register', { body: { signup_token: token, role: 'teacher', institution_code: 'demo-university', full_name: 'د. جديد' } });
    assert.equal(r.body.role, 'professor');
    const again = await request('POST', '/api/auth/google/register', { body: { signup_token: token, role: 'student', institution_code: 'demo-university' } });
    assert.equal(again.body.error.code, 'duplicate_account');
    const row = (await q("SELECT u.full_name, u.status, t.user_id IS NOT NULL AS is_teacher FROM users u LEFT JOIN teachers t ON t.user_id = u.id WHERE u.email = 'dr.new@gmail.com'"))[0];
    assert.deepEqual(row, { full_name: 'د. جديد', status: 'pending', is_teacher: true });
  });

  it('nobody can sign up as a principal of an existing school; a principal applies for a new one', async () => {
    const token = await startSignup('g-boss', 'boss@gmail.com', 'مدير جديد');
    const noInst = await request('POST', '/api/auth/google/register', { body: { signup_token: token, role: 'principal', institution_code: 'demo-school' } });
    assert.equal(noInst.body.error.code, 'new_institution_required');
    const r = await request('POST', '/api/auth/google/register', { body: { signup_token: token, role: 'principal', new_institution: { name: 'مدرسة الأمل', type: 'school', city: 'حمص' } } });
    assert.equal(r.status, 201);
    assert.equal(r.body.waiting_for, 'platform');
    assert.equal(r.body.role, 'school_principal');
    // not searchable / joinable until approved
    assert.deepEqual((await request('GET', `/api/auth/institutions?q=${encodeURIComponent('الأمل')}`)).body, []);
    const joinEarly = await request('POST', '/api/auth/google/register', { body: { signup_token: await startSignup('g-t2', 't2@gmail.com'), role: 'teacher', institution_code: r.body.institution.code } });
    assert.equal(joinEarly.body.error.code, 'institution_not_found');

    const admin = await as('admin@platform.test');
    assert.ok((await admin.get('/api/notifications')).body.some((n) => n.type === 'institution_application'));
    const pending = (await admin.get('/api/platform/institutions?approval_status=pending')).body;
    assert.equal(pending.length, 1);
    const ok = await admin.post(`/api/platform/institutions/${pending[0].id}/approve`, { code: 'al-amal' });
    assert.equal(ok.body.approval_status, 'approved');
    assert.equal(ok.body.code, 'al-amal');

    const login = await google('g-boss', 'boss@gmail.com');
    assert.equal(login.status, 200);
    assert.deepEqual(login.body.user.roles, ['school_principal']);
    const me = (await request('GET', '/api/me', { token: login.body.access_token })).body;
    assert.equal(me.institution.name, 'مدرسة الأمل');
    assert.ok(me.permissions.includes('users.manage'));
    // the new school sees none of the demo school's data
    const users = (await request('GET', '/api/users', { token: login.body.access_token })).body;
    assert.deepEqual(users.map((u) => u.email), ['boss@gmail.com']);
  });

  it('the platform admin can reject an application', async () => {
    const token = await startSignup('g-boss2', 'boss2@gmail.com');
    const r = await request('POST', '/api/auth/google/register', { body: { signup_token: token, role: 'principal', new_institution: { name: 'جامعة وهمية', type: 'university' } } });
    const admin = await as('admin@platform.test');
    const inst = (await admin.get('/api/platform/institutions?approval_status=pending')).body.find((i) => i.code === r.body.institution.code);
    await admin.post(`/api/platform/institutions/${inst.id}/reject`, { note: 'بيانات ناقصة' });
    assert.equal((await google('g-boss2', 'boss2@gmail.com')).body.error.code, 'account_inactive');
  });

  it('respects institutions that close self sign-up; rejects forged or expired tokens', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.patch('/api/institution', { settings: { allow_self_registration: false } });
    const token = await startSignup('g-closed', 'closed@gmail.com');
    const r = await request('POST', '/api/auth/google/register', { body: { signup_token: token, role: 'student', institution_code: 'demo-school' } });
    assert.equal(r.body.error.code, 'registration_closed');
    await principal.patch('/api/institution', { settings: { allow_self_registration: true } });
    const forged = await request('POST', '/api/auth/google/register', { body: { signup_token: 'x'.repeat(40), role: 'student', institution_code: 'demo-school' } });
    assert.equal(forged.body.error.code, 'signup_expired');
  });
});

describe('onboarding follow-ups', () => {
  it('taken student number is reported; refused parent loses pending links; rejected apps cannot be switched on', async () => {
    const t1 = await startSignup('g-s9', 's9@gmail.com');
    const r = await request('POST', '/api/auth/google/register', { body: { signup_token: t1, role: 'student', institution_code: 'demo-school', student_no: 'S-1001' } });
    assert.equal(r.body.student_no_taken, true);

    const t2 = await startSignup('g-p9', 'p9@gmail.com');
    await request('POST', '/api/auth/google/register', { body: { signup_token: t2, role: 'parent', institution_code: 'demo-school', children: [{ student_no: 'S-1002', date_of_birth: '2019-07-22' }] } });
    const principal = await as('principal@demo-school.test');
    const p = (await principal.get('/api/users?status=pending')).body.find((u) => u.email === 'p9@gmail.com');
    await principal.patch(`/api/users/${p.id}`, { status: 'suspended' });
    assert.equal((await q('SELECT count(*)::int AS n FROM parent_student_relations WHERE parent_user_id = $1', [p.id]))[0].n, 0);

    const admin = await as('admin@platform.test');
    const rejected = (await admin.get('/api/platform/institutions?approval_status=rejected')).body[0];
    const on = await admin.patch(`/api/platform/institutions/${rejected.id}`, { is_active: true });
    assert.equal(on.body.error.code, 'not_approved');
  });
});
