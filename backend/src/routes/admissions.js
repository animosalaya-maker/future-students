import { Router } from 'express';
import { system, withTx } from '../db.js';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound, tooMany } from '../lib/errors.js';
import { notify, usersWithRoles } from '../lib/notify.js';
import { createInstitutionUser, linkParent } from '../lib/users.js';
import { dateStr, parse, phone, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';
import { assertInTenant, nextNumber, todayOf } from './fees.js';

export const STATUSES = ['submitted', 'under_review', 'interview_scheduled', 'accepted', 'rejected', 'waitlisted', 'enrolled'];
// allowed manual transitions (interview_scheduled via /interview, enrolled via /enroll)
const TRANSITIONS = {
  submitted: ['under_review', 'accepted', 'rejected', 'waitlisted'],
  under_review: ['accepted', 'rejected', 'waitlisted'],
  interview_scheduled: ['under_review', 'accepted', 'rejected', 'waitlisted'],
  waitlisted: ['under_review', 'accepted', 'rejected'],
  accepted: ['rejected', 'waitlisted'],
  rejected: ['under_review'],
  enrolled: [],
};
const ADMISSION_MANAGERS = ['school_principal', 'university_president', 'vice_principal', 'staff'];

// ------------------------------------------------------------ public application form (no login)

/** Per-IP limit for the anonymous form (in-memory; put a shared limiter at the proxy for several instances). */
const hits = new Map();
const WINDOW_MS = 60 * 60 * 1000;
setInterval(() => hits.clear(), WINDOW_MS).unref();
function limitPerIp(req, _res, next) {
  const max = Number(process.env.ADMISSIONS_RATE_PER_HOUR || 10);
  const n = (hits.get(req.ip) || 0) + 1;
  hits.set(req.ip, n);
  if (n > max) throw tooMany('too_many_applications', 'Too many applications from this network, try again later');
  next();
}

/** Find an approved, active institution by its public code (platform-level lookup, like login). */
async function institutionByCode(code) {
  const i = await system(async (db) => (await db.query(
    `SELECT i.id, i.code, i.name, i.type, s.admissions_open FROM institutions i JOIN institution_settings s ON s.institution_id = i.id
      WHERE i.code = $1 AND i.is_active AND i.approval_status = 'approved' AND i.subscription_status NOT IN ('suspended','expired')`,
    [String(code).toLowerCase()])).rows[0]);
  if (!i) throw notFound('institution_not_found');
  return i;
}

export const publicAdmissionsRouter = Router();

publicAdmissionsRouter.get('/institutions/:code/admissions', async (req, res) => {
  const inst = await institutionByCode(req.params.code);
  const out = await withTx({ institutionId: inst.id }, async (db) => ({
    institution: { code: inst.code, name: inst.name, type: inst.type },
    open: inst.admissions_open,
    stages: (await db.query('SELECT id, name FROM stages ORDER BY sort, name')).rows,
    classes: (await db.query(
      `SELECT c.id, c.name, c.level, st.name AS stage_name, d.name AS department_name FROM classes c
         LEFT JOIN stages st ON st.id = c.stage_id LEFT JOIN departments d ON d.id = c.department_id ORDER BY st.sort NULLS LAST, c.level, c.name`)).rows,
  }));
  res.json(out);
});

const applicationSchema = z.object({
  child_name: z.string().trim().min(3).max(150),
  date_of_birth: dateStr,
  gender: z.enum(['male', 'female']).optional(),
  desired_class_id: uuid.optional(),
  desired_stage_id: uuid.optional(),
  desired_level: z.string().max(100).optional(),
  previous_school: z.string().max(200).optional(),
  guardian_name: z.string().trim().min(3).max(150),
  guardian_relation: z.enum(['father', 'mother', 'guardian']).default('guardian'),
  guardian_phone: phone,
  guardian_email: z.string().email().max(200).optional(),
  applicant_notes: z.string().max(2000).optional(),
});

publicAdmissionsRouter.post('/institutions/:code/admissions', limitPerIp, async (req, res) => {
  const b = parse(applicationSchema, req.body);
  const inst = await institutionByCode(req.params.code);
  if (!inst.admissions_open) throw forbidden('admissions_closed', 'This institution is not accepting applications now');
  const ctx = { institutionId: inst.id, ip: req.ip, roles: [], name: b.guardian_name };
  const out = await withTx({ institutionId: inst.id }, async (db) => {
    const today = await todayOf(db);
    if (b.date_of_birth >= today) throw badRequest('invalid_date_of_birth');
    await assertInTenant(db, 'classes', b.desired_class_id, 'invalid_class');
    await assertInTenant(db, 'stages', b.desired_stage_id, 'invalid_stage');
    const dup = await db.query(
      `SELECT number FROM admission_applications WHERE guardian_phone = $1 AND lower(child_name) = lower($2) AND date_of_birth = $3
          AND status NOT IN ('rejected','enrolled')`, [b.guardian_phone, b.child_name, b.date_of_birth]);
    if (dup.rows.length) throw conflict('duplicate_application', 'An application for this child is already open', { number: dup.rows[0].number });
    const number = await nextNumber(db, inst.id, 'admission', 'APP');
    const a = (await db.query(
      `INSERT INTO admission_applications (institution_id, number, child_name, date_of_birth, gender, desired_class_id, desired_stage_id, desired_level,
              previous_school, guardian_name, guardian_relation, guardian_phone, guardian_email, applicant_notes, submitted_ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING id, number, status, created_at`,
      [inst.id, number, b.child_name, b.date_of_birth, b.gender || null, b.desired_class_id || null, b.desired_stage_id || null, b.desired_level || null,
        b.previous_school || null, b.guardian_name, b.guardian_relation, b.guardian_phone, b.guardian_email || null, b.applicant_notes || null, req.ip])).rows[0];
    await db.query("INSERT INTO admission_events (institution_id, application_id, action, to_status) VALUES ($1,$2,'submitted','submitted')", [inst.id, a.id]);
    await notify(db, inst.id, await usersWithRoles(db, ADMISSION_MANAGERS), {
      type: 'admission_submitted', title: 'طلب تسجيل جديد', body: `${b.child_name} – ولي الأمر: ${b.guardian_name} (${number})`,
      data: { application_id: a.id, number },
    });
    await audit(db, ctx, 'admissions.application_submitted', 'admission_application', a.id, { number, child_name: b.child_name, public: true });
    return a;
  });
  res.status(201).json({ ...out, institution: { code: inst.code, name: inst.name } });
});

// ------------------------------------------------------------ admissions office (login + admissions.manage)
export const admissionsRouter = Router();
admissionsRouter.use(requirePerm('admissions.manage'));

const LIST_SQL = `
  SELECT a.*, c.name AS desired_class_name, st.name AS desired_stage_name, su.full_name AS student_name, pu.full_name AS parent_name
    FROM admission_applications a LEFT JOIN classes c ON c.id = a.desired_class_id LEFT JOIN stages st ON st.id = a.desired_stage_id
    LEFT JOIN users su ON su.id = a.student_user_id LEFT JOIN users pu ON pu.id = a.parent_user_id`;

async function detail(db, id) {
  const a = (await db.query(`${LIST_SQL} WHERE a.id = $1`, [id])).rows[0];
  if (!a) throw notFound();
  a.events = (await db.query(
    `SELECT e.action, e.from_status, e.to_status, e.note, e.created_at, u.full_name AS actor_name FROM admission_events e
       LEFT JOIN users u ON u.id = e.actor_user_id WHERE e.application_id = $1 ORDER BY e.created_at, e.id`, [id])).rows;
  a.documents = (await db.query(
    `SELECT d.id, d.kind, d.created_at, f.id AS file_id, f.original_name, f.mime_type, f.size_bytes FROM admission_documents d
       JOIN files f ON f.id = d.file_id WHERE d.application_id = $1 ORDER BY d.created_at`, [id])).rows;
  return a;
}
async function logEvent(db, ctx, id, action, from, to, note) {
  await db.query('INSERT INTO admission_events (institution_id, application_id, actor_user_id, action, from_status, to_status, note) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [ctx.institutionId, id, ctx.userId, action, from, to, note || null]);
}
async function lockApp(db, id) {
  const a = (await db.query('SELECT * FROM admission_applications WHERE id = $1 FOR UPDATE', [id])).rows[0];
  if (!a) throw notFound();
  return a;
}

// open / close the public application form
admissionsRouter.get('/settings', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query('SELECT admissions_open FROM institution_settings')).rows[0]));
});
admissionsRouter.patch('/settings', async (req, res) => {
  const b = parse(z.object({ admissions_open: z.boolean() }), req.body);
  await req.tx(async (db) => {
    await db.query('UPDATE institution_settings SET admissions_open = $1, updated_at = now()', [b.admissions_open]);
    await audit(db, req.ctx, 'admissions.settings_updated', 'institution', req.ctx.institutionId, b);
  });
  res.json(b);
});

