// Fine-grained, data-level access checks (on top of RBAC permissions).
import { forbidden, notFound } from './errors.js';

const STAFF_VIEWERS = ['school_principal', 'university_president', 'vice_principal', 'supervisor', 'staff'];

/** Active section of a student (or null). */
export async function studentSection(client, studentId) {
  const { rows } = await client.query(
    `SELECT e.section_id, s.class_id, c.department_id
       FROM enrollments e JOIN sections s ON s.id = e.section_id JOIN classes c ON c.id = s.class_id
      WHERE e.student_user_id = $1 AND e.status = 'active'`,
    [studentId],
  );
  return rows[0] || null;
}

/** Teacher is assigned to this section (optionally for this subject), or is its homeroom teacher. */
export async function teachesSection(client, teacherId, sectionId, subjectId = null) {
  const { rows } = await client.query(
    `SELECT 1 FROM teacher_assignments
      WHERE teacher_user_id = $1 AND section_id = $2 AND ($3::uuid IS NULL OR subject_id = $3)
     UNION ALL
     SELECT 1 FROM sections WHERE id = $2 AND homeroom_teacher_id = $1 AND $3::uuid IS NULL
     LIMIT 1`,
    [teacherId, sectionId, subjectId],
  );
  return rows.length > 0;
}

/** Throw unless the user may manage (create homework/exams/grades/attendance) for section+subject. */
export async function assertCanTeach(client, ctx, sectionId, subjectId = null) {
  if (ctx.isAdmin) return;
  if (!(await teachesSection(client, ctx.userId, sectionId, subjectId))) {
    throw forbidden('not_assigned_to_section', 'You are not assigned to this class/subject');
  }
}

export async function isVerifiedParentOf(client, parentId, studentId) {
  const { rows } = await client.query(
    'SELECT 1 FROM parent_student_relations WHERE parent_user_id = $1 AND student_user_id = $2 AND verified_at IS NOT NULL',
    [parentId, studentId],
  );
  return rows.length > 0;
}

/** Can the current user see this student's records (grades, attendance, homework, absence)? */
export async function canViewStudent(client, ctx, studentId) {
  if (ctx.userId === studentId) return true;
  if (ctx.roles.some((r) => STAFF_VIEWERS.includes(r))) {
    const { rows } = await client.query('SELECT 1 FROM students WHERE user_id = $1', [studentId]);
    return rows.length > 0; // RLS already restricts to own institution
  }
  if (ctx.roles.includes('parent') && (await isVerifiedParentOf(client, ctx.userId, studentId))) return true;
  if (ctx.roles.some((r) => r === 'teacher' || r === 'professor')) {
    const sec = await studentSection(client, studentId);
    if (sec && (await teachesSection(client, ctx.userId, sec.section_id))) return true;
  }
  return false;
}

export async function assertCanViewStudent(client, ctx, studentId) {
  if (!(await canViewStudent(client, ctx, studentId))) throw forbidden('cannot_view_student');
}

/** Sections the current user is connected to (as student, parent of a student, or teacher). null = all. */
export async function visibleSectionIds(client, ctx) {
  if (ctx.roles.some((r) => STAFF_VIEWERS.includes(r))) return null;
  const { rows } = await client.query(
    `SELECT section_id FROM enrollments WHERE student_user_id = $1 AND status = 'active'
     UNION SELECT e.section_id FROM enrollments e
       JOIN parent_student_relations p ON p.student_user_id = e.student_user_id AND p.verified_at IS NOT NULL
      WHERE p.parent_user_id = $1 AND e.status = 'active'
     UNION SELECT section_id FROM teacher_assignments WHERE teacher_user_id = $1
     UNION SELECT id FROM sections WHERE homeroom_teacher_id = $1`,
    [ctx.userId],
  );
  return rows.map((r) => r.section_id);
}

export async function getOr404(client, sql, params, code = 'not_found') {
  const { rows } = await client.query(sql, params);
  if (!rows[0]) throw notFound(code);
  return rows[0];
}

/** The teacher is the assigned substitute for this class on this date. */
export async function coversSection(client, teacherId, sectionId, date) {
  const { rows } = await client.query(
    "SELECT 1 FROM substitutions WHERE substitute_teacher_id = $1 AND section_id = $2 AND date = $3 AND status = 'assigned' LIMIT 1",
    [teacherId, sectionId, date]);
  return rows.length > 0;
}
