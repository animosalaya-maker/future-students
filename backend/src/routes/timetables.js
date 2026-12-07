import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { conflict, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionStudents } from '../lib/notify.js';
import { assertCanViewStudent, studentSection, visibleSectionIds } from '../lib/scope.js';
import { dateStr, parse, timeStr, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const timetablesRouter = Router();

const periodSchema = z.object({
  day_of_week: z.number().int().min(0).max(6).nullable().optional(),
  specific_date: dateStr.nullable().optional(),
  period_no: z.number().int().min(1).max(20),
  subject_id: uuid,
  teacher_user_id: uuid.nullable().optional(),
  room_id: uuid.nullable().optional(),
  starts_at: timeStr,
  ends_at: timeStr,
  locked: z.boolean().optional(),
}).refine((p) => p.day_of_week != null || p.specific_date, 'day_of_week or specific_date required')
  .refine((p) => p.ends_at > p.starts_at, 'ends_at must be after starts_at');

const PERIOD_SELECT = `
  SELECT p.*, sb.name AS subject_name, u.full_name AS teacher_name, r.name AS room_name,
         t.section_id, (c.name || ' – ' || s.name) AS section_name
    FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
    JOIN subjects sb ON sb.id = p.subject_id LEFT JOIN users u ON u.id = p.teacher_user_id
    LEFT JOIN rooms r ON r.id = p.room_id JOIN sections s ON s.id = t.section_id JOIN classes c ON c.id = s.class_id`;

async function activeTimetable(db, ctx, sectionId) {
  const t = (await db.query('SELECT * FROM timetables WHERE section_id = $1 AND is_active', [sectionId])).rows[0];
  if (t) return t;
  return (await db.query('INSERT INTO timetables (institution_id, section_id) VALUES ($1,$2) RETURNING *', [ctx.institutionId, sectionId])).rows[0];
}

/** A teacher or room can't be in two places at overlapping times on the same day. */
async function assertNoClash(db, p, excludeId) {
  const { rows } = await db.query(
    `SELECT p.id, p.teacher_user_id, p.room_id, (c.name || ' – ' || s.name) AS section_name
       FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
       JOIN sections s ON s.id = t.section_id JOIN classes c ON c.id = s.class_id
      WHERE ($1::uuid IS NULL OR p.id <> $1)
        AND ((p.day_of_week = $2 AND p.specific_date IS NULL AND $3::date IS NULL) OR p.specific_date = $3)
        AND p.starts_at < $5::time AND p.ends_at > $4::time
        AND ((p.teacher_user_id = $6 AND $6 IS NOT NULL) OR (p.room_id = $7 AND $7 IS NOT NULL))`,
    [excludeId || null, p.day_of_week ?? null, p.specific_date || null, p.starts_at, p.ends_at, p.teacher_user_id || null, p.room_id || null],
  );
  if (rows.length) {
    const c = rows[0];
    throw conflict(c.teacher_user_id === p.teacher_user_id ? 'teacher_clash' : 'room_clash', `Clash with ${c.section_name}`);
  }
}

async function announceChange(db, ctx, sectionId, teacherIds, detail) {
  const students = await sectionStudents(db, sectionId);
  const payload = { type: 'timetable_changed', title: 'تغيير في الجدول الدراسي', body: detail, data: { section_id: sectionId } };
  await notify(db, ctx.institutionId, [...students, ...teacherIds], payload);
  await notify(db, ctx.institutionId, await parentsOf(db, students), payload);
}

timetablesRouter.get('/section/:sectionId', async (req, res) => {
  const sectionId = parse(uuid, req.params.sectionId);
  const rows = await req.tx(async (db) => {
    const visible = await visibleSectionIds(db, req.ctx);
    if (visible && !visible.includes(sectionId)) throw notFound();
    return (await db.query(`${PERIOD_SELECT} WHERE t.section_id = $1 ORDER BY p.specific_date NULLS FIRST, p.day_of_week, p.period_no`, [sectionId])).rows;
  });
  res.json(rows);
});

/**
 * The caller's schedule for a date (default today): a student's class, a parent's child (student_id),
 * or a teacher's own periods. One-off changes on a specific date replace the weekly period with the same number.
 */
timetablesRouter.get('/my', async (req, res) => {
  let date = req.query.date ? parse(dateStr, req.query.date) : null;
  const rows = await req.tx(async (db) => {
    if (!date) {
      date = (await db.query('SELECT (now() AT TIME ZONE timezone)::date::text AS d FROM institution_settings')).rows[0].d;
    }
    const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
    const studentId = req.query.student_id || (req.ctx.roles.includes('student') ? req.ctx.userId : null);
    let where; let params;
    if (studentId) {
      await assertCanViewStudent(db, req.ctx, studentId);
      const sec = await studentSection(db, studentId);
      if (!sec) return [];
      where = 't.section_id = $3'; params = [dow, date, sec.section_id];
    } else {
      where = 'p.teacher_user_id = $3'; params = [dow, date, req.ctx.userId];
    }
    // a dated period replaces the weekly one with the same number; replaces_day replaces the whole weekly day
    const periods = (await db.query(
      `${PERIOD_SELECT}
        WHERE ${where} AND (p.specific_date = $2 OR (p.day_of_week = $1 AND p.specific_date IS NULL AND NOT EXISTS (
          SELECT 1 FROM timetable_periods o WHERE o.timetable_id = p.timetable_id AND o.specific_date = $2
             AND (o.period_no = p.period_no OR o.replaces_day))))
        ORDER BY p.starts_at`, params)).rows;
    // substitute teachers / free periods for that date
    const subs = periods.length ? (await db.query(
      `SELECT s.timetable_period_id, s.status, s.note, u.full_name AS substitute_name, s.substitute_teacher_id
         FROM substitutions s LEFT JOIN users u ON u.id = s.substitute_teacher_id
        WHERE s.date = $1 AND s.status <> 'cancelled' AND s.timetable_period_id = ANY($2)`, [date, periods.map((p) => p.id)])).rows : [];
    for (const p of periods) {
      const s = subs.find((x) => x.timetable_period_id === p.id);
      if (s) p.substitution = { status: s.status, substitute_name: s.substitute_name, substitute_teacher_id: s.substitute_teacher_id, note: s.note };
      if (!studentId && s) p.teacher_absent = true; // the teacher's own lesson is covered by someone else
    }
    if (!studentId) {
      // lessons this teacher covers for an absent colleague
      const covers = (await db.query(
        `SELECT s.timetable_period_id AS id, s.period_no, s.starts_at, s.ends_at, s.subject_id, s.section_id, sb.name AS subject_name,
                (c.name || ' – ' || sec.name) AS section_name, ot.full_name AS original_teacher_name, r.name AS room_name, s.id AS substitution_id
           FROM substitutions s JOIN subjects sb ON sb.id = s.subject_id JOIN sections sec ON sec.id = s.section_id
           JOIN classes c ON c.id = sec.class_id JOIN users ot ON ot.id = s.original_teacher_id
           JOIN timetable_periods tp ON tp.id = s.timetable_period_id LEFT JOIN rooms r ON r.id = tp.room_id
          WHERE s.date = $1 AND s.substitute_teacher_id = $2 AND s.status = 'assigned'`, [date, req.ctx.userId])).rows;
      for (const c of covers) periods.push({ ...c, is_substitution: true });
      periods.sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)));
    }
    return periods;
  });
  res.json({ date, periods: rows });
});

