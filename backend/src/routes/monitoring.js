import { Router } from 'express';
import { notFound } from '../lib/errors.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

// ------------------------------------------------------------ teacher monitoring
export const monitoringRouter = Router();
monitoringRouter.use(requirePerm('monitoring.view'));

/**
 * One row per teacher. Besides raw counts, "plan_completion" compares homework/exams actually given with
 * the subject plan set on each teacher assignment (planned_assignments / planned_exams), so teachers are not
 * judged on the raw number of homework alone.
 */
monitoringRouter.get('/teachers', async (req, res) => {
  const days = Number(req.query.days || 30);
  const rows = await req.tx(async (db) => (await db.query(
    `WITH t AS (
       SELECT DISTINCT u.id, u.full_name, u.last_active_at, u.status FROM users u JOIN user_roles r ON r.user_id = u.id
        WHERE r.role IN ('teacher','professor'))
     SELECT t.*,
       (SELECT json_agg(json_build_object('section', c.name || ' – ' || s.name, 'subject', sb.name,
                 'planned_assignments', ta.planned_assignments, 'planned_exams', ta.planned_exams))
          FROM teacher_assignments ta JOIN sections s ON s.id = ta.section_id JOIN classes c ON c.id = s.class_id
          JOIN subjects sb ON sb.id = ta.subject_id WHERE ta.teacher_user_id = t.id) AS teaching,
       (SELECT count(*) FROM assignments a WHERE a.teacher_user_id = t.id AND NOT a.is_deleted)::int AS assignments_total,
       (SELECT count(*) FROM assignments a WHERE a.teacher_user_id = t.id AND NOT a.is_deleted AND a.published_at > now() - make_interval(days => $1))::int AS assignments_recent,
       (SELECT max(published_at) FROM assignments a WHERE a.teacher_user_id = t.id AND NOT a.is_deleted) AS last_assignment_at,
       (SELECT count(*) FROM exams e WHERE e.teacher_user_id = t.id)::int AS exams_total,
       (SELECT count(*) FROM grades g WHERE g.entered_by = t.id)::int AS grades_entered,
       (SELECT count(*) FROM attendance a WHERE a.recorded_by = t.id)::int AS attendance_records,
       (SELECT count(DISTINCT (a.date, a.section_id)) FROM attendance a WHERE a.recorded_by = t.id AND a.date > current_date - $1)::int AS attendance_sessions_recent,
       (SELECT count(*) FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id
          WHERE a.teacher_user_id = t.id AND s.status IN ('submitted','late'))::int AS ungraded_submissions,
       (SELECT count(*) FROM audit_logs l WHERE l.actor_user_id = t.id AND l.created_at > now() - make_interval(days => $1))::int AS actions_recent,
       (SELECT coalesce(sum(planned_assignments),0) FROM teacher_assignments WHERE teacher_user_id = t.id)::int AS planned_assignments,
       (SELECT coalesce(sum(planned_exams),0) FROM teacher_assignments WHERE teacher_user_id = t.id)::int AS planned_exams,
       -- work counted toward the plan: only in planned class/subject pairs, at most the planned amount per pair
       (SELECT coalesce(sum(least(coalesce(ta.planned_assignments,0),
                 (SELECT count(*) FROM assignments a WHERE a.teacher_user_id = t.id AND a.section_id = ta.section_id AND a.subject_id = ta.subject_id AND NOT a.is_deleted)))
              + sum(least(coalesce(ta.planned_exams,0),
                 (SELECT count(*) FROM exams e WHERE e.teacher_user_id = t.id AND e.section_id = ta.section_id AND e.subject_id = ta.subject_id))),0)
          FROM teacher_assignments ta WHERE ta.teacher_user_id = t.id)::int AS plan_done
     FROM t ORDER BY t.full_name`, [days])).rows);
  for (const r of rows) {
    const planned = r.planned_assignments + r.planned_exams;
    r.plan_completion = planned ? Math.round((r.plan_done / planned) * 100) : null;
  }
  res.json(rows);
});

