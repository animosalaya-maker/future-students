// Self sign-up ("who are you?") shared by Google sign-up and phone/email + password sign-up.
// Every account starts `pending`; the institution (or, for a new school, the platform owner) approves it.
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { audit } from './audit.js';
import { badRequest, conflict, forbidden, notFound } from './errors.js';
import { notify, usersWithRoles } from './notify.js';
import { phone, z } from './validate.js';

export const SIGNUP_ROLES = ['parent', 'student', 'teacher', 'staff', 'principal'];
export const PROOF_KINDS = ['id_card', 'certificate', 'license', 'appointment_letter', 'student_card', 'family_book', 'other'];

/** What the person tells us about themselves (same for every sign-up method). */
export const signupFields = {
  role: z.enum(SIGNUP_ROLES),
  full_name: z.string().trim().min(3).max(150).optional(),
  locale: z.enum(['ar', 'en', 'tr']).optional(),
  institution_code: z.string().min(2).max(50).optional(),
  student_no: z.string().max(50).optional(),
  children: z.array(z.object({
    student_no: z.string().min(1).max(50),
    date_of_birth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    relation: z.enum(['father', 'mother', 'guardian']).default('guardian'),
  })).max(10).optional(),
  new_institution: z.object({
    name: z.string().min(3).max(200), type: z.enum(['school', 'university']),
    country: z.string().max(80).optional(), city: z.string().max(80).optional(),
    phone: z.string().max(30).optional(), address: z.string().max(300).optional(),
    license_no: z.string().max(100).optional(),            // school licence / permit number
  }).optional(),
  // "prove who you are": typed details shown to the approver (documents are uploaded separately)
  proof: z.object({
    national_id: z.string().max(50).optional(),
    employee_no: z.string().max(50).optional(),
    job_title: z.string().max(100).optional(),
    note: z.string().max(1000).optional(),
  }).optional(),
};

/** Short-lived token that lets a pending applicant upload proof documents for their own request. */
export function proofUploadToken(userId, institutionId) {
  return jwt.sign({ purpose: 'signup_proof', sub: userId, inst: institutionId }, config.jwtSecret, { expiresIn: '2h', issuer: 'edu-platform' });
}

/**
 * Create the pending account (system-level transaction `db`).
 * identity: { email, phone, google_sub, password_hash, phone_verified, method }
 */