/** Replace the whole weekly timetable of a section. */
timetablesRouter.put('/section/:sectionId', requirePerm('timetable.manage'), async (req, res) => {
  const sectionId = parse(uuid, req.params.sectionId);
  const { periods } = parse(z.object({ periods: z.array(periodSchema).max(100) }), req.body);
  const out = await req.tx(async (db) => {
    const t = await activeTimetable(db, req.ctx, sectionId);
    const before = (await db.query('SELECT teacher_user_id FROM timetable_periods WHERE timetable_id = $1', [t.id])).rows.map((r) => r.teacher_user_id);
    await db.query('DELETE FROM timetable_periods WHERE timetable_id = $1 AND specific_date IS NULL AND NOT locked', [t.id]);
    for (const p of periods) {
      await assertNoClash(db, p, null);
      await db.query(
        `INSERT INTO timetable_periods (institution_id, timetable_id, day_of_week, specific_date, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [req.ctx.institutionId, t.id, p.day_of_week ?? null, p.specific_date || null, p.period_no, p.subject_id, p.teacher_user_id || null, p.room_id || null, p.starts_at, p.ends_at],
      );
    }
    await db.query('UPDATE timetables SET updated_at = now() WHERE id = $1', [t.id]);
    await announceChange(db, req.ctx, sectionId, [...before, ...periods.map((p) => p.teacher_user_id)].filter(Boolean), 'تم تحديث الجدول الأسبوعي');
    await audit(db, req.ctx, 'timetable.replaced', 'timetable', t.id, { section_id: sectionId, periods: periods.length });
    return (await db.query(`${PERIOD_SELECT} WHERE t.id = $1 ORDER BY p.day_of_week, p.period_no`, [t.id])).rows;
  });
  res.json(out);
});

timetablesRouter.post('/section/:sectionId/periods', requirePerm('timetable.manage'), async (req, res) => {
  const sectionId = parse(uuid, req.params.sectionId);
  const p = parse(periodSchema, req.body);
  const row = await req.tx(async (db) => {
    const t = await activeTimetable(db, req.ctx, sectionId);
    await assertNoClash(db, p, null);
    let r;
    try {
      r = (await db.query(
        `INSERT INTO timetable_periods (institution_id, timetable_id, day_of_week, specific_date, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
        [req.ctx.institutionId, t.id, p.day_of_week ?? null, p.specific_date || null, p.period_no, p.subject_id, p.teacher_user_id || null, p.room_id || null, p.starts_at, p.ends_at],
      )).rows[0];
    } catch (e) {
      if (e.code === '23505') throw conflict('period_exists', 'This period number is already used on that day');
      throw e;
    }
    const subject = (await db.query('SELECT name FROM subjects WHERE id = $1', [p.subject_id])).rows[0];
    await announceChange(db, req.ctx, sectionId, [p.teacher_user_id].filter(Boolean),
      p.specific_date ? `تغيير بتاريخ ${p.specific_date}: الحصة ${p.period_no} ${subject.name}` : `إضافة حصة ${p.period_no}: ${subject.name}`);
    await audit(db, req.ctx, 'timetable.period_added', 'timetable_period', r.id, p);
    return r;
  });
  res.status(201).json(row);
});

