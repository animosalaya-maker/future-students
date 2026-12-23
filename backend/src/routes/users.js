import { Router } from 'express';
import ExcelJS from 'exceljs';
import multer from 'multer';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify } from '../lib/notify.js';
import { hashPassword, randomToken } from '../lib/password.js';
import { ADMIN_ROLES } from '../lib/rbac.js';
import { createInstitutionUser, linkParent } from '../lib/users.js';
import { dateStr, parse, phone, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const usersRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const createSchema = z.object({
  full_name: z.string().min(3).max(150),
  email: z.string().email().optional(),
  phone: phone.optional(),
  password: z.string().min(8).optional(),
  roles: z.array(z.string()).min(1),
  locale: z.enum(['ar', 'en', 'tr']).optional(),
  // student
  student_no: z.string().max(50).optional(),
  section_id: uuid.optional(),
  date_of_birth: dateStr.optional(),
  is_minor: z.boolean().optional(),
  // teacher
  employee_no: z.string().max(50).optional(),
  specialization: z.string().max(100).optional(),
  // parent
  children: z.array(uuid).optional(),
  relation: z.enum(['father', 'mother', 'guardian']).optional(),
});

usersRouter.get('/', requirePerm('users.view', 'users.manage'), async (req, res) => {
  const role = req.query.role || null;
  const q = req.query.q ? `%${req.query.q}%` : null;
  const status = req.query.status || null;
  const sectionId = req.query.section_id || null;
  const rows = await req.tx(async (db) => (await db.query(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.last_active_at, u.created_at, u.signup_note, u.phone_verified_at,
            (SELECT count(*) FROM signup_documents d WHERE d.user_id = u.id)::int AS proof_count,
            array_agg(DISTINCT r.role) AS roles,
            st.student_no, e.section_id, (c.name || ' – ' || s.name) AS section_name
       FROM users u JOIN user_roles r ON r.user_id = u.id
       LEFT JOIN students st ON st.user_id = u.id
       LEFT JOIN enrollments e ON e.student_user_id = u.id AND e.status = 'active'
       LEFT JOIN sections s ON s.id = e.section_id LEFT JOIN classes c ON c.id = s.class_id
      WHERE ($1::text IS NULL OR u.id IN (SELECT user_id FROM user_roles WHERE role = $1))
        AND ($2::text IS NULL OR u.full_name ILIKE $2 OR u.email ILIKE $2 OR u.phone ILIKE $2 OR st.student_no ILIKE $2)
        AND ($3::text IS NULL OR u.status = $3)
        AND ($4::uuid IS NULL OR e.section_id = $4)
      GROUP BY u.id, st.student_no, e.section_id, c.name, s.name
      ORDER BY u.full_name LIMIT 1000`,
    [role, q, status, sectionId],
  )).rows);
  // non-admin viewers (teachers, supervisors) get no contact details of students/parents
  if (!req.ctx.perms.has('users.manage')) {
    for (const r of rows) if (r.roles.some((x) => x === 'student' || x === 'parent')) { r.email = null; r.phone = null; }
  }
  res.json(rows);
});

usersRouter.post('/', requirePerm('users.manage'), async (req, res) => {
  const b = parse(createSchema, req.body);
  const out = await req.tx(async (db) => {
    const r = await createInstitutionUser(db, req.ctx, b);
    await audit(db, req.ctx, 'user.created', 'user', r.user.id, { roles: b.roles, full_name: b.full_name });
    return r;
  });
  res.status(201).json(out);
});

/** Proof documents a person uploaded with their sign-up request (open each with GET /api/files/:id/link). */
usersRouter.get('/:id/signup-documents', requirePerm('users.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT d.id, d.kind, d.created_at, f.id AS file_id, f.original_name, f.mime_type, f.size_bytes
       FROM signup_documents d JOIN files f ON f.id = d.file_id WHERE d.user_id = $1 ORDER BY d.created_at`, [id])).rows));
});

