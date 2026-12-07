// Teacher absences and substitute teachers.
import { audit } from './audit.js';
import { badRequest, conflict, notFound } from './errors.js';
import { notify, parentsOf, sectionStudents } from './notify.js';

/**
 * SQL returning the lessons that actually take place on a date ($1), for the classes/teachers filtered by the caller.
 * A dated period replaces the weekly one with the same number, and a dated period marked replaces_day
 * replaces the whole weekly day of that class (one-off week timetables).
 */
export const LESSONS_ON_DATE = `
  SELECT p.*, t.section_id
    FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
   WHERE (p.specific_date = $1::date
          OR (p.specific_date IS NULL AND p.day_of_week = extract(dow FROM $1::date)::int
              AND NOT EXISTS (SELECT 1 FROM timetable_periods o
                               WHERE o.timetable_id = p.timetable_id AND o.specific_date = $1::date
                                 AND (o.period_no = p.period_no OR o.replaces_day))))`;

const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };
const dow = (s) => new Date(`${s}T12:00:00Z`).getUTCDay();
const overlaps = (a, b) => a.starts_at < b.ends_at && b.starts_at < a.ends_at;

/** Rank teachers who could cover a substitution (free at that time, working that day, under their limits). */
export async function substitutionCandidates(db, sub) {
  const s = (await db.query('SELECT school_days, max_substitutions_per_teacher_day FROM institution_settings')).rows[0];
  const day = dow(sub.date);
  const teachers = (await db.query(
    `SELECT DISTINCT u.id, u.full_name, te.max_periods_per_day, te.work_days
       FROM users u JOIN user_roles r ON r.user_id = u.id AND r.role IN ('teacher','professor')
       LEFT JOIN teachers te ON te.user_id = u.id
      WHERE u.status = 'active' AND u.id <> $1`, [sub.original_teacher_id])).rows;
  const lessons = (await db.query(`${LESSONS_ON_DATE} AND p.teacher_user_id IS NOT NULL`, [sub.date])).rows;
  const subsToday = (await db.query(
    "SELECT * FROM substitutions WHERE date = $1 AND status = 'assigned' AND id <> $2", [sub.date, sub.id])).rows;
  const absentToday = (await db.query(
    "SELECT teacher_user_id, period_nos FROM teacher_absences WHERE status = 'active' AND $1::date BETWEEN starts_on AND ends_on", [sub.date])).rows;
  const unavailable = (await db.query('SELECT teacher_user_id, period_no FROM teacher_unavailability WHERE day_of_week = $1', [day])).rows;
  const weekStart = addDays(sub.date, -day);
  const subsWeek = (await db.query(
    "SELECT substitute_teacher_id, count(*)::int AS n FROM substitutions WHERE status = 'assigned' AND date BETWEEN $1 AND $2 AND id <> $3 GROUP BY 1",
    [weekStart, addDays(weekStart, 6), sub.id])).rows;
  const teachesSubject = new Set((await db.query('SELECT DISTINCT teacher_user_id FROM teacher_assignments WHERE subject_id = $1', [sub.subject_id])).rows.map((r) => r.teacher_user_id));
  const teachesSection = new Set((await db.query('SELECT DISTINCT teacher_user_id FROM teacher_assignments WHERE section_id = $1', [sub.section_id])).rows.map((r) => r.teacher_user_id));

  const slot = { starts_at: sub.starts_at, ends_at: sub.ends_at };
  const out = [];
  for (const t of teachers) {
    if (t.work_days && !t.work_days.includes(day)) continue;
    if (!s.school_days.includes(day)) continue;
    const absent = absentToday.find((a) => a.teacher_user_id === t.id && (!a.period_nos || a.period_nos.includes(sub.period_no)));
    if (absent) continue;
    if (unavailable.some((u) => u.teacher_user_id === t.id && (u.period_no == null || u.period_no === sub.period_no))) continue;
    const own = lessons.filter((l) => l.teacher_user_id === t.id);
    if (own.some((l) => overlaps(l, slot))) continue;
    const covering = subsToday.filter((x) => x.substitute_teacher_id === t.id);
    if (covering.some((x) => overlaps(x, slot))) continue;
    if (covering.length >= s.max_substitutions_per_teacher_day) continue;
    const load = own.length + covering.length;
    if (t.max_periods_per_day != null && load >= t.max_periods_per_day) continue;
    const week = subsWeek.find((w) => w.substitute_teacher_id === t.id)?.n || 0;
    const sameSubject = teachesSubject.has(t.id);
    const knowsSection = teachesSection.has(t.id);
    // prefer: same subject, already teaches this class, fewer covers this week, lighter day, already at school that day
    const score = (sameSubject ? 50 : 0) + (knowsSection ? 20 : 0) - week * 8 - load * 2 + (own.length ? 5 : 0);
    out.push({ teacher_user_id: t.id, full_name: t.full_name, score, same_subject: sameSubject, knows_section: knowsSection, lessons_today: own.length, covers_today: covering.length, covers_this_week: week });
  }
  return out.sort((a, b) => b.score - a.score || a.full_name.localeCompare(b.full_name));
}

