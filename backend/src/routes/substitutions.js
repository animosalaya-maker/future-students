import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionStudents } from '../lib/notify.js';
import { assignSubstitute, cancelTeacherAbsence, createTeacherAbsence, substitutionCandidates } from '../lib/substitutions.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

// "This teacher won't come": absences, automatic substitute teachers, free periods.
export const teacherAbsencesRouter = Router();
export const substitutionsRouter = Router();

teacherAbsencesRouter.post('/', requirePerm('timetable.manage'), async (req, res) => {
  const b = parse(z.object({
    teacher_user_id: uuid,
    starts_on: dateStr,
    ends_on: dateStr,
    period_nos: z.array(z.number().int().min(1).max(20)).min(1).max(20).nullable().optional(),
    reason: z.string().max(500).optional(),
    auto_assign: z.boolean().default(true),
  }), req.body);
  const out = await req.tx((db) => createTeacherAbsence(db, req.ctx, {
    teacherId: b.teacher_user_id, startsOn: b.starts_on, endsOn: b.ends_on, periodNos: b.period_nos || null, reason: b.reason, autoAssign: b.auto_assign,
  }));
  res.status(201).json(out);
});

teacherAbsencesRouter.get('/', requirePerm('timetable.manage', 'monitoring.view'), async (req, res) => {
  const f = parse(z.object({ from: dateStr.optional(), to: dateStr.optional(), teacher_id: uuid.optional(), status: z.enum(['active', 'cancelled']).optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT a.*, u.full_name AS teacher_name, cb.full_name AS created_by_name,
            (SELECT count(*) FROM substitutions s WHERE s.absence_id = a.id AND s.status <> 'cancelled')::int AS lessons,
            (SELECT count(*) FROM substitutions s WHERE s.absence_id = a.id AND s.status = 'assigned')::int AS covered,
            (SELECT count(*) FROM substitutions s WHERE s.absence_id = a.id AND s.status = 'open')::int AS open
       FROM teacher_absences a JOIN users u ON u.id = a.teacher_user_id JOIN users cb ON cb.id = a.created_by
      WHERE ($1::date IS NULL OR a.ends_on >= $1) AND ($2::date IS NULL OR a.starts_on <= $2)
        AND ($3::uuid IS NULL OR a.teacher_user_id = $3) AND ($4::text IS NULL OR a.status = $4)
      ORDER BY a.starts_on DESC LIMIT 300`, [f.from || null, f.to || null, f.teacher_id || null, f.status || null])).rows));
});

teacherAbsencesRouter.post('/:id/cancel', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx((db) => cancelTeacherAbsence(db, req.ctx, id)));
});

const SUB_SELECT = `
  SELECT s.*, sb.name AS subject_name, (c.name || ' – ' || sec.name) AS section_name,
         ot.full_name AS original_teacher_name, st.full_name AS substitute_name
    FROM substitutions s JOIN subjects sb ON sb.id = s.subject_id JOIN sections sec ON sec.id = s.section_id
    JOIN classes c ON c.id = sec.class_id JOIN users ot ON ot.id = s.original_teacher_id
    LEFT JOIN users st ON st.id = s.substitute_teacher_id`;

substitutionsRouter.get('/', requirePerm('timetable.manage', 'monitoring.view'), async (req, res) => {
  const f = parse(z.object({ date: dateStr.optional(), from: dateStr.optional(), to: dateStr.optional(), status: z.string().optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `${SUB_SELECT} WHERE ($1::date IS NULL OR s.date = $1) AND ($2::date IS NULL OR s.date >= $2) AND ($3::date IS NULL OR s.date <= $3)
       AND ($4::text[] IS NULL OR s.status = ANY($4)) ORDER BY s.date, s.starts_at, c.level LIMIT 1000`,
    [f.date || null, f.from || null, f.to || null, f.status ? f.status.split(',') : null])).rows));
});

/** A teacher's own cover duties. */
substitutionsRouter.get('/mine', async (req, res) => {
  const from = req.query.from ? parse(dateStr, req.query.from) : null;
  res.json(await req.tx(async (db) => (await db.query(
    `${SUB_SELECT} WHERE s.substitute_teacher_id = $1 AND s.status = 'assigned' AND s.date >= coalesce($2::date, (SELECT (now() AT TIME ZONE timezone)::date FROM institution_settings))
     ORDER BY s.date, s.starts_at`, [req.ctx.userId, from])).rows));
});

substitutionsRouter.get('/:id/candidates', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx(async (db) => {
    const s = (await db.query('SELECT * FROM substitutions WHERE id = $1', [id])).rows[0];
    if (!s) throw notFound();
    return substitutionCandidates(db, s);
  }));
});

substitutionsRouter.post('/:id/assign', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { teacher_user_id } = parse(z.object({ teacher_user_id: uuid }), req.body);
  const out = await req.tx(async (db) => {
    const prev = (await db.query('SELECT * FROM substitutions WHERE id = $1', [id])).rows[0];
    if (!prev) throw notFound();
    const u = await assignSubstitute(db, req.ctx, id, teacher_user_id);
    if (prev.substitute_teacher_id && prev.substitute_teacher_id !== teacher_user_id) {
      await notify(db, req.ctx.institutionId, [prev.substitute_teacher_id], { type: 'substitution_cancelled', title: 'إلغاء حصة بديلة', body: `${prev.date} – الحصة ${prev.period_no}`, data: { substitution_id: id, date: prev.date } });
    }
    const students = await sectionStudents(db, prev.section_id);
    const name = (await db.query('SELECT full_name FROM users WHERE id = $1', [teacher_user_id])).rows[0].full_name;
    await notify(db, req.ctx.institutionId, students, { type: 'substitution_class', title: 'تغيير مدرّس الحصة', body: `${prev.date} الحصة ${prev.period_no}: بديل ${name}`, data: { section_id: prev.section_id, substitution_id: id, date: prev.date } });
    return u;
  });
  res.json(out);
});

/** Nobody covers: the class gets a free/study period (students and, if configured, parents are told). */
substitutionsRouter.post('/:id/free', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { note } = parse(z.object({ note: z.string().max(300).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const s = (await db.query("UPDATE substitutions SET status = 'free_period', substitute_teacher_id = NULL, note = $2, assigned_by = $3, assigned_at = now() WHERE id = $1 AND status <> 'cancelled' RETURNING *", [id, note || null, req.ctx.userId])).rows[0];
    if (!s) throw notFound();
    const settings = (await db.query('SELECT substitution_notify_parents FROM institution_settings')).rows[0];
    const students = await sectionStudents(db, s.section_id);
    const payload = { type: 'substitution_class', title: 'حصة فراغ', body: `${s.date} الحصة ${s.period_no}${note ? `: ${note}` : ''}`, data: { section_id: s.section_id, substitution_id: id, date: s.date } };
    await notify(db, req.ctx.institutionId, students, payload);
    if (settings.substitution_notify_parents) await notify(db, req.ctx.institutionId, await parentsOf(db, students), payload);
    await audit(db, req.ctx, 'substitution.free_period', 'substitution', id, { note });
    return s;
  });
  res.json(out);
});

/** Auto-assign every open cover in a date range. */
substitutionsRouter.post('/auto-assign', requirePerm('timetable.manage'), async (req, res) => {
  const b = parse(z.object({ from: dateStr, to: dateStr }), req.body);
  if (b.to < b.from) throw badRequest('ends_before_start');
  const out = await req.tx(async (db) => {
    const open = (await db.query("SELECT * FROM substitutions WHERE status = 'open' AND date BETWEEN $1 AND $2 ORDER BY date, starts_at", [b.from, b.to])).rows;
    let assigned = 0;
    for (const s of open) {
      const best = (await substitutionCandidates(db, s))[0];
      if (best) { await assignSubstitute(db, req.ctx, s.id, best.teacher_user_id, { auto: true }); assigned++; }
    }
    return { open: open.length, assigned, still_open: open.length - assigned };
  });
  res.json(out);
});

export { conflict, forbidden };