usersRouter.get('/:id', requirePerm('users.view', 'users.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const u = (await db.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.status, u.locale, u.last_login_at, u.last_active_at, u.created_at,
              array(SELECT role FROM user_roles WHERE user_id = u.id) AS roles
         FROM users u WHERE u.id = $1`, [id])).rows[0];
    if (!u) throw notFound();
    const student = (await db.query(
      `SELECT st.*, e.section_id, (c.name || ' – ' || s.name) AS section_name FROM students st
         LEFT JOIN enrollments e ON e.student_user_id = st.user_id AND e.status = 'active'
         LEFT JOIN sections s ON s.id = e.section_id LEFT JOIN classes c ON c.id = s.class_id WHERE st.user_id = $1`, [id])).rows[0] || null;
    const parents = (await db.query(
      `SELECT p.id AS relation_id, p.relation, p.verified_at, u.id, u.full_name, u.phone FROM parent_student_relations p
         JOIN users u ON u.id = p.parent_user_id WHERE p.student_user_id = $1`, [id])).rows;
    const children = (await db.query(
      `SELECT p.id AS relation_id, p.relation, p.verified_at, u.id, u.full_name FROM parent_student_relations p
         JOIN users u ON u.id = p.student_user_id WHERE p.parent_user_id = $1`, [id])).rows;
    const teaching = (await db.query(
      `SELECT ta.id, ta.section_id, ta.subject_id, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name,
              ta.planned_assignments, ta.planned_exams
         FROM teacher_assignments ta JOIN subjects sb ON sb.id = ta.subject_id JOIN sections s ON s.id = ta.section_id
         JOIN classes c ON c.id = s.class_id WHERE ta.teacher_user_id = $1`, [id])).rows;
    return { ...u, student, parents, children, teaching };
  });
  if (!req.ctx.perms.has('users.manage') && out.roles.some((r) => r === 'student' || r === 'parent')) {
    out.email = null; out.phone = null;
  }
  res.json(out);
});

usersRouter.patch('/:id', requirePerm('users.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    full_name: z.string().min(3).optional(),
    email: z.string().email().nullable().optional(),
    phone: phone.nullable().optional(),
    status: z.enum(['active', 'suspended', 'pending']).optional(),
    roles: z.array(z.string()).min(1).optional(),
    student_no: z.string().nullable().optional(),
    date_of_birth: dateStr.nullable().optional(),
    employee_no: z.string().max(50).nullable().optional(),
    specialization: z.string().max(100).nullable().optional(),
  }), req.body);
  const out = await req.tx(async (db) => {
    const target = (await db.query('SELECT u.*, array(SELECT role FROM user_roles WHERE user_id = u.id) AS roles FROM users u WHERE id = $1', [id])).rows[0];
    if (!target) throw notFound();
    const principal = req.ctx.roles.some((r) => ['school_principal', 'university_president', 'super_admin'].includes(r));
    if (target.roles.some((r) => ADMIN_ROLES.includes(r)) && !principal) throw forbidden('cannot_edit_admin');
    if (b.roles?.some((r) => ADMIN_ROLES.includes(r)) && !principal) throw forbidden('cannot_grant_admin');
    if (id === req.ctx.userId && (b.status === 'suspended' || b.roles)) throw forbidden('cannot_change_own_access');

    const fields = {};
    for (const k of ['full_name', 'email', 'phone', 'status']) if (b[k] !== undefined) fields[k] = k === 'email' && b[k] ? b[k].toLowerCase() : b[k];
    if (Object.keys(fields).length) {
      try {
        await db.query(`UPDATE users SET ${Object.keys(fields).map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE id = $1`, [id, ...Object.values(fields)]);
      } catch (e) {
        if (e.code === '23505') throw conflict('duplicate_account');
        throw e;
      }
    }
    if (b.roles) {
      await db.query('DELETE FROM user_roles WHERE user_id = $1', [id]);
      for (const r of b.roles) await db.query('INSERT INTO user_roles (user_id, role, institution_id) VALUES ($1,$2,$3)', [id, r, req.ctx.institutionId]);
    }
    if (b.student_no !== undefined || b.date_of_birth !== undefined) {
      await db.query('UPDATE students SET student_no = coalesce($2, student_no), date_of_birth = coalesce($3, date_of_birth) WHERE user_id = $1', [id, b.student_no, b.date_of_birth]);
    }
    if (b.employee_no !== undefined || b.specialization !== undefined) {
      await db.query(
        `UPDATE teachers SET employee_no = CASE WHEN $2 THEN $3 ELSE employee_no END,
                specialization = CASE WHEN $4 THEN $5 ELSE specialization END WHERE user_id = $1`,
        [id, b.employee_no !== undefined, b.employee_no ?? null, b.specialization !== undefined, b.specialization ?? null]);
    }
    if (b.status === 'suspended' && target.status === 'pending') {
      await db.query('DELETE FROM parent_student_relations WHERE parent_user_id = $1 AND verified_at IS NULL', [id]);
    }
    if (b.status === 'suspended') await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
    if (b.status === 'active' && target.status === 'pending') {
      await notify(db, req.ctx.institutionId, [id], { type: 'account_approved', title: 'تم تفعيل حسابك', body: 'يمكنك الآن تسجيل الدخول', data: {} });
    }
    await audit(db, req.ctx, b.status && b.status !== target.status ? `user.${b.status}` : 'user.updated', 'user', id, b);
    return { ok: true };
  });
  res.json(out);
});

usersRouter.post('/:id/reset-password', requirePerm('users.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const temp = `${randomToken(6)}4m`;
  await req.tx(async (db) => {
    const t = (await db.query('SELECT array(SELECT role FROM user_roles WHERE user_id = $1) AS roles', [id])).rows[0];
    if (!t.roles.length) throw notFound();
    if (t.roles.some((r) => ADMIN_ROLES.includes(r)) && !req.ctx.roles.some((r) => ['school_principal', 'university_president', 'super_admin'].includes(r))) throw forbidden();
    await db.query('UPDATE users SET password_hash = $2, must_change_password = true WHERE id = $1', [id, await hashPassword(temp)]);
    await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [id]);
    await audit(db, req.ctx, 'user.password_reset', 'user', id);
  });
  res.json({ temporary_password: temp });
});

// ------------------------------------------------------------ Excel / CSV import
// Columns (header row, Arabic or English): full_name | email | phone | role | student_no | section | password
// "section" is "Class name – Section name" (e.g. "الصف الأول – A") or a section id.
const HEADER_ALIASES = {
  full_name: ['full_name', 'name', 'الاسم', 'الاسم الكامل'],
  email: ['email', 'البريد', 'البريد الإلكتروني'],
  phone: ['phone', 'الهاتف', 'رقم الهاتف', 'الجوال'],
  role: ['role', 'الدور', 'نوع الحساب'],
  student_no: ['student_no', 'الرقم', 'رقم الطالب'],
  section: ['section', 'الشعبة', 'الصف'],
  password: ['password', 'كلمة المرور'],
  parent_of: ['parent_of', 'ولي أمر', 'رقم الابن'],
};
const ROLE_ALIASES = { 'طالب': 'student', 'مدرس': 'teacher', 'معلم': 'teacher', 'آنسة': 'teacher', 'دكتور': 'professor', 'ولي أمر': 'parent', 'موظف': 'staff', 'مشرف': 'supervisor' };

async function readSheet(file) {
  const wb = new ExcelJS.Workbook();
  if (file.originalname.toLowerCase().endsWith('.csv')) {
    const { Readable } = await import('node:stream');
    await wb.csv.read(Readable.from(file.buffer));
  } else {
    await wb.xlsx.load(file.buffer);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw badRequest('empty_file');
  const header = [];
  ws.getRow(1).eachCell((cell, col) => {
    const v = String(cell.value ?? '').trim().toLowerCase();
    const key = Object.entries(HEADER_ALIASES).find(([, al]) => al.map((a) => a.toLowerCase()).includes(v))?.[0];
    if (key) header[col] = key;
  });
  if (!header.includes('full_name')) throw badRequest('missing_full_name_column');
  const rows = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const obj = { _row: n };
    row.eachCell((cell, col) => {
      if (!header[col]) return;
      const v = cell.value && typeof cell.value === 'object' ? (cell.value.text ?? cell.value.result ?? '') : cell.value;
      obj[header[col]] = String(v ?? '').trim();
    });
    if (obj.full_name) rows.push(obj);
  });
  return rows;
}

usersRouter.post('/import', requirePerm('users.manage'), upload.single('file'), async (req, res) => {
  if (!req.file) throw badRequest('file_required');
  const dryRun = req.query.dry_run === 'true';
  const rows = await readSheet(req.file);
  if (rows.length > 5000) throw badRequest('too_many_rows', 'Maximum 5000 rows per file');
  const report = { total: rows.length, created: 0, failed: 0, results: [] };

  const sections = await req.tx(async (db) => (await db.query(
    `SELECT s.id, lower(c.name || ' – ' || s.name) AS k1, lower(c.name || ' - ' || s.name) AS k2 FROM sections s JOIN classes c ON c.id = s.class_id`)).rows);
  const findSection = (v) => {
    if (!v) return undefined;
    const l = v.toLowerCase();
    return sections.find((s) => s.id === v || s.k1 === l || s.k2 === l)?.id ?? null;
  };

  for (const r of rows) {
    // each row in its own transaction (savepoint semantics): one bad row doesn't block the rest
    try {
      const role = ROLE_ALIASES[r.role] || (r.role || 'student').toLowerCase();
      const sectionId = findSection(r.section);
      if (sectionId === null) throw badRequest('unknown_section', `Section not found: ${r.section}`);
      const input = parse(createSchema, {
        full_name: r.full_name, email: r.email || undefined, phone: r.phone || undefined,
        password: r.password || undefined, roles: [role], student_no: r.student_no || undefined, section_id: sectionId,
      });
      const out = await req.tx(async (db) => {
        let children;
        if (role === 'parent' && r.parent_of) {
          const kid = (await db.query('SELECT user_id FROM students WHERE student_no = $1', [r.parent_of])).rows[0];
          if (!kid) throw badRequest('unknown_student_no', r.parent_of);
          children = [kid.user_id];
        }
        const created = await createInstitutionUser(db, req.ctx, { ...input, children });
        if (dryRun) throw Object.assign(new Error('dry-run'), { dryRun: true, created });
        await audit(db, req.ctx, 'user.imported', 'user', created.user.id, { row: r._row, role });
        return created;
      });
      report.created++;
      report.results.push({ row: r._row, ok: true, user_id: out.user.id, full_name: out.user.full_name, email: out.user.email, phone: out.user.phone, temporary_password: out.temporary_password });
    } catch (e) {
      if (e.dryRun) { report.created++; report.results.push({ row: r._row, ok: true, dry_run: true }); continue; }
      report.failed++;
      report.results.push({ row: r._row, ok: false, full_name: r.full_name, email: r.email || null, error: e.code || 'error', message: e.message, details: e.details });
    }
  }
  if (!dryRun) await req.tx((db) => audit(db, req.ctx, 'users.import_finished', 'import', null, { total: report.total, created: report.created, failed: report.failed }));
  res.json(report);
});

// ------------------------------------------------------------ enrollment
usersRouter.post('/:id/enroll', requirePerm('enrollment.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { section_id } = parse(z.object({ section_id: uuid }), req.body);
  await req.tx(async (db) => {
    const s = await db.query('SELECT 1 FROM students WHERE user_id = $1', [id]);
    if (!s.rows.length) throw badRequest('not_a_student');
    await db.query("UPDATE enrollments SET status = 'transferred' WHERE student_user_id = $1 AND status = 'active' AND section_id <> $2", [id, section_id]);
    await db.query(
      `INSERT INTO enrollments (institution_id, student_user_id, section_id) VALUES ($1,$2,$3)
       ON CONFLICT (student_user_id, section_id) DO UPDATE SET status = 'active', enrolled_at = now()`,
      [req.ctx.institutionId, id, section_id],
    );
    await audit(db, req.ctx, 'student.enrolled', 'user', id, { section_id });
  });
  res.json({ ok: true });
});

// parental consent for minors (recorded by staff after receiving the signed form, or by a verified parent)
usersRouter.post('/:id/parental-consent', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const allowed = req.ctx.perms.has('users.manage') ||
      (await db.query('SELECT 1 FROM parent_student_relations WHERE parent_user_id = $1 AND student_user_id = $2 AND verified_at IS NOT NULL', [req.ctx.userId, id])).rows.length;
    if (!allowed) throw forbidden();
    const r = await db.query('UPDATE students SET parental_consent_at = now(), parental_consent_by = $2 WHERE user_id = $1', [id, req.ctx.userId]);
    if (!r.rowCount) throw notFound();
    await audit(db, req.ctx, 'student.parental_consent', 'user', id);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ parent ↔ student links
export const parentLinksRouter = Router();

parentLinksRouter.get('/', requirePerm('enrollment.manage'), async (req, res) => {
  const pending = req.query.pending === 'true';
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT p.*, pu.full_name AS parent_name, pu.phone AS parent_phone, su.full_name AS student_name, st.student_no
       FROM parent_student_relations p JOIN users pu ON pu.id = p.parent_user_id JOIN users su ON su.id = p.student_user_id
       LEFT JOIN students st ON st.user_id = su.id
      WHERE (NOT $1 OR p.verified_at IS NULL) ORDER BY p.created_at DESC`, [pending])).rows));
});

