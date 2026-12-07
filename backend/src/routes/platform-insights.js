// Platform owner views across all institutions: owner overview, every registered teacher, teacher detail, CSV export.
// Mounted inside platformRouter (super admin only, permission platform.manage).
import { Router } from 'express';
import { system } from '../db.js';
import { audit } from '../lib/audit.js';
import { notFound } from '../lib/errors.js';
import { parse, uuid, z } from '../lib/validate.js';

export const platformInsightsRouter = Router();

// ------------------------------------------------------------ owner overview
platformInsightsRouter.get('/overview', async (_req, res) => {
  const out = await system(async (db) => {
    const totals = (await db.query(`
      SELECT
        (SELECT count(*) FROM institutions WHERE type = 'school' AND approval_status = 'approved')::int AS schools,
        (SELECT count(*) FROM institutions WHERE type = 'university' AND approval_status = 'approved')::int AS universities,
        (SELECT count(*) FROM institutions WHERE approval_status = 'pending')::int AS pending_applications,
        (SELECT count(*) FROM institutions WHERE NOT is_active AND approval_status = 'approved')::int AS suspended_institutions,
        (SELECT count(DISTINCT r.user_id) FROM user_roles r JOIN users u ON u.id = r.user_id WHERE r.role IN ('teacher','professor') AND u.status = 'active')::int AS teachers,
        (SELECT count(*) FROM user_roles r JOIN users u ON u.id = r.user_id WHERE r.role = 'student' AND u.status = 'active')::int AS students,
        (SELECT count(*) FROM user_roles r JOIN users u ON u.id = r.user_id WHERE r.role = 'parent' AND u.status = 'active')::int AS parents,
        (SELECT count(*) FROM users WHERE status = 'pending')::int AS pending_users,
        (SELECT count(*) FROM users WHERE last_active_at > now() - interval '1 day')::int AS active_today,
        (SELECT count(*) FROM users WHERE last_active_at > now() - interval '7 days')::int AS active_7d,
        (SELECT coalesce(sum(amount), 0) FROM payments)::float AS revenue_total,
        (SELECT coalesce(sum(amount), 0) FROM payments WHERE paid_at >= date_trunc('month', now()))::float AS revenue_this_month,
        (SELECT count(*) FROM subscriptions WHERE status = 'active' AND (ends_on IS NULL OR ends_on >= current_date))::int AS active_subscriptions,
        (SELECT count(*) FROM subscriptions WHERE status = 'active' AND ends_on BETWEEN current_date AND current_date + 30)::int AS subscriptions_ending_30d,
        (SELECT count(*) FROM error_reports WHERE resolved_at IS NULL)::int AS open_errors`)).rows[0];
    const months = (await db.query(`
      WITH m AS (SELECT generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') AS month)
      SELECT to_char(m.month, 'YYYY-MM') AS month,
             (SELECT coalesce(sum(amount), 0) FROM payments p WHERE date_trunc('month', p.paid_at) = m.month)::float AS revenue,
             (SELECT count(*) FROM users u WHERE date_trunc('month', u.created_at) = m.month)::int AS new_users,
             (SELECT count(*) FROM institutions i WHERE date_trunc('month', i.created_at) = m.month)::int AS new_institutions
        FROM m ORDER BY m.month`)).rows;
    const institutions = (await db.query(`
      SELECT i.id, i.name, i.code, i.type, i.city, i.subscription_status, i.is_active, i.approval_status, i.created_at,
             (SELECT count(*) FROM user_roles r WHERE r.institution_id = i.id AND r.role = 'student')::int AS students,
             (SELECT count(DISTINCT r.user_id) FROM user_roles r WHERE r.institution_id = i.id AND r.role IN ('teacher','professor'))::int AS teachers,
             (SELECT count(*) FROM users u WHERE u.institution_id = i.id AND u.last_active_at > now() - interval '7 days')::int AS active_7d,
             (SELECT coalesce(sum(amount), 0) FROM payments p WHERE p.institution_id = i.id)::float AS paid_total,
             (SELECT max(s.ends_on) FROM subscriptions s WHERE s.institution_id = i.id AND s.status = 'active') AS subscription_ends_on
        FROM institutions i ORDER BY active_7d DESC, students DESC LIMIT 50`)).rows;
    const pending = (await db.query(`
      SELECT i.id, i.name, i.type, i.city, i.created_at, u.full_name AS applicant, u.email
        FROM institutions i LEFT JOIN users u ON u.id = i.principal_user_id
       WHERE i.approval_status = 'pending' ORDER BY i.created_at`)).rows;
    const recent = (await db.query(`
      SELECT a.id, a.action, a.actor_name, a.created_at, i.name AS institution_name
        FROM audit_logs a LEFT JOIN institutions i ON i.id = a.institution_id
       WHERE a.action NOT LIKE 'auth.%' ORDER BY a.id DESC LIMIT 15`)).rows;
    return { totals, months, institutions, pending_applications: pending, recent_activity: recent };
  });
  res.json(out);
});

