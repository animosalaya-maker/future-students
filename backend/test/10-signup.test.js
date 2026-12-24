import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PDF, as, q, request, setup, teardown } from './helpers.js';
import { config } from '../src/config.js'; // after helpers: they set the test environment first

before(setup);
after(teardown);

async function otp(phoneNo) {
  const r = await request('POST', '/api/auth/signup/otp', { body: { phone: phoneNo } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.dev_code;
}
async function uploadProof(token, kind, name = 'proof.pdf', buf = PDF, mime = 'application/pdf') {
  const form = new FormData();
  form.append('kind', kind);
  form.append('files', new Blob([buf], { type: mime }), name);
  return request('POST', '/api/auth/signup/proof', { form, headers: { 'x-signup-token': token } });
}

describe('sign-up on the website with phone + password, and proof documents', () => {
  let teacherToken; let teacherId;

  it('a teacher signs up with a verified phone, waits for approval, uploads a certificate', async () => {
    const code = await otp('+963944000001');
    const bad = await request('POST', '/api/auth/signup', { body: { phone: '+963944000001', otp_code: code === '000000' ? '111111' : '000000', password: 'Teach1234', role: 'teacher', full_name: 'أستاذ جديد', institution_code: 'demo-school' } });
    assert.equal(bad.body.error.code, 'invalid_code');
    const r = await request('POST', '/api/auth/signup', { body: {
      phone: '+963944000001', otp_code: code, password: 'Teach1234', email: 'new.teacher@gmail.com', role: 'teacher',
      full_name: 'أستاذ جديد', institution_code: 'demo-school', proof: { employee_no: 'T-77', job_title: 'مدرس فيزياء' },
    } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'pending');
    assert.equal(r.body.waiting_for, 'institution');
    assert.ok(r.body.proof_upload_token);
    teacherToken = r.body.proof_upload_token;
    const reuse = await request('POST', '/api/auth/signup', { body: { phone: '+963944000001', otp_code: code, password: 'Teach1234', role: 'teacher', full_name: 'x y z', institution_code: 'demo-school' } });
    assert.equal(reuse.body.error.code, 'invalid_code', 'a code works once');

    const up = await uploadProof(teacherToken, 'certificate', 'شهادة.pdf');
    assert.equal(up.status, 201, JSON.stringify(up.body));
    assert.equal(up.body[0].kind, 'certificate');
    const exe = await uploadProof(teacherToken, 'other', 'x.pdf', Buffer.from('MZ fake exe'));
    assert.equal(exe.body.error.code, 'file_type_not_allowed');
    const forged = await uploadProof('x'.repeat(40), 'other');
    assert.equal(forged.body.error.code, 'signup_expired');

    const login = await request('POST', '/api/auth/login', { body: { identifier: '+963944000001', password: 'Teach1234' } });
    assert.equal(login.body.error.code, 'account_pending_approval');
    teacherId = (await q("SELECT id, phone_verified_at FROM users WHERE phone = '+963944000001'"))[0];
    assert.ok(teacherId.phone_verified_at);
  });

  it('the principal sees the request with its proof and opens the document; others cannot', async () => {
    const principal = await as('principal@demo-school.test');
    const pending = (await principal.get('/api/users?status=pending')).body.find((u) => u.id === teacherId.id);
    assert.equal(pending.proof_count, 1);
    assert.equal(pending.signup_note.proof.employee_no, 'T-77');
    assert.equal(pending.signup_note.method, 'phone');
    const docs = (await principal.get(`/api/users/${teacherId.id}/signup-documents`)).body;
    assert.equal(docs.length, 1);
    assert.equal((await principal.get(`/api/files/${docs[0].file_id}/link`)).status, 200);
    const teacher = await as('teacher.math@demo-school.test');
    assert.equal((await teacher.get(`/api/users/${teacherId.id}/signup-documents`)).status, 403);
    assert.equal((await teacher.get(`/api/files/${docs[0].file_id}/link`)).status, 403);
    const other = await as('president@demo-university.test');
    assert.equal((await other.get(`/api/files/${docs[0].file_id}/link`)).status, 404, 'other institutions cannot see it');

    await principal.patch(`/api/users/${teacherId.id}`, { status: 'active' });
    const login = await request('POST', '/api/auth/login', { body: { identifier: '+963944000001', password: 'Teach1234' } });
    assert.equal(login.status, 200);
    assert.deepEqual(login.body.user.roles, ['teacher']);
    assert.equal((await uploadProof(teacherToken, 'other')).body.error.code, 'request_not_pending');
  });

  it('a school owner applies for a new school with its licence; the platform owner sees the documents', async () => {
    const code = await otp('+963944000002');
    const r = await request('POST', '/api/auth/signup', { body: {
      phone: '+963944000002', otp_code: code, password: 'Owner1234', role: 'principal', full_name: 'صاحب مدرسة',
      new_institution: { name: 'مدرسة الياسمين', type: 'school', city: 'دمشق', license_no: 'LIC-2026-15' },
      proof: { national_id: '01020304050' },
    } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.waiting_for, 'platform');
    assert.equal((await uploadProof(r.body.proof_upload_token, 'license', 'ترخيص.pdf')).status, 201);
    assert.equal((await uploadProof(r.body.proof_upload_token, 'id_card', 'هوية.png', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), 'image/png')).status, 201);
    const admin = await as('admin@platform.test');
    const inst = (await admin.get('/api/platform/institutions?approval_status=pending')).body.find((i) => i.name === 'مدرسة الياسمين');
    const d = (await admin.get(`/api/platform/institutions/${inst.id}/signup-documents`)).body;
    assert.equal(d.applicant.signup_note.license_no, 'LIC-2026-15');
    assert.deepEqual(d.documents.map((x) => x.kind).sort(), ['id_card', 'license']);
    const dl = await request('GET', new URL(d.documents[0].link).pathname + new URL(d.documents[0].link).search);
    assert.equal(dl.status, 200);
    assert.equal((await (await as('principal@demo-school.test')).get(`/api/platform/institutions/${inst.id}/signup-documents`)).status, 403);
  });

  it('parents name their children; weak passwords, duplicates and closed schools are refused', async () => {
    const code = await otp('+963944000003');
    const weak = await request('POST', '/api/auth/signup', { body: { phone: '+963944000003', otp_code: code, password: 'short', role: 'parent', full_name: 'ولي أمر', institution_code: 'demo-school' } });
    assert.equal(weak.body.error.code, 'weak_password');
    const r = await request('POST', '/api/auth/signup', { body: {
      phone: '+963944000003', otp_code: code, password: 'Parent123', role: 'parent', full_name: 'أبو سامي', institution_code: 'demo-school',
      children: [{ student_no: 'S-1002', date_of_birth: '2019-07-22', relation: 'father' }],
    } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.deepEqual(r.body.child_links, [{ student_no: 'S-1002', found: true }]);
    assert.equal((await uploadProof(r.body.proof_upload_token, 'family_book')).status, 201);
    const code2 = await otp('+963944000003');
    const dup = await request('POST', '/api/auth/signup', { body: { phone: '+963944000003', otp_code: code2, password: 'Parent123', role: 'parent', full_name: 'أبو سامي', institution_code: 'demo-school' } });
    assert.equal(dup.body.error.code, 'duplicate_account');
    for (let i = 0; i < 3; i++) await request('POST', '/api/auth/signup/otp', { body: { phone: '+963944000009' } });
    assert.equal((await request('POST', '/api/auth/signup/otp', { body: { phone: '+963944000009' } })).body.error.code, 'otp_rate_limited');
  });

  it('Google sign-up goes through the same path and can upload proof too', async () => {
    const g = await request('POST', '/api/auth/google', { body: { id_token: 'test:g-77:student77@gmail.com:Student Seven' } });
    const r = await request('POST', '/api/auth/google/register', { body: { signup_token: g.body.error.details.signup_token, role: 'student', institution_code: 'demo-school', student_no: 'S-7777' } });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal((await uploadProof(r.body.proof_upload_token, 'student_card', 'card.png', Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), 'image/png')).status, 201);
  });
});

describe('upload details', () => {
  it('keeps Arabic file names and rejects more than 5 files at once', async () => {
    const code = await otp('+963944000011');
    const r = await request('POST', '/api/auth/signup', { body: { phone: '+963944000011', otp_code: code, password: 'Staff1234', role: 'staff', full_name: 'موظفة جديدة', institution_code: 'demo-school' } });
    const up = await uploadProof(r.body.proof_upload_token, 'appointment_letter', 'كتاب تعيين.pdf');
    assert.equal(up.body[0].original_name, 'كتاب تعيين.pdf');
    const form = new FormData();
    for (let i = 0; i < 6; i++) form.append('files', new Blob([PDF], { type: 'application/pdf' }), `f${i}.pdf`);
    const many = await request('POST', '/api/auth/signup/proof', { form, headers: { 'x-signup-token': r.body.proof_upload_token } });
    assert.equal(many.body.error.code, 'too_many_files');
  });
});

describe('sign-up options', () => {
  it('tells the screens whether a code is needed; without a code it is refused while verification is on', async () => {
    const o = await request('GET', '/api/auth/signup/options');
    assert.equal(o.body.phone_verification, true);
    const r = await request('POST', '/api/auth/signup', { body: { phone: '+963944000021', password: 'Staff1234', role: 'staff', full_name: 'موظف بلا رمز', institution_code: 'demo-school' } });
    assert.equal(r.body.error.code, 'code_required');
  });

  it('while SMS is not connected (verification off) sign-up works without a code; the phone stays unverified and approval is still needed', async () => {
    config.signupPhoneVerification = false;
    try {
      assert.equal((await request('GET', '/api/auth/signup/options')).body.phone_verification, false);
      const r = await request('POST', '/api/auth/signup', { body: { phone: '+963944000022', password: 'Staff1234', role: 'staff', full_name: 'موظف بلا رمز', institution_code: 'demo-school' } });
      assert.equal(r.status, 201, JSON.stringify(r.body));
      assert.equal(r.body.status, 'pending');
      const u = (await q("SELECT status, phone_verified_at FROM users WHERE phone = '+963944000022'"))[0];
      assert.equal(u.status, 'pending');
      assert.equal(u.phone_verified_at, null);
      const login = await request('POST', '/api/auth/login', { body: { identifier: '+963944000022', password: 'Staff1234' } });
      assert.equal(login.body.error.code, 'account_pending_approval');
    } finally { config.signupPhoneVerification = true; }
  });
});