async function sectionLabel(db, sectionId) {
  return (await db.query("SELECT c.name || ' – ' || s.name AS n FROM sections s JOIN classes c ON c.id = s.class_id WHERE s.id = $1", [sectionId])).rows[0]?.n || '';
}

export async function assignSubstitute(db, ctx, subId, teacherId, { auto = false } = {}) {
  const sub = (await db.query('SELECT * FROM substitutions WHERE id = $1 FOR UPDATE', [subId])).rows[0];
  if (!sub) throw notFound();
  if (sub.status === 'cancelled') throw conflict('substitution_cancelled');
  const ok = (await substitutionCandidates(db, sub)).find((c) => c.teacher_user_id === teacherId);
  if (!ok) throw conflict('teacher_not_available', 'This teacher is not free at that time');
  const u = (await db.query(
    "UPDATE substitutions SET substitute_teacher_id = $2, status = 'assigned', assigned_by = $3, assigned_at = now() WHERE id = $1 RETURNING *",
    [subId, teacherId, ctx.userId])).rows[0];
  const subject = (await db.query('SELECT name FROM subjects WHERE id = $1', [sub.subject_id])).rows[0]?.name;
  const label = await sectionLabel(db, sub.section_id);
  await notify(db, ctx.institutionId, [teacherId], {
    type: 'substitution_assigned', title: 'حصة بديلة', body: `${sub.date} – الحصة ${sub.period_no} – ${subject} – ${label}`,
    data: { substitution_id: subId, date: sub.date, section_id: sub.section_id },
  });
  await audit(db, ctx, auto ? 'substitution.auto_assigned' : 'substitution.assigned', 'substitution', subId, { teacher_user_id: teacherId, date: sub.date, period_no: sub.period_no });
  return u;
}

/** Tell the class (and parents if the school wants) about covered / free periods of one absence. */
async function announceToSections(db, ctx, absenceId) {
  const s = (await db.query('SELECT substitution_notify_parents FROM institution_settings')).rows[0];
  const rows = (await db.query(
    `SELECT x.*, sb.name AS subject_name, u.full_name AS substitute_name FROM substitutions x
       JOIN subjects sb ON sb.id = x.subject_id LEFT JOIN users u ON u.id = x.substitute_teacher_id
      WHERE x.absence_id = $1 AND x.status IN ('assigned','free_period') ORDER BY x.date, x.period_no`, [absenceId])).rows;
  const bySection = new Map();
  const firstDate = new Map();
  for (const r of rows) {
    if (!bySection.has(r.section_id)) { bySection.set(r.section_id, []); firstDate.set(r.section_id, r.date); }
    bySection.get(r.section_id).push(`${r.date} ح${r.period_no} ${r.subject_name}: ${r.status === 'assigned' ? `بديل ${r.substitute_name}` : 'حصة فراغ'}`);
  }
  for (const [sectionId, lines] of bySection) {
    const students = await sectionStudents(db, sectionId);
    const payload = { type: 'substitution_class', title: 'تغيير مدرّس الحصة', body: lines.slice(0, 6).join(' • '), data: { section_id: sectionId, absence_id: absenceId, date: firstDate.get(sectionId) } };
    await notify(db, ctx.institutionId, students, payload);
    if (s.substitution_notify_parents) await notify(db, ctx.institutionId, await parentsOf(db, students), payload);
  }
}

/**
 * Record that a teacher won't come (dates, optionally only some periods) and create one substitution per
 * affected lesson. With autoAssign, the best free teacher is assigned to each; lessons with nobody free stay open.
 */