/** Detail page: per class/subject plan vs actual, recent homework, recent activity from the audit log. */
monitoringRouter.get('/teachers/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const t = (await db.query(
      `SELECT u.id, u.full_name, u.email, u.phone, u.last_login_at, u.last_active_at, te.employee_no, te.specialization
         FROM users u JOIN teachers te ON te.user_id = u.id WHERE u.id = $1`, [id])).rows[0];
    if (!t) throw notFound();
    t.plan = (await db.query(
      `SELECT ta.id, (c.name || ' – ' || s.name) AS section_name, sb.name AS subject_name, ta.planned_assignments, ta.planned_exams,
              (SELECT count(*) FROM assignments a WHERE a.teacher_user_id = $1 AND a.section_id = ta.section_id AND a.subject_id = ta.subject_id AND NOT a.is_deleted)::int AS assignments_given,
              (SELECT count(*) FROM exams e WHERE e.teacher_user_id = $1 AND e.section_id = ta.section_id AND e.subject_id = ta.subject_id)::int AS exams_given,
              (SELECT max(date) FROM attendance a WHERE a.recorded_by = $1 AND a.section_id = ta.section_id) AS last_attendance_date
         FROM teacher_assignments ta JOIN sections s ON s.id = ta.section_id JOIN classes c ON c.id = s.class_id JOIN subjects sb ON sb.id = ta.subject_id
        WHERE ta.teacher_user_id = $1 ORDER BY c.level, sb.name`, [id])).rows;
    t.recent_assignments = (await db.query(
      `SELECT a.id, a.title, a.published_at, a.due_at, a.is_deleted, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name,
              (SELECT count(*) FROM assignment_submissions x WHERE x.assignment_id = a.id)::int AS submissions
         FROM assignments a JOIN subjects sb ON sb.id = a.subject_id JOIN sections s ON s.id = a.section_id JOIN classes c ON c.id = s.class_id
        WHERE a.teacher_user_id = $1 ORDER BY a.published_at DESC LIMIT 30`, [id])).rows;
    t.activity = (await db.query(
      'SELECT id, action, entity_type, entity_id, details, created_at FROM audit_logs WHERE actor_user_id = $1 ORDER BY id DESC LIMIT 100', [id])).rows;
    return t;
  });
  res.json(out);
});

// ------------------------------------------------------------ institution overview
export const reportsRouter = Router();
reportsRouter.use(requirePerm('reports.view'));

reportsRouter.get('/overview', async (req, res) => {
  const out = await req.tx(async (db) => {
    const s = (await db.query('SELECT timezone FROM institution_settings')).rows[0];
    const today = (await db.query('SELECT (now() AT TIME ZONE $1)::date::text AS d', [s.timezone])).rows[0].d;
    const counts = (await db.query(`
      SELECT
        (SELECT count(*) FROM user_roles WHERE role = 'student')::int AS students,
        (SELECT count(DISTINCT user_id) FROM user_roles WHERE role IN ('teacher','professor'))::int AS teachers,
        (SELECT count(*) FROM user_roles WHERE role = 'parent')::int AS parents,
        (SELECT count(*) FROM sections)::int AS sections,
        (SELECT count(*) FROM subjects)::int AS subjects,
        (SELECT count(*) FROM users WHERE status = 'pending')::int AS pending_accounts,
        (SELECT count(*) FROM assignments WHERE NOT is_deleted AND published_at > now() - interval '7 days')::int AS assignments_7d,
        (SELECT count(*) FROM exams WHERE starts_at > now() AND status = 'published')::int AS upcoming_exams,
        (SELECT count(*) FROM absence_requests WHERE status IN ('pending','needs_admin_review'))::int AS pending_absence_requests,
        (SELECT count(*) FROM message_reports WHERE status = 'open')::int AS open_message_reports`)).rows[0];
    const att = (await db.query(
      `SELECT count(*) FILTER (WHERE status = 'present')::int AS present, count(*) FILTER (WHERE status = 'late')::int AS late,
              count(*) FILTER (WHERE status IN ('absent','unexcused'))::int AS absent,
              count(*) FILTER (WHERE status IN ('excused','excused_approved'))::int AS excused,
              count(DISTINCT section_id)::int AS sections_recorded
         FROM attendance WHERE date = $1 AND timetable_period_id IS NULL`, [today])).rows[0];
    const marked = att.present + att.late + att.absent + att.excused;
    const trend = (await db.query(
      `SELECT date::text, round(100.0 * count(*) FILTER (WHERE status IN ('present','late')) / nullif(count(*),0), 1)::float AS attendance_rate
         FROM attendance WHERE date > $1::date - 30 AND timetable_period_id IS NULL GROUP BY date ORDER BY date`, [today])).rows;
    return { today, ...counts, attendance_today: { ...att, rate: marked ? Math.round(((att.present + att.late) / marked) * 1000) / 10 : null }, attendance_trend: trend };
  });
  res.json(out);
});

