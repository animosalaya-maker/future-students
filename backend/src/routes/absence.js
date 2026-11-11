import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionTeachers, usersWithRoles } from '../lib/notify.js';
import { ADMIN_ROLES } from '../lib/rbac.js';
import { isVerifiedParentOf, studentSection, teachesSection } from '../lib/scope.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const absenceRouter = Router();

export const REASONS = ['illness', 'doctor_visit', 'family', 'travel', 'official_appointment', 'personal', 'other'];
export const REASON_LABELS_AR = {
  illness: 'مرض', doctor_visit: 'مراجعة طبيب', family: 'ظرف عائلي', travel: 'سفر',
  official_appointment: 'موعد رسمي', personal: 'ظرف شخصي', other: 'سبب آخر',
};
const OPEN = ['pending', 'approved', 'needs_admin_review'];
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';

const createSchema = z.object({
  student_user_id: uuid.optional(),            // required for parents; students submit for themselves
  kind: z.enum(['advance', 'emergency']).default('advance'),
  scope: z.enum(['full_day', 'lecture']).default('full_day'),
  absence_date: dateStr,
  timetable_period_id: uuid.optional(),
  reason: z.enum(REASONS),
  details: z.string().max(3000).optional(),
  file_ids: z.array(uuid).max(5).optional(),
  save_as_draft: z.boolean().optional(),
}).refine((b) => b.scope === 'full_day' || b.timetable_period_id, { message: 'timetable_period_id required for a lecture absence', path: ['timetable_period_id'] });

async function settings(db) {
  return (await db.query('SELECT * FROM institution_settings')).rows[0];
}
async function todayIn(db, tz) {
  return (await db.query('SELECT (now() AT TIME ZONE $1)::date::text AS d', [tz])).rows[0].d;
}
const addDays = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

/** Who reviews a request: admins, plus the teachers responsible for the student (or the lecture's professor). */
async function reviewersOf(db, request) {
  const admins = await usersWithRoles(db, ADMIN_ROLES);
  let teachers = [];
  if (request.scope === 'lecture' && request.professor_user_id) teachers = [request.professor_user_id];
  else if (request.section_id) teachers = await sectionTeachers(db, request.section_id);
  return { admins, teachers };
}

async function canReview(db, ctx, r) {
  if (ctx.isAdmin) return true;
  if (!ctx.roles.some((x) => x === 'teacher' || x === 'professor')) return false;
  if (r.scope === 'lecture') return r.professor_user_id === ctx.userId || (r.section_id && (await teachesSection(db, ctx.userId, r.section_id, r.subject_id)));
  return r.section_id ? teachesSection(db, ctx.userId, r.section_id) : false;
}

async function canSee(db, ctx, r) {
  if (r.submitted_by === ctx.userId || r.student_user_id === ctx.userId) return true;
  if (ctx.roles.includes('parent') && (await isVerifiedParentOf(db, ctx.userId, r.student_user_id))) return true;
  return canReview(db, ctx, r);
}