admissionsRouter.get('/', async (req, res) => {
  const f = parse(z.object({ status: z.string().max(200).optional(), q: z.string().max(100).optional(), class_id: uuid.optional(),
    limit: z.coerce.number().int().min(1).max(500).default(200), offset: z.coerce.number().int().min(0).default(0) }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `${LIST_SQL} WHERE ($1::text[] IS NULL OR a.status = ANY($1)) AND ($2::text IS NULL OR a.child_name ILIKE $2 OR a.guardian_name ILIKE $2 OR a.number ILIKE $2 OR a.guardian_phone ILIKE $2)
        AND ($3::uuid IS NULL OR a.desired_class_id = $3) ORDER BY a.created_at DESC LIMIT $4 OFFSET $5`,
    [f.status ? f.status.split(',') : null, f.q ? `%${f.q}%` : null, f.class_id || null, f.limit, f.offset])).rows));
});

admissionsRouter.get('/summary', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    'SELECT status, count(*)::int AS n FROM admission_applications GROUP BY status ORDER BY status')).rows));
});

admissionsRouter.get('/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx((db) => detail(db, id)));
});

admissionsRouter.patch('/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(applicationSchema.partial().extend({ staff_notes: z.string().max(5000).nullable().optional() }), req.body);
  const out = await req.tx(async (db) => {
    const a = await lockApp(db, id);
    if (a.status === 'enrolled') throw conflict('already_enrolled');
    await assertInTenant(db, 'classes', b.desired_class_id, 'invalid_class');
    await assertInTenant(db, 'stages', b.desired_stage_id, 'invalid_stage');
    const n = { ...a, ...b };
    await db.query(
      `UPDATE admission_applications SET child_name = $2, date_of_birth = $3, gender = $4, desired_class_id = $5, desired_stage_id = $6, desired_level = $7,
              previous_school = $8, guardian_name = $9, guardian_relation = $10, guardian_phone = $11, guardian_email = $12, applicant_notes = $13,
              staff_notes = $14, updated_at = now() WHERE id = $1`,
      [id, n.child_name, n.date_of_birth, n.gender, n.desired_class_id, n.desired_stage_id, n.desired_level, n.previous_school, n.guardian_name,
        n.guardian_relation, n.guardian_phone, n.guardian_email, n.applicant_notes, n.staff_notes]);
    await logEvent(db, req.ctx, id, 'edited', a.status, a.status, Object.keys(b).join(', '));
    await audit(db, req.ctx, 'admissions.application_updated', 'admission_application', id, { fields: Object.keys(b) });
    return detail(db, id);
  });
  res.json(out);
});