// ------------------------------------------------------------ all registered teachers
const listSchema = z.object({
  q: z.string().max(100).optional(),
  institution_id: uuid.optional(),
  institution_type: z.enum(['school', 'university']).optional(),
  status: z.enum(['active', 'pending', 'suspended']).optional(),
  sort: z.enum(['name', 'last_active', 'load', 'created']).default('name'),
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0),
});

const TEACHERS_SQL = `
  WITH t AS (
    SELECT DISTINCT ON (u.id) u.id, u.full_name, u.email, u.phone, u.status, u.created_at, u.last_login_at, u.last_active_at,
           u.institution_id, i.name AS institution_name, i.code AS institution_code, i.type AS institution_type, i.city AS institution_city,
           te.employee_no, te.specialization, te.max_periods_per_week, te.work_days
      FROM users u JOIN user_roles r ON r.user_id = u.id AND r.role IN ('teacher','professor')
      JOIN institutions i ON i.id = u.institution_id
      LEFT JOIN teachers te ON te.user_id = u.id
     WHERE ($1::text IS NULL OR u.full_name ILIKE $1 OR u.email ILIKE $1 OR u.phone ILIKE $1 OR te.specialization ILIKE $1 OR i.name ILIKE $1)
       AND ($2::uuid IS NULL OR u.institution_id = $2)
       AND ($3::text IS NULL OR i.type = $3)
       AND ($4::text IS NULL OR u.status = $4)
  )
  SELECT t.*,
         array(SELECT r.role FROM user_roles r WHERE r.user_id = t.id ORDER BY r.role) AS roles,
         coalesce((SELECT array_agg(DISTINCT sb.name) FROM teacher_assignments ta JOIN subjects sb ON sb.id = ta.subject_id WHERE ta.teacher_user_id = t.id), '{}') AS subjects,
         (SELECT count(DISTINCT ta.section_id) FROM teacher_assignments ta WHERE ta.teacher_user_id = t.id)::int AS sections_count,
         (SELECT count(*) FROM timetable_periods p JOIN timetables tt ON tt.id = p.timetable_id AND tt.is_active
           WHERE p.teacher_user_id = t.id AND p.specific_date IS NULL)::int AS weekly_periods,
         (SELECT count(*) FROM assignments a WHERE a.teacher_user_id = t.id AND NOT a.is_deleted AND a.published_at > now() - interval '30 days')::int AS homework_30d,
         (SELECT count(*) FROM teacher_absences ab WHERE ab.teacher_user_id = t.id AND ab.status = 'active' AND ab.starts_on > current_date - 90)::int AS absences_90d,
         (SELECT count(*) FROM substitutions s WHERE s.substitute_teacher_id = t.id AND s.status = 'assigned' AND s.date > current_date - 90)::int AS covers_90d,
         count(*) OVER () AS total
    FROM t`;

const ORDER = {
  name: 'full_name',
  last_active: 'last_active_at DESC NULLS LAST, full_name',
  load: 'weekly_periods DESC, full_name',
  created: 'created_at DESC',
};

