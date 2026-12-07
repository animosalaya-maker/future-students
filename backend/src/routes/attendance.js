import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden } from '../lib/errors.js';
import { notify, parentsOf } from '../lib/notify.js';
import { assertCanTeach, assertCanViewStudent, coversSection } from '../lib/scope.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const attendanceRouter = Router();

export const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'excused', 'unexcused', 'excused_approved'];

/**
 * Record attendance for a class on a date (whole day, or one timetable period for lectures).
 * Entries created from an approved absence request ("excused_approved") are kept unless an admin overrides.
 */
attendanceRouter.post('/', requirePerm('attendance.record'), async (req, res) => {
  const b = parse(z.object({
    section_id: uuid,
    date: dateStr,
    timetable_period_id: uuid.nullable().optional(),
    records: z.array(z.object({
      student_user_id: uuid,
      status: z.enum(['present', 'absent', 'late', 'excused', 'unexcused']),
      note: z.string().max(500).optional(),
    })).min(1).max(500),
  }), req.body);
  const out = await req.tx(async (db) => {
    let subjectId = null;
    if (b.timetable_period_id) {
      const p = (await db.query('SELECT p.subject_id, t.section_id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id WHERE p.id = $1', [b.timetable_period_id])).rows[0];
      if (!p || p.section_id !== b.section_id) throw badRequest('period_not_in_section');
      subjectId = p.subject_id;
    }
    if (!req.ctx.perms.has('attendance.view_all') && !(await coversSection(db, req.ctx.userId, b.section_id, b.date))) {
      await assertCanTeach(db, req.ctx, b.section_id, subjectId);
    }
    const tz = (await db.query('SELECT timezone, notify_parents_on_absence, notify_parents_on_late FROM institution_settings')).rows[0];
    const today = (await db.query('SELECT (now() AT TIME ZONE $1)::date::text AS d', [tz.timezone])).rows[0].d;
    if (b.date > today) throw badRequest('future_date', 'Attendance cannot be recorded for a future date');

    const enrolled = new Set((await db.query("SELECT student_user_id FROM enrollments WHERE section_id = $1 AND status = 'active'", [b.section_id])).rows.map((r) => r.student_user_id));
    const results = []; const toNotify = [];
    for (const r of b.records) {
      if (!enrolled.has(r.student_user_id)) throw badRequest('student_not_in_section', r.student_user_id);
      const existing = (await db.query(
        `SELECT * FROM attendance WHERE student_user_id = $1 AND date = $2
           AND coalesce(timetable_period_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce($3::uuid, '00000000-0000-0000-0000-000000000000'::uuid)`,
        [r.student_user_id, b.date, b.timetable_period_id || null])).rows[0];
      if (existing?.status === 'excused_approved' && !req.ctx.isAdmin) {
        results.push({ ...existing, kept: 'approved_absence' });
        continue;
      }
      const row = (await db.query(
        `INSERT INTO attendance (institution_id, student_user_id, section_id, date, timetable_period_id, status, note, recorded_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         ON CONFLICT (student_user_id, date, (coalesce(timetable_period_id, '00000000-0000-0000-0000-000000000000'::uuid)))
         DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note, recorded_by = EXCLUDED.recorded_by, recorded_at = now(), absence_request_id = NULL
         RETURNING *`,
        [req.ctx.institutionId, r.student_user_id, b.section_id, b.date, b.timetable_period_id || null, r.status, r.note || null, req.ctx.userId])).rows[0];
      results.push(row);
      if (existing && existing.status !== r.status) {
        await audit(db, req.ctx, 'attendance.changed', 'attendance', row.id, { student_user_id: r.student_user_id, date: b.date, from: existing.status, to: r.status });
      }
      const changed = !existing || existing.status !== r.status;
      if (changed && ((['absent', 'unexcused'].includes(r.status) && tz.notify_parents_on_absence) || (r.status === 'late' && tz.notify_parents_on_late))) {
        toNotify.push(r);
      }
    }
    for (const r of toNotify) {
      const name = (await db.query('SELECT full_name FROM users WHERE id = $1', [r.student_user_id])).rows[0].full_name;
      const label = r.status === 'late' ? 'تأخر' : 'غياب';
      await notify(db, req.ctx.institutionId, [...(await parentsOf(db, [r.student_user_id])), r.student_user_id],
        { type: 'absence_recorded', title: `تسجيل ${label}`, body: `${name} – ${b.date}`, data: { student_id: r.student_user_id, date: b.date, status: r.status } });
    }
    await audit(db, req.ctx, 'attendance.recorded', 'section', b.section_id, { date: b.date, period: b.timetable_period_id || null, count: results.length });
    return results;
  });
  res.status(201).json(out);
});

