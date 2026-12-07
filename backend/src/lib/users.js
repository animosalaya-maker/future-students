import { conflict, badRequest, forbidden } from './errors.js';
import { hashPassword, randomToken } from './password.js';
import { INSTITUTION_ROLES, ADMIN_ROLES } from './rbac.js';

const UNIVERSITY_ONLY = ['professor', 'university_president'];
const SCHOOL_ONLY = ['school_principal'];

/**
 * Create one institution account with its profile rows. Rejects duplicates (same email or phone,
 * or same student/employee number) inside the institution. Used by the API and the Excel import.
 */
export async function createInstitutionUser(db, ctx, input) {
  const { roles } = input;
  if (!roles?.length) throw badRequest('roles_required');
  for (const r of roles) {
    if (!INSTITUTION_ROLES.includes(r)) throw badRequest('invalid_role', r);
    if (ctx.institutionType === 'school' && UNIVERSITY_ONLY.includes(r)) throw badRequest('role_not_for_school', r);
    if (ctx.institutionType === 'university' && SCHOOL_ONLY.includes(r)) throw badRequest('role_not_for_university', r);
  }
  // only principals may create other admin-level accounts; staff can't escalate
  if (roles.some((r) => ADMIN_ROLES.includes(r)) && !ctx.roles.some((r) => ['school_principal', 'university_president', 'super_admin'].includes(r))) {
    throw forbidden('cannot_create_admin');
  }
  const studentOnly = roles.length === 1 && roles[0] === 'student';
  if (!input.email && !input.phone && !studentOnly) throw badRequest('email_or_phone_required');

  const email = input.email?.trim().toLowerCase() || null;
  const phone = input.phone?.trim() || null;
  const dup = await db.query(
    `SELECT id, email, phone FROM users WHERE institution_id = $1 AND ((email = $2) OR (phone = $3))`,
    [ctx.institutionId, email, phone],
  );
  if (dup.rows.length) throw conflict('duplicate_account', 'A user with this email or phone already exists in this institution');

  const tempPassword = input.password || `${randomToken(6)}7k`;
  const u = (await db.query(
    `INSERT INTO users (institution_id, full_name, email, phone, password_hash, locale, must_change_password, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id, institution_id, full_name, email, phone, status, locale`,
    [ctx.institutionId, input.full_name.trim(), email, phone, await hashPassword(tempPassword), input.locale || 'ar', !input.password, ctx.userId],
  )).rows[0];

  for (const r of roles) await db.query('INSERT INTO user_roles (user_id, role, institution_id) VALUES ($1,$2,$3)', [u.id, r, ctx.institutionId]);

  if (roles.includes('student')) {
    if (input.student_no) {
      const d = await db.query('SELECT 1 FROM students WHERE student_no = $1', [input.student_no]);
      if (d.rows.length) throw conflict('duplicate_student_no', `Student number ${input.student_no} already exists`);
    }
    await db.query(
      'INSERT INTO students (user_id, institution_id, student_no, date_of_birth, is_minor) VALUES ($1,$2,$3,$4,$5)',
      [u.id, ctx.institutionId, input.student_no || null, input.date_of_birth || null, input.is_minor ?? ctx.institutionType !== 'university'],
    );
    if (input.section_id) {
      await db.query('INSERT INTO enrollments (institution_id, student_user_id, section_id) VALUES ($1,$2,$3)', [ctx.institutionId, u.id, input.section_id]);
    }
  }
  if (roles.some((r) => r === 'teacher' || r === 'professor')) {
    await db.query('INSERT INTO teachers (user_id, institution_id, employee_no, specialization) VALUES ($1,$2,$3,$4)',
      [u.id, ctx.institutionId, input.employee_no || null, input.specialization || null]);
  }
  if (roles.includes('parent')) {
    await db.query('INSERT INTO parents (user_id, institution_id) VALUES ($1,$2)', [u.id, ctx.institutionId]);
    for (const childId of input.children || []) {
      await linkParent(db, ctx, u.id, childId, input.relation || 'guardian', true);
    }
  }
  return { user: { ...u, roles }, temporary_password: input.password ? undefined : tempPassword };
}

/** Link a parent account to a student. Links created by staff are verified immediately. */
export async function linkParent(db, ctx, parentId, studentId, relation, verified) {
  const check = await db.query(
    `SELECT (SELECT 1 FROM user_roles WHERE user_id = $1 AND role = 'parent') AS is_parent,
            (SELECT 1 FROM students WHERE user_id = $2) AS is_student`,
    [parentId, studentId],
  );
  if (!check.rows[0].is_parent) throw badRequest('not_a_parent');
  if (!check.rows[0].is_student) throw badRequest('not_a_student');
  const { rows } = await db.query(
    `INSERT INTO parent_student_relations (institution_id, parent_user_id, student_user_id, relation, verified_at, verified_by)
     VALUES ($1,$2,$3,$4, CASE WHEN $5 THEN now() END, CASE WHEN $5 THEN $6::uuid END)
     ON CONFLICT (parent_user_id, student_user_id) DO UPDATE SET relation = EXCLUDED.relation,
        verified_at = coalesce(parent_student_relations.verified_at, EXCLUDED.verified_at),
        verified_by = coalesce(parent_student_relations.verified_by, EXCLUDED.verified_by)
     RETURNING *`,
    [ctx.institutionId, parentId, studentId, relation, verified, ctx.userId],
  );
  return rows[0];
}