async function listTeachers(db, f) {
  const rows = (await db.query(`${TEACHERS_SQL} ORDER BY ${ORDER[f.sort]} LIMIT $5 OFFSET $6`,
    [f.q ? `%${f.q}%` : null, f.institution_id || null, f.institution_type || null, f.status || null, f.limit, f.offset])).rows;
  const total = rows[0]?.total ?? 0;
  for (const r of rows) delete r.total;
  return { total, rows };
}

platformInsightsRouter.get('/teachers', async (req, res) => {
  const f = parse(listSchema, req.query);
  const out = await system(async (db) => {
    const r = await listTeachers(db, f);
    const summary = (await db.query(`
      SELECT count(DISTINCT u.id)::int AS total,
             count(DISTINCT u.id) FILTER (WHERE u.status = 'active')::int AS active,
             count(DISTINCT u.id) FILTER (WHERE u.status = 'pending')::int AS pending,
             count(DISTINCT u.id) FILTER (WHERE u.last_active_at > now() - interval '7 days')::int AS active_7d,
             count(DISTINCT u.id) FILTER (WHERE r.role = 'professor')::int AS professors
        FROM users u JOIN user_roles r ON r.user_id = u.id AND r.role IN ('teacher','professor')`)).rows[0];
    return { ...r, summary };
  });
  res.json(out);
});