admissionsRouter.post('/:id/status', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ status: z.enum(STATUSES), note: z.string().max(2000).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const a = await lockApp(db, id);
    if (!TRANSITIONS[a.status].includes(b.status)) {
      throw conflict('invalid_transition', `Cannot move from ${a.status} to ${b.status}`, { from: a.status, allowed: TRANSITIONS[a.status] });
    }
    if (b.status === 'rejected' && !b.note) throw badRequest('note_required', 'Give a reason for the rejection');
    await db.query('UPDATE admission_applications SET status = $2, updated_at = now() WHERE id = $1', [id, b.status]);
    await logEvent(db, req.ctx, id, 'status_changed', a.status, b.status, b.note);
    await audit(db, req.ctx, 'admissions.status_changed', 'admission_application', id, { from: a.status, to: b.status, note: b.note });
    return detail(db, id);
  });
  res.json(out);
});

admissionsRouter.post('/:id/interview', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ interview_at: z.string().datetime({ offset: true }), location: z.string().max(200).optional(), note: z.string().max(2000).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const a = await lockApp(db, id);
    if (['enrolled', 'rejected'].includes(a.status)) throw conflict('invalid_transition', `Cannot schedule an interview for a ${a.status} application`);
    if (Date.parse(b.interview_at) < Date.now()) throw badRequest('interview_in_past');
    await db.query("UPDATE admission_applications SET status = 'interview_scheduled', interview_at = $2, interview_location = $3, updated_at = now() WHERE id = $1",
      [id, b.interview_at, b.location || null]);
    await logEvent(db, req.ctx, id, a.status === 'interview_scheduled' ? 'interview_rescheduled' : 'interview_scheduled', a.status, 'interview_scheduled',
      [new Date(b.interview_at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', b.location, b.note].filter(Boolean).join(' – '));
    await audit(db, req.ctx, 'admissions.interview_scheduled', 'admission_application', id, b);
    return detail(db, id);
  });
  res.json(out);
});