export async function createSignup(db, req, b, identity) {
  const fullName = b.full_name || identity.name;
  if (!fullName) throw badRequest('full_name_required');
  let inst;
  let role = b.role;
  if (b.role === 'principal') {
    if (!b.new_institution) throw badRequest('new_institution_required');
    const code = `${b.new_institution.type === 'university' ? 'uni' : 'school'}-${crypto.randomBytes(3).toString('hex')}`;
    inst = (await db.query(
      `INSERT INTO institutions (code, name, type, country, city, phone, address, email, is_active, approval_status, subscription_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,false,'pending','trial') RETURNING *`,
      [code, b.new_institution.name, b.new_institution.type, b.new_institution.country, b.new_institution.city,
        b.new_institution.phone, b.new_institution.address, identity.email || null])).rows[0];
    await db.query('INSERT INTO institution_settings (institution_id, default_locale) VALUES ($1, $2)', [inst.id, b.locale || 'ar']);
    role = inst.type === 'university' ? 'university_president' : 'school_principal';
  } else {
    if (!b.institution_code) throw badRequest('institution_code_required');
    inst = (await db.query(
      `SELECT i.*, s.allow_self_registration FROM institutions i JOIN institution_settings s ON s.institution_id = i.id
        WHERE i.code = $1 AND i.is_active AND i.approval_status = 'approved'`, [b.institution_code])).rows[0];
    if (!inst) throw notFound('institution_not_found');
    if (!inst.allow_self_registration) throw forbidden('registration_closed', 'This institution does not accept sign-ups; ask it to create your account');
    if (role === 'teacher' && inst.type === 'university') role = 'professor';
  }

  const dup = await db.query(
    `SELECT 1 FROM users WHERE institution_id = $1 AND ((google_sub = $2 AND $2 IS NOT NULL) OR (email = $3 AND $3 IS NOT NULL) OR (phone = $4 AND $4 IS NOT NULL))`,
    [inst.id, identity.google_sub || null, identity.email || null, identity.phone || null]);
  if (dup.rows.length) throw conflict('duplicate_account', 'You already have an account in this institution');

  const note = {
    role: b.role, method: identity.method, student_no: b.student_no || null, children: b.children || [],
    proof: b.proof || {}, license_no: b.new_institution?.license_no || null,
  };
  const u = (await db.query(
    `INSERT INTO users (institution_id, full_name, email, phone, google_sub, password_hash, status, locale, signup_note, phone_verified_at)
     VALUES ($1,$2,$3,$4,$5,$6,'pending',$7,$8, CASE WHEN $9 THEN now() END) RETURNING *`,
    [inst.id, fullName, identity.email || null, identity.phone || null, identity.google_sub || null, identity.password_hash || null,
      b.locale || 'ar', note, Boolean(identity.phone_verified)])).rows[0];
  await db.query('INSERT INTO user_roles (user_id, role, institution_id) VALUES ($1,$2,$3)', [u.id, role, inst.id]);

  let studentNoTaken = false;
  if (role === 'student') {
    studentNoTaken = Boolean(b.student_no && (await db.query('SELECT 1 FROM students WHERE institution_id = $1 AND student_no = $2', [inst.id, b.student_no])).rows.length);
    await db.query('INSERT INTO students (user_id, institution_id, student_no, is_minor) VALUES ($1,$2,$3,$4)',
      [u.id, inst.id, studentNoTaken ? null : b.student_no || null, inst.type !== 'university']);
  }
  if (role === 'teacher' || role === 'professor') {
    await db.query('INSERT INTO teachers (user_id, institution_id, employee_no) VALUES ($1,$2,$3)', [u.id, inst.id, null]);
  }
  const childLinks = [];
  if (role === 'parent') {
    await db.query('INSERT INTO parents (user_id, institution_id) VALUES ($1,$2)', [u.id, inst.id]);
    for (const c of b.children || []) {
      const s = (await db.query('SELECT user_id FROM students WHERE institution_id = $1 AND student_no = $2 AND date_of_birth = $3', [inst.id, c.student_no, c.date_of_birth])).rows[0];
      if (s) {
        await db.query(`INSERT INTO parent_student_relations (institution_id, parent_user_id, student_user_id, relation)
                        VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [inst.id, u.id, s.user_id, c.relation]);
      }
      childLinks.push({ student_no: c.student_no, found: Boolean(s) }); // linked only after staff verify
    }
  }

  const actx = { institutionId: inst.id, userId: u.id, name: u.full_name, roles: [role], ip: req.ip };
  if (b.role === 'principal') {
    await db.query('UPDATE institutions SET principal_user_id = $1 WHERE id = $2', [u.id, inst.id]);
    await audit(db, actx, 'institution.applied', 'institution', inst.id, { name: inst.name, type: inst.type, method: identity.method });
    const supers = (await db.query("SELECT user_id FROM user_roles WHERE role = 'super_admin'")).rows.map((r) => r.user_id);
    await notify(db, null, supers, { type: 'institution_application', title: 'طلب تسجيل مؤسسة جديدة', body: `${inst.name} – ${u.full_name}`, data: { institution_id: inst.id } });
  } else {
    await audit(db, actx, 'user.self_registered', 'user', u.id, { role, method: identity.method, children: childLinks });
    await db.query("SELECT set_config('app.institution_id', $1, true)", [inst.id]);
    const admins = await usersWithRoles(db, ['school_principal', 'university_president', 'vice_principal', 'staff']);
    await notify(db, inst.id, admins, { type: 'registration_pending', title: 'طلب تسجيل جديد', body: `${u.full_name} (${role})`, data: { user_id: u.id } });
  }
  return {
    status: 'pending',
    waiting_for: b.role === 'principal' ? 'platform' : 'institution',
    role,
    institution: { name: inst.name, code: inst.code, type: inst.type },
    child_links: childLinks,
    student_no_taken: studentNoTaken,
    proof_upload_token: proofUploadToken(u.id, inst.id),
    proof_kinds: PROOF_KINDS,
  };
}

export { phone };