/** Spreadsheet export (opens in Excel; UTF-8 with BOM so Arabic shows correctly). */
platformInsightsRouter.get('/teachers.csv', async (req, res) => {
  const f = parse(listSchema.extend({ limit: z.coerce.number().int().min(1).max(20000).default(20000) }), req.query);
  const { rows } = await system(async (db) => {
    const r = await listTeachers(db, f);
    await audit(db, req.ctx, 'platform.teachers_exported', 'teacher', null, { count: r.rows.length, filters: { ...f, limit: undefined } });
    return r;
  });
  const cols = [['full_name', 'الاسم'], ['institution_name', 'المؤسسة'], ['institution_type', 'النوع'], ['institution_city', 'المدينة'], ['roles', 'الدور'],
    ['email', 'البريد'], ['phone', 'الهاتف'], ['specialization', 'الاختصاص'], ['subjects', 'المواد'], ['sections_count', 'عدد الشعب'],
    ['weekly_periods', 'الحصص الأسبوعية'], ['homework_30d', 'وظائف آخر 30 يوم'], ['absences_90d', 'غيابات آخر 90 يوم'], ['covers_90d', 'حصص بديلة غطّاها'],
    ['status', 'الحالة'], ['last_active_at', 'آخر نشاط'], ['created_at', 'تاريخ التسجيل']];
  const cell = (v) => {
    let s = Array.isArray(v) ? v.join('، ') : v instanceof Date ? v.toISOString() : v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // no spreadsheet formulas from user data
    return `"${s.replaceAll('"', '""')}"`;
  };
  const csv = `﻿${cols.map((c) => cell(c[1])).join(',')}\r\n${rows.map((r) => cols.map(([k]) => cell(r[k])).join(',')).join('\r\n')}\r\n`;
  res.setHeader('content-type', 'text/csv; charset=utf-8');
  res.setHeader('content-disposition', `attachment; filename="teachers-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.send(csv);
});

/** Everything about one teacher, across their institution. */
platformInsightsRouter.get('/teachers/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const detail = await system(async (db) => {
    const base = (await db.query(`${TEACHERS_SQL} WHERE t.id = $5`, [null, null, null, null, id])).rows[0];
    if (!base) throw notFound();
    delete base.total;
    const teaching = (await db.query(`
      SELECT ta.id, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name, ta.periods_per_week, ta.planned_assignments, ta.planned_exams,
             (SELECT count(*) FROM assignments a WHERE a.teacher_user_id = $1 AND a.section_id = ta.section_id AND a.subject_id = ta.subject_id AND NOT a.is_deleted)::int AS homework_given,
             (SELECT count(*) FROM exams e WHERE e.teacher_user_id = $1 AND e.section_id = ta.section_id AND e.subject_id = ta.subject_id)::int AS exams_given
        FROM teacher_assignments ta JOIN subjects sb ON sb.id = ta.subject_id JOIN sections s ON s.id = ta.section_id JOIN classes c ON c.id = s.class_id
       WHERE ta.teacher_user_id = $1 ORDER BY c.level, c.name, s.name, sb.name`, [id])).rows;
    const timetable = (await db.query(`
      SELECT p.day_of_week, p.period_no, p.starts_at, p.ends_at, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name, r.name AS room_name
        FROM timetable_periods p JOIN timetables tt ON tt.id = p.timetable_id AND tt.is_active
        JOIN subjects sb ON sb.id = p.subject_id JOIN sections s ON s.id = tt.section_id JOIN classes c ON c.id = s.class_id
        LEFT JOIN rooms r ON r.id = p.room_id
       WHERE p.teacher_user_id = $1 AND p.specific_date IS NULL ORDER BY p.day_of_week, p.period_no`, [id])).rows;
    const unavailable = (await db.query('SELECT day_of_week, period_no, note FROM teacher_unavailability WHERE teacher_user_id = $1 ORDER BY 1, 2', [id])).rows;
    const absences = (await db.query(`
      SELECT a.id, a.starts_on, a.ends_on, a.period_nos, a.reason, a.source, a.status,
             (SELECT count(*) FROM substitutions s WHERE s.absence_id = a.id AND s.status <> 'cancelled')::int AS lessons,
             (SELECT count(*) FROM substitutions s WHERE s.absence_id = a.id AND s.status = 'assigned')::int AS covered
        FROM teacher_absences a WHERE a.teacher_user_id = $1 ORDER BY a.starts_on DESC LIMIT 30`, [id])).rows;
    const covers = (await db.query(`
      SELECT s.date, s.period_no, sb.name AS subject_name, (c.name || ' – ' || sec.name) AS section_name, ot.full_name AS original_teacher_name
        FROM substitutions s JOIN subjects sb ON sb.id = s.subject_id JOIN sections sec ON sec.id = s.section_id JOIN classes c ON c.id = sec.class_id
        JOIN users ot ON ot.id = s.original_teacher_id
       WHERE s.substitute_teacher_id = $1 AND s.status = 'assigned' ORDER BY s.date DESC LIMIT 30`, [id])).rows;
    const leaves = (await db.query(
      'SELECT id, kind, starts_on, ends_on, days, status, reason, decided_at FROM leave_requests WHERE user_id = $1 ORDER BY starts_on DESC LIMIT 20', [id])).rows;
    const work = (await db.query(`
      SELECT (SELECT count(*) FROM assignments WHERE teacher_user_id = $1 AND NOT is_deleted)::int AS homework_total,
             (SELECT max(published_at) FROM assignments WHERE teacher_user_id = $1 AND NOT is_deleted) AS last_homework_at,
             (SELECT count(*) FROM exams WHERE teacher_user_id = $1)::int AS exams_total,
             (SELECT count(*) FROM grades WHERE entered_by = $1)::int AS grades_entered,
             (SELECT count(*) FROM attendance WHERE recorded_by = $1)::int AS attendance_records,
             (SELECT count(*) FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id
               WHERE a.teacher_user_id = $1 AND s.status IN ('submitted','late'))::int AS ungraded_submissions,
             (SELECT count(*) FROM absence_requests r WHERE r.decided_by = $1)::int AS absence_requests_decided`, [id])).rows[0];
    const activity = (await db.query(
      "SELECT action, entity_type, created_at FROM audit_logs WHERE actor_user_id = $1 AND action NOT LIKE 'auth.%' ORDER BY id DESC LIMIT 40", [id])).rows;
    await audit(db, { ...req.ctx, institutionId: base.institution_id }, 'platform.teacher_viewed', 'user', id, {});
    return { ...base, teaching, timetable, unavailable, absences, covers, leaves, work, activity };
  });
  res.json(detail);
});