/** Attach documents the office received (files uploaded by the staff member through POST /api/files). */
admissionsRouter.post('/:id/documents', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ file_ids: z.array(uuid).min(1).max(10),
    kind: z.enum(['birth_certificate', 'id_card', 'previous_report', 'photo', 'medical', 'other']).default('other') }), req.body);
  const out = await req.tx(async (db) => {
    await lockApp(db, id);
    const own = (await db.query('SELECT id FROM files WHERE id = ANY($1::uuid[]) AND uploaded_by = $2', [b.file_ids, req.ctx.userId])).rows;
    if (own.length !== new Set(b.file_ids).size) throw badRequest('invalid_files');
    await db.query('UPDATE files SET is_sensitive = true WHERE id = ANY($1::uuid[])', [b.file_ids]); // personal documents: every access is audited
    for (const f of own) {
      await db.query('INSERT INTO admission_documents (institution_id, application_id, file_id, kind, added_by) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',
        [req.ctx.institutionId, id, f.id, b.kind, req.ctx.userId]);
    }
    await logEvent(db, req.ctx, id, 'documents_added', null, null, `${b.kind} × ${own.length}`);
    await audit(db, req.ctx, 'admissions.documents_added', 'admission_application', id, { file_ids: b.file_ids, kind: b.kind });
    return detail(db, id);
  });
  res.status(201).json(out);
});

/**
 * Turn an accepted application into a student account in a section, plus the guardian's parent account
 * (or link an existing parent account — e.g. a sibling already at the school).
 */
admissionsRouter.post('/:id/enroll', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    section_id: uuid,
    student_no: z.string().max(50).optional(),
    student_email: z.string().email().optional(),
    student_phone: phone.optional(),
    student_password: z.string().min(8).optional(),
    create_parent: z.boolean().default(true),
    parent_user_id: uuid.optional(),            // link an existing parent account instead
    parent_email: z.string().email().optional(), // defaults to the guardian's email / phone on the application
    parent_phone: phone.optional(),
    parent_password: z.string().min(8).optional(),
  }), req.body);
  const out = await req.tx(async (db) => {
    const a = await lockApp(db, id);
    if (a.status === 'enrolled') throw conflict('already_enrolled');
    if (a.status !== 'accepted') throw conflict('not_accepted', 'Only accepted applications can be enrolled');
    await assertInTenant(db, 'sections', b.section_id, 'invalid_section');

    const student = await createInstitutionUser(db, req.ctx, {
      full_name: a.child_name, email: b.student_email, phone: b.student_phone, password: b.student_password,
      roles: ['student'], student_no: b.student_no, section_id: b.section_id, date_of_birth: a.date_of_birth,
    });
    let parent = null;
    if (b.parent_user_id) {
      await linkParent(db, req.ctx, b.parent_user_id, student.user.id, a.guardian_relation, true);
      parent = { user: (await db.query('SELECT id, full_name, email, phone FROM users WHERE id = $1', [b.parent_user_id])).rows[0], existing: true };
    } else if (b.create_parent) {
      const email = (b.parent_email || a.guardian_email || '').toLowerCase() || null;
      const ph = b.parent_phone || a.guardian_phone;
      const existing = (await db.query(
        `SELECT u.id, u.full_name, u.email, u.phone, EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'parent') AS is_parent
           FROM users u WHERE (u.email = $1 OR u.phone = $2)`, [email, ph])).rows;
      if (existing.length > 1 || (existing.length === 1 && !existing[0].is_parent)) {
        throw conflict('guardian_account_conflict', 'The guardian’s email/phone belongs to another account; pass parent_user_id or other contact details');
      }
      if (existing.length === 1) {
        await linkParent(db, req.ctx, existing[0].id, student.user.id, a.guardian_relation, true);
        const { is_parent: _x, ...u } = existing[0];
        parent = { user: u, existing: true };
      } else {
        const p = await createInstitutionUser(db, req.ctx, {
          full_name: a.guardian_name, email: email || undefined, phone: ph, password: b.parent_password,
          roles: ['parent'], children: [student.user.id], relation: a.guardian_relation,
        });
        parent = { ...p, existing: false };
      }
    }
    await db.query("UPDATE admission_applications SET status = 'enrolled', student_user_id = $2, parent_user_id = $3, updated_at = now() WHERE id = $1",
      [id, student.user.id, parent?.user.id || null]);
    await logEvent(db, req.ctx, id, 'enrolled', a.status, 'enrolled', null);
    if (parent?.existing) {
      await notify(db, req.ctx.institutionId, [parent.user.id], {
        type: 'admission_enrolled', title: 'تم تسجيل الطالب', body: `${a.child_name} – ${a.number}`, data: { student_id: student.user.id },
      });
    }
    await audit(db, req.ctx, 'admissions.enrolled', 'admission_application', id, {
      number: a.number, student_user_id: student.user.id, parent_user_id: parent?.user.id || null, section_id: b.section_id, parent_existing: parent?.existing ?? null,
    });
    return { application: await detail(db, id), student, parent };
  });
  res.status(201).json(out);
});