timetablesRouter.patch('/periods/:id', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const cur = (await db.query('SELECT p.*, t.section_id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id WHERE p.id = $1', [id])).rows[0];
    if (!cur) throw notFound();
    const merged = parse(periodSchema, { ...cur, ...req.body, starts_at: (req.body?.starts_at || cur.starts_at).slice(0, 5), ends_at: (req.body?.ends_at || cur.ends_at).slice(0, 5) });
    await assertNoClash(db, merged, id);
    const r = (await db.query(
      `UPDATE timetable_periods SET day_of_week = $2, specific_date = $3, period_no = $4, subject_id = $5, teacher_user_id = $6,
              room_id = $7, starts_at = $8, ends_at = $9, locked = $10 WHERE id = $1 RETURNING *`,
      [id, merged.day_of_week ?? null, merged.specific_date || null, merged.period_no, merged.subject_id, merged.teacher_user_id || null, merged.room_id || null, merged.starts_at, merged.ends_at, merged.locked ?? cur.locked],
    )).rows[0];
    await announceChange(db, req.ctx, cur.section_id, [cur.teacher_user_id, merged.teacher_user_id].filter(Boolean), `تعديل الحصة ${merged.period_no}`);
    await audit(db, req.ctx, 'timetable.period_updated', 'timetable_period', id, { before: cur, after: merged });
    return r;
  });
  res.json(out);
});

timetablesRouter.delete('/periods/:id', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const cur = (await db.query('SELECT p.*, t.section_id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id WHERE p.id = $1', [id])).rows[0];
    if (!cur) throw notFound();
    await db.query('DELETE FROM timetable_periods WHERE id = $1', [id]);
    await announceChange(db, req.ctx, cur.section_id, [cur.teacher_user_id].filter(Boolean), `إلغاء الحصة ${cur.period_no}`);
    await audit(db, req.ctx, 'timetable.period_deleted', 'timetable_period', id, cur);
  });
  res.json({ ok: true });
});