export async function createTeacherAbsence(db, ctx, { teacherId, startsOn, endsOn, periodNos = null, reason = null, source = 'admin', leaveId = null, autoAssign = true }) {
  if (endsOn < startsOn) throw badRequest('ends_before_start');
  const days = Math.round((new Date(endsOn) - new Date(startsOn)) / 86400000) + 1;
  if (days > 120) throw badRequest('range_too_long', 'Maximum 120 days at once');
  const t = (await db.query("SELECT 1 FROM user_roles WHERE user_id = $1 AND role IN ('teacher','professor')", [teacherId])).rows[0];
  if (!t) throw badRequest('not_a_teacher');
  const overlap = (await db.query(
    "SELECT id FROM teacher_absences WHERE teacher_user_id = $1 AND status = 'active' AND starts_on <= $3 AND ends_on >= $2", [teacherId, startsOn, endsOn])).rows[0];
  if (overlap) throw conflict('absence_overlaps', 'This teacher already has an absence in these dates', { existing_id: overlap.id });

  const a = (await db.query(
    `INSERT INTO teacher_absences (institution_id, teacher_user_id, starts_on, ends_on, period_nos, reason, source, leave_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [ctx.institutionId, teacherId, startsOn, endsOn, periodNos, reason, source, leaveId, ctx.userId])).rows[0];

  const settings = (await db.query('SELECT school_days FROM institution_settings')).rows[0];
  const holidays = (await db.query('SELECT starts_on, ends_on FROM holidays WHERE starts_on <= $2 AND ends_on >= $1', [startsOn, endsOn])).rows;
  const created = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(startsOn, i);
    if (!settings.school_days.includes(dow(date))) continue;
    if (holidays.some((h) => date >= h.starts_on && date <= h.ends_on)) continue;
    const lessons = (await db.query(`${LESSONS_ON_DATE} AND p.teacher_user_id = $2 ORDER BY p.starts_at`, [date, teacherId])).rows;
    for (const l of lessons) {
      if (periodNos && !periodNos.includes(l.period_no)) continue;
      const s = (await db.query(
        `INSERT INTO substitutions (institution_id, absence_id, date, timetable_period_id, section_id, subject_id, period_no, starts_at, ends_at, original_teacher_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         ON CONFLICT (timetable_period_id, date) WHERE status <> 'cancelled' DO NOTHING RETURNING *`,
        [ctx.institutionId, a.id, date, l.id, l.section_id, l.subject_id, l.period_no, l.starts_at, l.ends_at, teacherId])).rows[0];
      if (s) created.push(s);
    }
  }
  let assigned = 0;
  if (autoAssign) {
    for (const s of created) {
      const best = (await substitutionCandidates(db, s))[0];
      if (best) { await assignSubstitute(db, ctx, s.id, best.teacher_user_id, { auto: true }); assigned++; }
    }
    await announceToSections(db, ctx, a.id);
  }
  await audit(db, ctx, 'teacher_absence.created', 'teacher_absence', a.id, { teacher_user_id: teacherId, starts_on: startsOn, ends_on: endsOn, period_nos: periodNos, source, lessons: created.length, auto_assigned: assigned });
  return { absence: a, lessons: created.length, assigned, open: created.length - assigned };
}

export async function cancelTeacherAbsence(db, ctx, absenceId) {
  const a = (await db.query("UPDATE teacher_absences SET status = 'cancelled' WHERE id = $1 AND status = 'active' RETURNING *", [absenceId])).rows[0];
  if (!a) throw notFound();
  const subs = (await db.query("UPDATE substitutions SET status = 'cancelled' WHERE absence_id = $1 AND status <> 'cancelled' RETURNING *", [absenceId])).rows;
  const subTeachers = [...new Set(subs.map((s) => s.substitute_teacher_id).filter(Boolean))];
  await notify(db, ctx.institutionId, subTeachers, { type: 'substitution_cancelled', title: 'إلغاء حصة بديلة', body: `${a.starts_on} → ${a.ends_on}`, data: { absence_id: absenceId, date: a.starts_on } });
  await audit(db, ctx, 'teacher_absence.cancelled', 'teacher_absence', absenceId, { substitutions: subs.length });
  return { cancelled: subs.length };
}

export { announceToSections };