async function logEvent(db, ctx, r, action, from, to, note) {
  await db.query(
    'INSERT INTO absence_request_events (institution_id, absence_request_id, actor_user_id, action, from_status, to_status, note) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [ctx.institutionId, r.id, ctx.userId, action, from, to, note || null]);
}

const DETAIL_SQL = `
  SELECT r.*, su.full_name AS student_name, sb.full_name AS submitted_by_name, db.full_name AS decided_by_name,
         (c.name || ' – ' || s.name) AS section_name, d.name AS department_name, i.name AS institution_name,
         subj.name AS subject_name, pu.full_name AS professor_name, p.period_no, p.starts_at AS period_starts_at
    FROM absence_requests r
    JOIN users su ON su.id = r.student_user_id JOIN users sb ON sb.id = r.submitted_by
    LEFT JOIN users db ON db.id = r.decided_by
    LEFT JOIN sections s ON s.id = r.section_id LEFT JOIN classes c ON c.id = s.class_id
    LEFT JOIN departments d ON d.id = c.department_id
    JOIN institutions i ON i.id = r.institution_id
    LEFT JOIN subjects subj ON subj.id = r.subject_id LEFT JOIN users pu ON pu.id = r.professor_user_id
    LEFT JOIN timetable_periods p ON p.id = r.timetable_period_id`;

/** Validate the business rules of a request (lead time, emergency path, documents, duplicates). */
async function validateRequest(db, ctx, r, fileCount) {
  const s = await settings(db);
  const today = await todayIn(db, s.timezone);
  if (r.absence_date < today) throw badRequest('date_in_past', 'Absence date is in the past');
  if (r.kind === 'advance') {
    const earliest = addDays(today, s.absence_lead_days);
    if (r.absence_date < earliest) {
      throw badRequest('lead_time_not_met',
        `Advance requests must be submitted at least ${s.absence_lead_days} day(s) before the absence (earliest date: ${earliest}).` +
        (s.allow_emergency_absence ? ' Use an emergency request for same-day absence.' : ''),
        { earliest_date: earliest, lead_days: s.absence_lead_days, emergency_allowed: s.allow_emergency_absence });
    }
  } else {
    if (!s.allow_emergency_absence) throw forbidden('emergency_not_allowed', 'This institution does not accept emergency requests');
    if (r.absence_date !== today) throw badRequest('emergency_today_only', 'Emergency requests are only for today; use an advance request for later dates');
  }
  if (s.document_required_reasons.includes(r.reason) && !fileCount) {
    throw badRequest('document_required', 'A supporting document is required for this reason', { reason: r.reason });
  }
  const dup = await db.query(
    `SELECT id FROM absence_requests WHERE student_user_id = $1 AND absence_date = $2 AND status = ANY($3) AND id <> $4
       AND (scope = 'full_day' OR $5 = 'full_day' OR timetable_period_id = $6)`,
    [r.student_user_id, r.absence_date, OPEN, r.id || ZERO_UUID, r.scope, r.timetable_period_id || null]);
  if (dup.rows.length) throw conflict('duplicate_request', 'A request for this date already exists', { existing_id: dup.rows[0].id });
}

async function notifySubmitted(db, ctx, r) {
  const { admins, teachers } = await reviewersOf(db, r);
  const student = (await db.query('SELECT full_name FROM users WHERE id = $1', [r.student_user_id])).rows[0].full_name;
  const prefix = r.kind === 'emergency' ? 'طلب غياب طارئ' : 'طلب غياب جديد';
  await notify(db, ctx.institutionId, [...admins, ...teachers].filter((u) => u !== ctx.userId), {
    type: 'absence_request_submitted',
    title: prefix,
    body: `${student} – ${r.absence_date} – ${REASON_LABELS_AR[r.reason]}`,
    data: { absence_request_id: r.id, student_id: r.student_user_id, date: r.absence_date },
  });
}

// ------------------------------------------------------------ submit
absenceRouter.post('/', requirePerm('absence.submit'), async (req, res) => {
  const b = parse(createSchema, req.body);
  const out = await req.tx(async (db) => {
    const s = await settings(db);
    let studentId;
    if (req.ctx.roles.includes('parent') && b.student_user_id && b.student_user_id !== req.ctx.userId) {
      if (!(await isVerifiedParentOf(db, req.ctx.userId, b.student_user_id))) throw forbidden('not_your_child', 'You are not a verified guardian of this student');
      studentId = b.student_user_id;
    } else if (req.ctx.roles.includes('student')) {
      if (!s.allow_student_absence_requests) throw forbidden('students_cannot_submit', 'Only parents can submit absence requests in this institution');
      studentId = req.ctx.userId;
    } else {
      throw badRequest('student_user_id_required');
    }
    const sec = await studentSection(db, studentId);
    if (!sec) throw badRequest('student_not_enrolled');

    let period = null;
    if (b.scope === 'lecture') {
      period = (await db.query(
        'SELECT p.*, t.section_id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active WHERE p.id = $1', [b.timetable_period_id])).rows[0];
      if (!period || period.section_id !== sec.section_id) throw badRequest('period_not_in_student_timetable');
      const dow = new Date(`${b.absence_date}T12:00:00Z`).getUTCDay();
      if (period.specific_date ? period.specific_date !== b.absence_date : period.day_of_week !== dow) {
        throw badRequest('period_not_on_date', 'This lecture does not take place on the selected date');
      }
    }

    const draft = Boolean(b.save_as_draft);
    const candidate = { ...b, student_user_id: studentId, timetable_period_id: period?.id };
    if (!draft) await validateRequest(db, req.ctx, candidate, b.file_ids?.length || 0);

    const r = (await db.query(
      `INSERT INTO absence_requests (institution_id, student_user_id, submitted_by, section_id, kind, scope, absence_date,
              timetable_period_id, subject_id, professor_user_id, reason, details, status, submitted_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13, CASE WHEN $13 = 'pending' THEN now() END) RETURNING *`,
      [req.ctx.institutionId, studentId, req.ctx.userId, sec.section_id, b.kind, b.scope, b.absence_date,
        period?.id || null, period?.subject_id || null, period?.teacher_user_id || null, b.reason, b.details || null, draft ? 'draft' : 'pending'])).rows[0];

    if (b.file_ids?.length) {
      const own = await db.query('SELECT id FROM files WHERE id = ANY($1::uuid[]) AND uploaded_by = $2', [b.file_ids, req.ctx.userId]);
      if (own.rows.length !== new Set(b.file_ids).size) throw badRequest('invalid_files');
      await db.query('UPDATE files SET is_sensitive = true WHERE id = ANY($1::uuid[])', [b.file_ids]); // medical reports are private
      for (const f of own.rows) await db.query('INSERT INTO absence_attachments (absence_request_id, file_id, institution_id) VALUES ($1,$2,$3)', [r.id, f.id, req.ctx.institutionId]);
    }
    await logEvent(db, req.ctx, r, draft ? 'draft_saved' : 'submitted', null, r.status);
    if (!draft) await notifySubmitted(db, req.ctx, r);
    await audit(db, req.ctx, draft ? 'absence_request.draft' : 'absence_request.submitted', 'absence_request', r.id,
      { student_user_id: studentId, date: b.absence_date, kind: b.kind, scope: b.scope, reason: b.reason });
    return r;
  });
  res.status(201).json(out);
});

/** Send a saved draft. */
absenceRouter.post('/:id/submit', requirePerm('absence.submit'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const r = (await db.query('SELECT * FROM absence_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r || r.submitted_by !== req.ctx.userId) throw notFound();
    if (r.status !== 'draft') throw badRequest('not_a_draft');
    const files = (await db.query('SELECT count(*)::int AS n FROM absence_attachments WHERE absence_request_id = $1', [id])).rows[0].n;
    await validateRequest(db, req.ctx, r, files);
    const u = (await db.query("UPDATE absence_requests SET status = 'pending', submitted_at = now(), version = version + 1 WHERE id = $1 RETURNING *", [id])).rows[0];
    await logEvent(db, req.ctx, u, 'submitted', 'draft', 'pending');
    await notifySubmitted(db, req.ctx, u);
    await audit(db, req.ctx, 'absence_request.submitted', 'absence_request', id, { from_draft: true });
    return u;
  });
  res.json(out);
});

/** Edit a draft before sending it (only the submitter). */
absenceRouter.patch('/:id', requirePerm('absence.submit'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    kind: z.enum(['advance', 'emergency']).optional(),
    absence_date: dateStr.optional(),
    reason: z.enum(REASONS).optional(),
    details: z.string().max(3000).nullable().optional(),
    file_ids: z.array(uuid).max(5).optional(),
  }), req.body);
  const out = await req.tx(async (db) => {
    const r = (await db.query('SELECT * FROM absence_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r || r.submitted_by !== req.ctx.userId) throw notFound();
    if (r.status !== 'draft') throw badRequest('not_a_draft', 'Only drafts can be edited');
    if (r.scope === 'lecture' && b.absence_date && b.absence_date !== r.absence_date) throw badRequest('cannot_change_lecture_date');
    const u = (await db.query(
      `UPDATE absence_requests SET kind = coalesce($2, kind), absence_date = coalesce($3, absence_date), reason = coalesce($4, reason),
              details = CASE WHEN $5 THEN $6 ELSE details END, version = version + 1 WHERE id = $1 RETURNING *`,
      [id, b.kind || null, b.absence_date || null, b.reason || null, b.details !== undefined, b.details ?? null])).rows[0];
    if (b.file_ids) {
      const own = await db.query('SELECT id FROM files WHERE id = ANY($1::uuid[]) AND uploaded_by = $2', [b.file_ids, req.ctx.userId]);
      if (own.rows.length !== new Set(b.file_ids).size) throw badRequest('invalid_files');
      await db.query('DELETE FROM absence_attachments WHERE absence_request_id = $1', [id]);
      await db.query('UPDATE files SET is_sensitive = true WHERE id = ANY($1::uuid[])', [b.file_ids]);
      for (const f of own.rows) await db.query('INSERT INTO absence_attachments (absence_request_id, file_id, institution_id) VALUES ($1,$2,$3)', [id, f.id, req.ctx.institutionId]);
    }
    await logEvent(db, req.ctx, u, 'draft_edited', 'draft', 'draft');
    return u;
  });
  res.json(out);
});