parentLinksRouter.post('/', requirePerm('enrollment.manage'), async (req, res) => {
  const b = parse(z.object({ parent_user_id: uuid, student_user_id: uuid, relation: z.enum(['father', 'mother', 'guardian']).default('guardian') }), req.body);
  const link = await req.tx(async (db) => {
    const l = await linkParent(db, req.ctx, b.parent_user_id, b.student_user_id, b.relation, true);
    await audit(db, req.ctx, 'parent.linked', 'parent_student_relation', l.id, b);
    return l;
  });
  res.status(201).json(link);
});

// a parent asks to be linked to a child using the student number + date of birth; staff then verify
parentLinksRouter.post('/request', async (req, res) => {
  if (!req.ctx.roles.includes('parent')) throw forbidden();
  const b = parse(z.object({ student_no: z.string().min(1), date_of_birth: dateStr, relation: z.enum(['father', 'mother', 'guardian']).default('guardian') }), req.body);
  const link = await req.tx(async (db) => {
    const s = (await db.query('SELECT user_id FROM students WHERE student_no = $1 AND date_of_birth = $2', [b.student_no, b.date_of_birth])).rows[0];
    if (!s) throw notFound('student_not_found', 'No student matches this number and date of birth');
    const l = await linkParent(db, req.ctx, req.ctx.userId, s.user_id, b.relation, false);
    await audit(db, req.ctx, 'parent.link_requested', 'parent_student_relation', l.id);
    return { id: l.id, verified: Boolean(l.verified_at) };
  });
  res.status(201).json(link);
});