/** Attendance report per section for a date range. */
reportsRouter.get('/attendance', async (req, res) => {
  const f = parse(z.object({ from: dateStr, to: dateStr, section_id: uuid.optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT s.id AS section_id, (c.name || ' – ' || s.name) AS section_name,
            count(*) FILTER (WHERE a.status = 'present')::int AS present, count(*) FILTER (WHERE a.status = 'late')::int AS late,
            count(*) FILTER (WHERE a.status IN ('absent','unexcused'))::int AS absent,
            count(*) FILTER (WHERE a.status IN ('excused','excused_approved'))::int AS excused
       FROM attendance a JOIN sections s ON s.id = a.section_id JOIN classes c ON c.id = s.class_id
      WHERE a.date BETWEEN $1 AND $2 AND ($3::uuid IS NULL OR a.section_id = $3)
      GROUP BY s.id, c.name, s.name, c.level ORDER BY c.level, s.name`, [f.from, f.to, f.section_id || null])).rows));
});

/** Grade averages per section and subject. */
reportsRouter.get('/grades', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT (c.name || ' – ' || s.name) AS section_name, sb.name AS subject_name, count(*)::int AS grades,
            round(avg(100.0 * g.score / g.max_score), 1)::float AS average_percent
       FROM grades g JOIN sections s ON s.id = g.section_id JOIN classes c ON c.id = s.class_id JOIN subjects sb ON sb.id = g.subject_id
      WHERE ($1::uuid IS NULL OR g.semester_id = $1)
      GROUP BY c.level, c.name, s.name, sb.name ORDER BY c.level, s.name, sb.name`, [req.query.semester_id || null])).rows));
});

// ------------------------------------------------------------ audit log (read only — there is no write/delete API)
export const auditRouter = Router();
auditRouter.get('/', requirePerm('audit.view'), async (req, res) => {
  const f = parse(z.object({ actor_id: uuid.optional(), action: z.string().max(80).optional(), entity_id: z.string().max(80).optional(), from: dateStr.optional(), to: dateStr.optional(), before_id: z.coerce.number().int().optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT * FROM audit_logs
      WHERE ($1::uuid IS NULL OR actor_user_id = $1) AND ($2::text IS NULL OR action LIKE $2 || '%')
        AND ($3::text IS NULL OR entity_id = $3) AND ($4::date IS NULL OR created_at >= $4)
        AND ($5::date IS NULL OR created_at < $5::date + 1) AND ($6::bigint IS NULL OR id < $6)
      ORDER BY id DESC LIMIT 200`,
    [f.actor_id || null, f.action || null, f.entity_id || null, f.from || null, f.to || null, f.before_id || null])).rows));
});