// ------------------------------------------------------------ list & detail
absenceRouter.get('/', async (req, res) => {
  const f = parse(z.object({
    status: z.string().optional(), student_id: uuid.optional(), section_id: uuid.optional(),
    from: dateStr.optional(), to: dateStr.optional(), q: z.string().max(100).optional(), kind: z.enum(['advance', 'emergency']).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(200), offset: z.coerce.number().int().min(0).default(0),
  }), req.query);
  const rows = await req.tx(async (db) => {
    const c = req.ctx;
    // which requests may this user see?
    let scopeSql = 'false'; const params = [c.userId];
    if (c.isAdmin) scopeSql = 'true';
    else {
      const parts = ['r.submitted_by = $1', 'r.student_user_id = $1'];
      if (c.roles.includes('parent')) parts.push('r.student_user_id IN (SELECT student_user_id FROM parent_student_relations WHERE parent_user_id = $1 AND verified_at IS NOT NULL)');
      if (c.roles.some((x) => x === 'teacher' || x === 'professor')) {
        parts.push(`(r.scope = 'full_day' AND r.section_id IN (SELECT section_id FROM teacher_assignments WHERE teacher_user_id = $1 UNION SELECT id FROM sections WHERE homeroom_teacher_id = $1))`);
        parts.push(`(r.scope = 'lecture' AND (r.professor_user_id = $1 OR EXISTS (SELECT 1 FROM teacher_assignments ta WHERE ta.teacher_user_id = $1 AND ta.section_id = r.section_id AND ta.subject_id = r.subject_id)))`);
      }
      scopeSql = parts.join(' OR ');
    }
    const statuses = f.status ? f.status.split(',') : null;
    params.push(statuses, f.student_id || null, f.section_id || null, f.from || null, f.to || null, f.q ? `%${f.q}%` : null, f.kind || null);
    return (await db.query(
      `${DETAIL_SQL}
        WHERE (((${scopeSql}) AND r.status <> 'draft') OR (r.status = 'draft' AND r.submitted_by = $1))
        AND ($2::text[] IS NULL OR r.status = ANY($2)) AND ($3::uuid IS NULL OR r.student_user_id = $3)
        AND ($4::uuid IS NULL OR r.section_id = $4) AND ($5::date IS NULL OR r.absence_date >= $5)
        AND ($6::date IS NULL OR r.absence_date <= $6) AND ($7::text IS NULL OR su.full_name ILIKE $7)
        AND ($8::text IS NULL OR r.kind = $8)
        ORDER BY (r.status = 'pending') DESC, r.absence_date DESC, r.created_at DESC, r.id LIMIT $9 OFFSET $10`, [...params, f.limit, f.offset])).rows;
  });
  res.json(rows);
});

