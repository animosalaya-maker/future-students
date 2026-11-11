import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { as, request, setup, teardown, q } from './helpers.js';

before(setup);
after(teardown);

describe('authentication', () => {
  it('logs in with email + password and returns roles', async () => {
    const r = await request('POST', '/api/auth/login', { body: { identifier: 'principal@demo-school.test', password: 'Demo12345' } });
    assert.equal(r.status, 200);
    assert.ok(r.body.access_token && r.body.refresh_token);
    assert.deepEqual(r.body.user.roles, ['school_principal']);
    assert.equal(r.body.user.password_hash, undefined);
  });

  it('rejects a wrong password with a generic error', async () => {
    const r = await request('POST', '/api/auth/login', { body: { identifier: 'principal@demo-school.test', password: 'nope12345' } });
    assert.equal(r.status, 401);
    assert.equal(r.body.error.code, 'invalid_credentials');
  });

  it('locks login after 5 failed attempts', async () => {
    for (let i = 0; i < 5; i++) {
      await request('POST', '/api/auth/login', { body: { identifier: 'vice@demo-school.test', password: `wrong${i}xx` } });
    }
    const r = await request('POST', '/api/auth/login', { body: { identifier: 'vice@demo-school.test', password: 'Demo12345' } });
    assert.equal(r.status, 429);
    assert.equal(r.body.error.code, 'login_locked');
    await q("DELETE FROM login_attempts WHERE identifier = 'vice@demo-school.test'");
  });

  it('logs in by phone with an SMS one-time code', async () => {
    const r1 = await request('POST', '/api/auth/otp/request', { body: { phone: '+963900000001' } });
    assert.equal(r1.status, 200);
    assert.match(r1.body.dev_code, /^\d{6}$/);
    const bad = await request('POST', '/api/auth/otp/verify', { body: { phone: '+963900000001', code: r1.body.dev_code === '000000' ? '111111' : '000000' } });
    assert.equal(bad.status, 401);
    const ok = await request('POST', '/api/auth/otp/verify', { body: { phone: '+963900000001', code: r1.body.dev_code } });
    assert.equal(ok.status, 200);
    assert.deepEqual(ok.body.user.roles, ['parent']);
    const reuse = await request('POST', '/api/auth/otp/verify', { body: { phone: '+963900000001', code: r1.body.dev_code } });
    assert.equal(reuse.status, 401, 'a code works only once');
  });

  it('does not reveal whether a phone number has an account', async () => {
    const r = await request('POST', '/api/auth/otp/request', { body: { phone: '+15550000000' } });
    assert.equal(r.status, 200);
    assert.equal(r.body.sent, true);
    assert.equal(r.body.dev_code, undefined);
  });

  it('rotates refresh tokens and revokes everything on reuse', async () => {
    const l = await request('POST', '/api/auth/login', { body: { identifier: 'staff@demo-school.test', password: 'Demo12345' } });
    const r1 = await request('POST', '/api/auth/refresh', { body: { refresh_token: l.body.refresh_token } });
    assert.equal(r1.status, 200);
    const reuse = await request('POST', '/api/auth/refresh', { body: { refresh_token: l.body.refresh_token } });
    assert.equal(reuse.status, 401);
    const me = await request('GET', '/api/me', { token: r1.body.access_token });
    assert.equal(me.status, 401, 'stolen-token reuse revoked the new session too');
  });

  it('asks which institution when a person has accounts in two institutions', async () => {
    const uni = await as('president@demo-university.test');
    const created = await uni.post('/api/users', { full_name: 'Dual Person', email: 'dual@test.example', password: 'Shared123', roles: ['staff'] });
    assert.equal(created.status, 201);
    const school = await as('principal@demo-school.test');
    assert.equal((await school.post('/api/users', { full_name: 'Dual Person', email: 'dual@test.example', password: 'Shared123', roles: ['staff'] })).status, 201);
    const r = await request('POST', '/api/auth/login', { body: { identifier: 'dual@test.example', password: 'Shared123' } });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'choose_institution');
    assert.equal(r.body.error.details.length, 2);
    const ok = await request('POST', '/api/auth/login', { body: { identifier: 'dual@test.example', password: 'Shared123', institution_code: 'demo-university' } });
    assert.equal(ok.status, 200);
  });

  it('self registration stays pending until an admin approves it', async () => {
    const school = await as('principal@demo-school.test');
    await school.patch('/api/institution', { settings: { allow_self_registration: false } });
    const closed = await request('POST', '/api/auth/register', { body: { institution_code: 'demo-school', role: 'parent', full_name: 'New Parent', email: 'newparent@test.example', password: 'Parent123' } });
    assert.equal(closed.status, 403);
    await school.patch('/api/institution', { settings: { allow_self_registration: true } });
    const reg = await request('POST', '/api/auth/register', { body: { institution_code: 'demo-school', role: 'parent', full_name: 'New Parent', email: 'newparent@test.example', password: 'Parent123' } });
    assert.equal(reg.status, 201);
    const blocked = await request('POST', '/api/auth/login', { body: { identifier: 'newparent@test.example', password: 'Parent123' } });
    assert.equal(blocked.body.error.code, 'account_pending_approval');
    const pending = (await school.get('/api/users?status=pending')).body;
    assert.ok(pending.find((u) => u.email === 'newparent@test.example'));
    await school.patch(`/api/users/${reg.body.user.id}`, { status: 'active' });
    const ok = await request('POST', '/api/auth/login', { body: { identifier: 'newparent@test.example', password: 'Parent123' } });
    assert.equal(ok.status, 200);
  });

  it('prevents duplicate accounts inside one institution', async () => {
    const school = await as('principal@demo-school.test');
    const r = await school.post('/api/users', { full_name: 'Copy', email: 'TEACHER.MATH@demo-school.test', roles: ['teacher'] });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'duplicate_account');
  });

  it('suspending a user ends their sessions immediately', async () => {
    const school = await as('principal@demo-school.test');
    const created = (await school.post('/api/users', { full_name: 'Temp Staff', email: 'temp@test.example', password: 'Temp12345', roles: ['staff'] })).body.user;
    const l = await request('POST', '/api/auth/login', { body: { identifier: 'temp@test.example', password: 'Temp12345' } });
    assert.equal((await request('GET', '/api/me', { token: l.body.access_token })).status, 200);
    await school.patch(`/api/users/${created.id}`, { status: 'suspended' });
    assert.equal((await request('GET', '/api/me', { token: l.body.access_token })).status, 401);
  });

  it('blocks users of a suspended institution', async () => {
    const admin = await as('admin@platform.test');
    const inst = (await admin.get('/api/platform/institutions')).body.find((i) => i.code === 'demo-university');
    const prof = await as('prof.db@demo-university.test');
    await admin.patch(`/api/platform/institutions/${inst.id}`, { is_active: false });
    const r = await prof.get('/api/me');
    assert.equal(r.body.error.code, 'institution_suspended');
    await admin.patch(`/api/platform/institutions/${inst.id}`, { is_active: true });
    assert.equal((await prof.get('/api/me')).status, 200);
  });
});