/** Attendance sheet for a class on a date, including students not yet marked and approved absences. */
attendanceRouter.get('/section/:sectionId', requirePerm('attendance.record', 'attendance.view_all'), async (req, res) => {
  const sectionId = parse(uuid, req.params.sectionId);
  const date = parse(dateStr, req.query.date);
  const periodId = req.query.timetable_period_id || null;
  const rows = await req.tx(async (db) => {
    if (!req.ctx.perms.has('attendance.view_all') && !(await coversSection(db, req.ctx.userId, sectionId, date))) {
      await assertCanTeach(db, req.ctx, sectionId);
    }
    return (await db.query(
      `SELECT u.id AS student_user_id, u.full_name, a.id AS attendance_id, a.status, a.note, a.recorded_at, rb.full_name AS recorded_by_name,
              ar.id AS absence_request_id, ar.status AS absence_request_status, ar.reason AS absence_reason
         FROM enrollments e JOIN users u ON u.id = e.student_user_id
         LEFT JOIN attendance a ON a.student_user_id = u.id AND a.date = $2
              AND coalesce(a.timetable_period_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce($3::uuid, '00000000-0000-0000-0000-000000000000'::uuid)
         LEFT JOIN users rb ON rb.id = a.recorded_by
         LEFT JOIN LATERAL (SELECT id, status, reason FROM absence_requests r WHERE r.student_user_id = u.id AND r.absence_date = $2
                              AND r.status IN ('pending','approved','needs_admin_review') ORDER BY r.created_at DESC LIMIT 1) ar ON true
        WHERE e.section_id = $1 AND e.status = 'active' ORDER BY u.full_name`, [sectionId, date, periodId])).rows;
  });
  res.json(rows);
});

/** A student's attendance history with totals (visible to the student, verified parents, their teachers, admins). */
attendanceRouter.get('/student/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const from = req.query.from ? parse(dateStr, req.query.from) : null;
  const to = req.query.to ? parse(dateStr, req.query.to) : null;
  const out = await req.tx(async (db) => {
    await assertCanViewStudent(db, req.ctx, id);
    const records = (await db.query(
      `SELECT a.*, sb.name AS subject_name, p.period_no, u.full_name AS recorded_by_name FROM attendance a
         LEFT JOIN timetable_periods p ON p.id = a.timetable_period_id LEFT JOIN subjects sb ON sb.id = p.subject_id
         JOIN users u ON u.id = a.recorded_by
        WHERE a.student_user_id = $1 AND ($2::date IS NULL OR a.date >= $2) AND ($3::date IS NULL OR a.date <= $3)
        ORDER BY a.date DESC, p.period_no`, [id, from, to])).rows;
    const summary = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0]));
    for (const r of records) summary[r.status]++;
    return { student_id: id, summary, records };
  });
  res.json(out);
});

attendanceRouter.delete('/:id', async (req, res) => {
  if (!req.ctx.isAdmin) throw forbidden();
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = (await db.query('DELETE FROM attendance WHERE id = $1 RETURNING *', [id])).rows[0];
    if (r) await audit(db, req.ctx, 'attendance.deleted', 'attendance', id, r);
  });
  res.json({ ok: true });
});