absenceRouter.get('/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const r = (await db.query(`${DETAIL_SQL} WHERE r.id = $1`, [id])).rows[0];
    if (!r || !(await canSee(db, req.ctx, r))) throw notFound();
    if (r.status === 'draft' && r.submitted_by !== req.ctx.userId) throw notFound();
    r.attachments = (await db.query(
      'SELECT f.id, f.original_name, f.mime_type, f.size_bytes FROM absence_attachments a JOIN files f ON f.id = a.file_id WHERE a.absence_request_id = $1', [id])).rows;
    r.events = (await db.query(
      `SELECT e.action, e.from_status, e.to_status, e.note, e.created_at, u.full_name AS actor_name
         FROM absence_request_events e JOIN users u ON u.id = e.actor_user_id WHERE e.absence_request_id = $1 ORDER BY e.id`, [id])).rows;
    r.can_review = ['pending', 'needs_admin_review'].includes(r.status) && (r.status === 'pending' ? await canReview(db, req.ctx, r) : req.ctx.isAdmin);
    r.can_reopen = ['approved', 'rejected'].includes(r.status) && req.ctx.perms.has('absence.reopen');
    return r;
  });
  res.json(out);
});

// ------------------------------------------------------------ decisions
async function decide(req, decision) {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ note: z.string().max(2000).optional(), version: z.number().int().optional() }), req.body);
  if (decision === 'rejected' && !b.note?.trim()) throw badRequest('rejection_note_required', 'A reason must be written when rejecting');
  return req.tx(async (db) => {
    const r = (await db.query('SELECT * FROM absence_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r || !(await canSee(db, req.ctx, r))) throw notFound();
    // pending -> any authorized reviewer; needs_admin_review -> admins only.
    // A rejected/approved request can only change after an admin reopens it.
    if (r.status === 'needs_admin_review') {
      if (!req.ctx.isAdmin) throw forbidden('admin_review_required');
    } else if (r.status === 'pending') {
      if (!(await canReview(db, req.ctx, r))) throw forbidden('not_a_reviewer');
    } else {
      throw conflict('already_decided', `Request is already ${r.status}`, { status: r.status, decided_by: r.decided_by });
    }
    if (b.version && b.version !== r.version) throw conflict('stale_version', 'The request changed; reload it');

    const u = (await db.query(
      `UPDATE absence_requests SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4, version = version + 1
        WHERE id = $1 RETURNING *`, [id, decision, req.ctx.userId, b.note?.trim() || null])).rows[0];
    await logEvent(db, req.ctx, u, decision === 'approved' ? 'approved' : 'rejected', r.status, decision, b.note);

    const parents = await parentsOf(db, [r.student_user_id]);
    const student = (await db.query('SELECT full_name FROM users WHERE id = $1', [r.student_user_id])).rows[0].full_name;
    if (decision === 'approved') {
      // record the approved, excused absence in attendance for that day (or that lecture)
      await db.query(
        `INSERT INTO attendance (institution_id, student_user_id, section_id, date, timetable_period_id, status, note, absence_request_id, recorded_by)
         VALUES ($1,$2,$3,$4,$5,'excused_approved',$6,$7,$8)
         ON CONFLICT (student_user_id, date, (coalesce(timetable_period_id, '00000000-0000-0000-0000-000000000000'::uuid)))
         DO UPDATE SET status = 'excused_approved', note = EXCLUDED.note, absence_request_id = EXCLUDED.absence_request_id,
                       recorded_by = EXCLUDED.recorded_by, recorded_at = now()`,
        [req.ctx.institutionId, r.student_user_id, r.section_id, r.absence_date, r.timetable_period_id, `طلب غياب معتمد: ${REASON_LABELS_AR[r.reason]}`, r.id, req.ctx.userId]);
      await notify(db, req.ctx.institutionId, [...parents, r.student_user_id], {
        type: 'absence_request_decided', title: 'تم قبول طلب الغياب', body: `${student} – ${r.absence_date}`,
        data: { absence_request_id: id, status: 'approved' },
      });
      // teachers learn the student will not attend
      const { teachers } = await reviewersOf(db, r);
      await notify(db, req.ctx.institutionId, teachers.filter((t) => t !== req.ctx.userId), {
        type: 'absence_approved_info', title: 'غياب معتمد', body: `${student} لن يحضر بتاريخ ${r.absence_date}`,
        data: { absence_request_id: id, student_id: r.student_user_id, date: r.absence_date },
      });
    } else {
      await notify(db, req.ctx.institutionId, [...parents, r.student_user_id], {
        type: 'absence_request_decided', title: 'تم رفض طلب الغياب', body: `${student} – ${r.absence_date}: ${b.note}`,
        data: { absence_request_id: id, status: 'rejected' },
      });
    }
    await audit(db, req.ctx, `absence_request.${decision}`, 'absence_request', id, { student_user_id: r.student_user_id, date: r.absence_date, note: b.note || null, previous_status: r.status });
    return u;
  });
}

absenceRouter.post('/:id/approve', requirePerm('absence.review'), async (req, res) => res.json(await decide(req, 'approved')));
absenceRouter.post('/:id/reject', requirePerm('absence.review'), async (req, res) => res.json(await decide(req, 'rejected')));

/** Admin reopens a decided request for review (policy: admin_can_override_decision). */
absenceRouter.post('/:id/reopen', requirePerm('absence.reopen'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { note } = parse(z.object({ note: z.string().min(3).max(2000) }), req.body);
  const out = await req.tx(async (db) => {
    const s = await settings(db);
    if (!s.admin_can_override_decision) throw forbidden('override_disabled', 'Institution policy does not allow reopening decisions');
    const r = (await db.query('SELECT * FROM absence_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r) throw notFound();
    if (!['approved', 'rejected'].includes(r.status)) throw badRequest('not_decided');
    if (r.status === 'approved') {
      // the approved excuse no longer stands until re-decided
      await db.query("DELETE FROM attendance WHERE absence_request_id = $1 AND status = 'excused_approved'", [id]);
    }
    const u = (await db.query("UPDATE absence_requests SET status = 'needs_admin_review', version = version + 1 WHERE id = $1 RETURNING *", [id])).rows[0];
    await logEvent(db, req.ctx, u, 'reopened', r.status, 'needs_admin_review', note);
    await notify(db, req.ctx.institutionId, [...(await parentsOf(db, [r.student_user_id])), r.student_user_id, r.decided_by].filter((x) => x && x !== req.ctx.userId), {
      type: 'absence_request_reopened', title: 'إعادة فتح طلب غياب', body: `${r.absence_date}: ${note}`, data: { absence_request_id: id },
    });
    await audit(db, req.ctx, 'absence_request.reopened', 'absence_request', id, { previous_status: r.status, note });
    return u;
  });
  res.json(out);
});

/** The submitter cancels a draft/pending request, or an approved one before its date. */
absenceRouter.post('/:id/cancel', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const r = (await db.query('SELECT * FROM absence_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r) throw notFound();
    const isOwner = r.submitted_by === req.ctx.userId || (req.ctx.roles.includes('parent') && (await isVerifiedParentOf(db, req.ctx.userId, r.student_user_id)));
    if (!isOwner) throw forbidden('not_owner');
    const s = await settings(db);
    const today = await todayIn(db, s.timezone);
    const cancellable = ['draft', 'pending', 'needs_admin_review'].includes(r.status) || (r.status === 'approved' && r.absence_date > today);
    if (!cancellable) throw badRequest('cannot_cancel');
    if (r.status === 'approved') await db.query("DELETE FROM attendance WHERE absence_request_id = $1 AND status = 'excused_approved'", [id]);
    const u = (await db.query("UPDATE absence_requests SET status = 'cancelled', version = version + 1 WHERE id = $1 RETURNING *", [id])).rows[0];
    await logEvent(db, req.ctx, u, 'cancelled', r.status, 'cancelled');
    if (r.status !== 'draft') {
      const { admins, teachers } = await reviewersOf(db, r);
      await notify(db, req.ctx.institutionId, [...admins, ...teachers], { type: 'absence_request_cancelled', title: 'إلغاء طلب غياب', body: r.absence_date, data: { absence_request_id: id } });
    }
    await audit(db, req.ctx, 'absence_request.cancelled', 'absence_request', id, { previous_status: r.status });
    return u;
  });
  res.json(out);
});

// ------------------------------------------------------------ reports dashboard
absenceRouter.get('/reports/summary', requirePerm('reports.view'), async (req, res) => {
  const f = parse(z.object({ from: dateStr.optional(), to: dateStr.optional(), section_id: uuid.optional() }), req.query);
  const p = [f.from || null, f.to || null, f.section_id || null];
  const filter = (t) => `($1::date IS NULL OR ${t}.absence_date >= $1) AND ($2::date IS NULL OR ${t}.absence_date <= $2) AND ($3::uuid IS NULL OR ${t}.section_id = $3) AND ${t}.status <> 'draft'`;
  const where = filter('absence_requests');
  const out = await req.tx(async (db) => {
    const totals = (await db.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'approved')::int AS approved,
              count(*) FILTER (WHERE status = 'rejected')::int AS rejected,
              count(*) FILTER (WHERE status IN ('pending','needs_admin_review'))::int AS pending,
              count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
              count(*) FILTER (WHERE kind = 'emergency')::int AS emergency
         FROM absence_requests WHERE ${where}`, p)).rows[0];
    const by_reason = (await db.query(`SELECT reason, count(*)::int AS count FROM absence_requests WHERE ${where} GROUP BY reason ORDER BY count DESC`, p)).rows
      .map((r) => ({ ...r, label: REASON_LABELS_AR[r.reason] }));
    const top_absent_students = (await db.query(
      `SELECT a.student_user_id, u.full_name, (c.name || ' – ' || s.name) AS section_name,
              count(*) FILTER (WHERE a.status IN ('absent','unexcused'))::int AS unexcused,
              count(*) FILTER (WHERE a.status IN ('excused','excused_approved'))::int AS excused,
              count(*) FILTER (WHERE a.status = 'late')::int AS late,
              count(*) FILTER (WHERE a.status IN ('absent','unexcused','excused','excused_approved'))::int AS total_absences
         FROM attendance a JOIN users u ON u.id = a.student_user_id
         LEFT JOIN sections s ON s.id = a.section_id LEFT JOIN classes c ON c.id = s.class_id
        WHERE ($1::date IS NULL OR a.date >= $1) AND ($2::date IS NULL OR a.date <= $2) AND ($3::uuid IS NULL OR a.section_id = $3)
        GROUP BY a.student_user_id, u.full_name, c.name, s.name
        HAVING count(*) FILTER (WHERE a.status IN ('absent','unexcused','excused','excused_approved')) > 0
        ORDER BY total_absences DESC LIMIT 20`, p)).rows;
    const decisions = (await db.query(
      `SELECT e.created_at, e.action, e.note, e.to_status, u.full_name AS actor_name, su.full_name AS student_name, r.absence_date, r.id AS absence_request_id
         FROM absence_request_events e JOIN absence_requests r ON r.id = e.absence_request_id
         JOIN users u ON u.id = e.actor_user_id JOIN users su ON su.id = r.student_user_id
        WHERE e.action IN ('approved','rejected','reopened') AND ${filter('r')}
        ORDER BY e.id DESC LIMIT 100`, p)).rows;
    return { totals, by_reason, top_absent_students, decisions };
  });
  res.json(out);
});