parentLinksRouter.post('/:id/verify', requirePerm('enrollment.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = (await db.query('UPDATE parent_student_relations SET verified_at = now(), verified_by = $2 WHERE id = $1 AND verified_at IS NULL RETURNING parent_user_id', [id, req.ctx.userId])).rows[0];
    if (!r) throw notFound();
    await notify(db, req.ctx.institutionId, [r.parent_user_id], { type: 'parent_link_verified', title: 'تم ربط حسابك بالطالب', body: 'يمكنك الآن متابعة بيانات ابنك', data: {} });
    await audit(db, req.ctx, 'parent.link_verified', 'parent_student_relation', id);
  });
  res.json({ ok: true });
});

parentLinksRouter.delete('/:id', requirePerm('enrollment.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query('DELETE FROM parent_student_relations WHERE id = $1', [id]);
    if (!r.rowCount) throw notFound();
    await audit(db, req.ctx, 'parent.unlinked', 'parent_student_relation', id);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ teacher assignments
export const teacherAssignmentsRouter = Router();

teacherAssignmentsRouter.get('/', async (req, res) => {
  const teacherId = req.query.teacher_id || null;
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT ta.*, u.full_name AS teacher_name, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name
       FROM teacher_assignments ta JOIN users u ON u.id = ta.teacher_user_id JOIN subjects sb ON sb.id = ta.subject_id
       JOIN sections s ON s.id = ta.section_id JOIN classes c ON c.id = s.class_id
      WHERE ($1::uuid IS NULL OR ta.teacher_user_id = $1) ORDER BY u.full_name, c.level`, [teacherId])).rows));
});

teacherAssignmentsRouter.post('/', requirePerm('enrollment.manage'), async (req, res) => {
  const b = parse(z.object({ teacher_user_id: uuid, section_id: uuid, subject_id: uuid, planned_assignments: z.number().int().nonnegative().optional(), planned_exams: z.number().int().nonnegative().optional(), periods_per_week: z.number().int().min(0).max(30).nullable().optional() }), req.body);
  const row = await req.tx(async (db) => {
    const t = await db.query("SELECT 1 FROM user_roles WHERE user_id = $1 AND role IN ('teacher','professor')", [b.teacher_user_id]);
    if (!t.rows.length) throw badRequest('not_a_teacher');
    const r = (await db.query(
      `INSERT INTO teacher_assignments (institution_id, teacher_user_id, section_id, subject_id, planned_assignments, planned_exams, periods_per_week)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (teacher_user_id, section_id, subject_id) DO UPDATE SET planned_assignments = EXCLUDED.planned_assignments, planned_exams = EXCLUDED.planned_exams, periods_per_week = EXCLUDED.periods_per_week
       RETURNING *`,
      [req.ctx.institutionId, b.teacher_user_id, b.section_id, b.subject_id, b.planned_assignments ?? null, b.planned_exams ?? null, b.periods_per_week ?? null],
    )).rows[0];
    await audit(db, req.ctx, 'teacher.assigned', 'teacher_assignment', r.id, b);
    return r;
  });
  res.status(201).json(row);
});

teacherAssignmentsRouter.delete('/:id', requirePerm('enrollment.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query('DELETE FROM teacher_assignments WHERE id = $1', [id]);
    if (!r.rowCount) throw notFound();
    await audit(db, req.ctx, 'teacher.unassigned', 'teacher_assignment', id);
  });
  res.json({ ok: true });
});
