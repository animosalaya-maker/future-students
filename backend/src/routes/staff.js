import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { onTeacherLeaveApproved } from '../lib/hooks.js';
import { notify, usersWithRoles } from '../lib/notify.js';
import { ADMIN_ROLES, TEACHING_ROLES } from '../lib/rbac.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';
import { instSettings, money, todayOf } from './fees.js';

export const staffRouter = Router();

const NON_STAFF = ['student', 'parent'];
const KINDS = ['annual', 'sick', 'emergency', 'unpaid'];
const KIND_AR = { annual: 'سنوية', sick: 'مرضية', emergency: 'اضطرارية', unpaid: 'بدون راتب' };
/** Salaries are visible to (and editable by) the head of the institution only. */
const seesSalary = (ctx) => ctx.roles.some((r) => r === 'school_principal' || r === 'university_president');
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000) + 1;

// ------------------------------------------------------------ settings
staffRouter.get('/settings', async (req, res) => {
  res.json(await req.tx(async (db) => ({ annual_leave_days: (await instSettings(db)).annual_leave_days })));
});
staffRouter.patch('/settings', requirePerm('institution.settings'), async (req, res) => {
  const b = parse(z.object({ annual_leave_days: z.number().int().min(0).max(365) }), req.body);
  res.json(await req.tx(async (db) => {
    const s = (await db.query('UPDATE institution_settings SET annual_leave_days = $1, updated_at = now() RETURNING annual_leave_days', [b.annual_leave_days])).rows[0];
    await audit(db, req.ctx, 'staff.settings_updated', 'institution', req.ctx.institutionId, b);
    return s;
  }));
});

// ------------------------------------------------------------ leave balance
async function leaveBalance(db, userId, year) {
  const s = await instSettings(db);
  const p = (await db.query('SELECT annual_leave_days FROM staff_profiles WHERE user_id = $1', [userId])).rows[0];
  const allowance = p?.annual_leave_days ?? s.annual_leave_days;
  const r = (await db.query(
    `SELECT coalesce(sum(days) FILTER (WHERE status = 'approved'), 0)::int AS used,
            coalesce(sum(days) FILTER (WHERE status = 'pending'), 0)::int AS pending
       FROM leave_requests WHERE user_id = $1 AND kind = 'annual' AND extract(year FROM starts_on) = $2`, [userId, year])).rows[0];
  const byKind = (await db.query(
    `SELECT kind, coalesce(sum(days), 0)::int AS days FROM leave_requests WHERE user_id = $1 AND status = 'approved' AND extract(year FROM starts_on) = $2 GROUP BY kind`,
    [userId, year])).rows;
  return { year, allowance, used: r.used, pending: r.pending, remaining: allowance - r.used, available: allowance - r.used - r.pending, approved_by_kind: byKind };
}

staffRouter.get('/leave-balance', async (req, res) => {
  const f = parse(z.object({ user_id: uuid.optional(), year: z.coerce.number().int().min(2000).max(2100).optional() }), req.query);
  const userId = f.user_id || req.ctx.userId;
  if (userId !== req.ctx.userId && !req.ctx.perms.has('staff.manage')) throw forbidden('missing_permission');
  res.json(await req.tx(async (db) => {
    if (!(await db.query('SELECT 1 FROM users WHERE id = $1', [userId])).rows.length) throw notFound();
    return leaveBalance(db, userId, f.year || Number((await todayOf(db)).slice(0, 4)));
  }));
});

// ------------------------------------------------------------ leave requests
const LEAVE_SQL = `
  SELECT l.*, u.full_name AS user_name, array(SELECT role FROM user_roles WHERE user_id = l.user_id) AS user_roles,
         d.full_name AS decided_by_name, sp.job_title, sp.department
    FROM leave_requests l JOIN users u ON u.id = l.user_id LEFT JOIN users d ON d.id = l.decided_by
    LEFT JOIN staff_profiles sp ON sp.user_id = l.user_id`;

staffRouter.post('/leaves', requirePerm('leave.request'), async (req, res) => {
  const b = parse(z.object({
    kind: z.enum(KINDS), starts_on: dateStr, ends_on: dateStr, reason: z.string().max(2000).optional(), file_ids: z.array(uuid).max(5).optional(),
  }).refine((x) => x.ends_on >= x.starts_on, { message: 'ends_on must be on or after starts_on', path: ['ends_on'] }), req.body);
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    if ((b.kind === 'annual' || b.kind === 'unpaid') && b.starts_on < today) throw badRequest('date_in_past', 'Planned leave cannot start in the past');
    if (b.starts_on.slice(0, 4) !== b.ends_on.slice(0, 4)) throw badRequest('leave_spans_years', 'Split leave that crosses the new year into two requests');
    const days = daysBetween(b.starts_on, b.ends_on);
    if (days > 366) throw badRequest('leave_too_long');
    const overlap = (await db.query(
      "SELECT id FROM leave_requests WHERE user_id = $1 AND status IN ('pending','approved') AND starts_on <= $3 AND ends_on >= $2", [req.ctx.userId, b.starts_on, b.ends_on])).rows[0];
    if (overlap) throw conflict('overlapping_leave', 'You already have a leave request for these dates', { existing_id: overlap.id });
    if (b.kind === 'annual') {
      const bal = await leaveBalance(db, req.ctx.userId, Number(b.starts_on.slice(0, 4)));
      if (days > bal.available) throw badRequest('insufficient_leave_balance', `Only ${bal.available} annual leave day(s) left`, { available: bal.available, requested: days });
    }
    const l = (await db.query(
      'INSERT INTO leave_requests (institution_id, user_id, kind, starts_on, ends_on, days, reason) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
      [req.ctx.institutionId, req.ctx.userId, b.kind, b.starts_on, b.ends_on, days, b.reason || null])).rows[0];
    if (b.file_ids?.length) {
      const own = (await db.query('SELECT id FROM files WHERE id = ANY($1::uuid[]) AND uploaded_by = $2', [b.file_ids, req.ctx.userId])).rows;
      if (own.length !== new Set(b.file_ids).size) throw badRequest('invalid_files');
      if (b.kind === 'sick') await db.query('UPDATE files SET is_sensitive = true WHERE id = ANY($1::uuid[])', [b.file_ids]);
      for (const f of own) await db.query('INSERT INTO leave_attachments (leave_request_id, file_id, institution_id) VALUES ($1,$2,$3)', [l.id, f.id, req.ctx.institutionId]);
    }
    await notify(db, req.ctx.institutionId, (await usersWithRoles(db, ADMIN_ROLES)).filter((u) => u !== req.ctx.userId), {
      type: 'leave_request_submitted', title: 'طلب إجازة جديد',
      body: `${req.ctx.name} – إجازة ${KIND_AR[b.kind]} – ${b.starts_on} → ${b.ends_on} (${days} يوم)`,
      data: { leave_id: l.id, user_id: req.ctx.userId },
    });
    await audit(db, req.ctx, 'staff.leave_requested', 'leave_request', l.id, { kind: b.kind, starts_on: b.starts_on, ends_on: b.ends_on, days });
    return l;
  });
  res.status(201).json(out);
});

staffRouter.get('/leaves', async (req, res) => {
  const f = parse(z.object({ status: z.string().max(100).optional(), user_id: uuid.optional(), from: dateStr.optional(), to: dateStr.optional(),
    limit: z.coerce.number().int().min(1).max(500).default(200), offset: z.coerce.number().int().min(0).default(0) }), req.query);
  const all = req.ctx.perms.has('staff.manage');
  res.json(await req.tx(async (db) => (await db.query(
    `${LEAVE_SQL} WHERE ($1 OR l.user_id = $2) AND ($3::text[] IS NULL OR l.status = ANY($3)) AND ($4::uuid IS NULL OR l.user_id = $4)
        AND ($5::date IS NULL OR l.ends_on >= $5) AND ($6::date IS NULL OR l.starts_on <= $6)
      ORDER BY (l.status = 'pending') DESC, l.starts_on DESC LIMIT $7 OFFSET $8`,
    [all, req.ctx.userId, f.status ? f.status.split(',') : null, f.user_id || null, f.from || null, f.to || null, f.limit, f.offset])).rows));
});

async function leaveDetail(db, ctx, id) {
  const l = (await db.query(`${LEAVE_SQL} WHERE l.id = $1`, [id])).rows[0];
  if (!l || (l.user_id !== ctx.userId && !ctx.perms.has('staff.manage'))) throw notFound();
  l.attachments = (await db.query(
    'SELECT f.id, f.original_name, f.mime_type, f.size_bytes FROM leave_attachments a JOIN files f ON f.id = a.file_id WHERE a.leave_request_id = $1', [id])).rows;
  return l;
}

staffRouter.get('/leaves/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx((db) => leaveDetail(db, req.ctx, id)));
});

async function decide(req, approve) {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ note: approve ? z.string().max(2000).optional() : z.string().min(2).max(2000) }), req.body);
  return req.tx(async (db) => {
    const l = (await db.query('SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!l) throw notFound();
    if (l.user_id === req.ctx.userId) throw forbidden('cannot_decide_own_leave');
    if (l.status !== 'pending') throw conflict('already_decided', `This request is ${l.status}`);
    if (approve && l.kind === 'annual') {
      const bal = await leaveBalance(db, l.user_id, Number(l.starts_on.slice(0, 4)));
      if (l.days > bal.remaining) throw conflict('insufficient_leave_balance', `Only ${bal.remaining} annual leave day(s) left`, { remaining: bal.remaining });
    }
    const status = approve ? 'approved' : 'rejected';
    const u = (await db.query(
      'UPDATE leave_requests SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4 WHERE id = $1 RETURNING *',
      [id, status, req.ctx.userId, b.note || null])).rows[0];
    let teacherHook = false;
    if (approve) {
      const roles = (await db.query('SELECT role FROM user_roles WHERE user_id = $1', [l.user_id])).rows.map((r) => r.role);
      if (roles.some((r) => TEACHING_ROLES.includes(r))) {
        // integration point: the scheduling module records the teacher absence and plans substitutions
        await onTeacherLeaveApproved(db, req.ctx, { teacherUserId: l.user_id, startsOn: l.starts_on, endsOn: l.ends_on, reason: l.reason, leaveId: l.id });
        teacherHook = true;
      }
    }
    await notify(db, req.ctx.institutionId, [l.user_id], {
      type: 'leave_request_decided', title: approve ? 'تمت الموافقة على طلب الإجازة' : 'تم رفض طلب الإجازة',
      body: `إجازة ${KIND_AR[l.kind]} ${l.starts_on} → ${l.ends_on}${b.note ? ` – ${b.note}` : ''}`,
      data: { leave_id: id, status },
    });
    await audit(db, req.ctx, `staff.leave_${status}`, 'leave_request', id, { user_id: l.user_id, kind: l.kind, days: l.days, note: b.note, teacher_hook: teacherHook });
    return u;
  });
}
staffRouter.post('/leaves/:id/approve', requirePerm('staff.manage'), async (req, res) => res.json(await decide(req, true)));
staffRouter.post('/leaves/:id/reject', requirePerm('staff.manage'), async (req, res) => res.json(await decide(req, false)));

staffRouter.post('/leaves/:id/cancel', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const l = (await db.query('SELECT * FROM leave_requests WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!l || l.user_id !== req.ctx.userId) throw notFound();
    if (l.status !== 'pending') throw conflict('cannot_cancel', 'Only pending requests can be cancelled; ask the administration');
    const u = (await db.query("UPDATE leave_requests SET status = 'cancelled' WHERE id = $1 RETURNING *", [id])).rows[0];
    await audit(db, req.ctx, 'staff.leave_cancelled', 'leave_request', id, {});
    return u;
  });
  res.json(out);
});

// ------------------------------------------------------------ staff directory & profiles
function stripSalary(ctx, row) {
  if (!seesSalary(ctx)) delete row.salary;
  return row;
}
const PROFILE_SQL = `
  SELECT u.id, u.full_name, u.email, u.phone, u.status, array(SELECT role FROM user_roles WHERE user_id = u.id ORDER BY role) AS roles,
         coalesce(sp.employee_no, t.employee_no) AS employee_no, sp.job_title, sp.department, sp.hire_date, sp.contract_type, sp.salary,
         sp.annual_leave_days, sp.notes, t.specialization,
         EXISTS (SELECT 1 FROM leave_requests l WHERE l.user_id = u.id AND l.status = 'approved' AND $1::date BETWEEN l.starts_on AND l.ends_on) AS on_leave_today
    FROM users u LEFT JOIN staff_profiles sp ON sp.user_id = u.id LEFT JOIN teachers t ON t.user_id = u.id`;
const IS_STAFF = `EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role <> ALL($2::text[]))`;

staffRouter.get('/', requirePerm('staff.manage'), async (req, res) => {
  const f = parse(z.object({ q: z.string().max(100).optional(), role: z.string().max(40).optional(), department: z.string().max(100).optional() }), req.query);
  const rows = await req.tx(async (db) => (await db.query(
    `${PROFILE_SQL} WHERE ${IS_STAFF} AND ($3::text IS NULL OR u.full_name ILIKE $3 OR sp.employee_no ILIKE $3 OR sp.job_title ILIKE $3)
        AND ($4::text IS NULL OR EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = $4)) AND ($5::text IS NULL OR sp.department = $5)
      ORDER BY u.full_name`,
    [await todayOf(db), NON_STAFF, f.q ? `%${f.q}%` : null, f.role || null, f.department || null])).rows);
  res.json(rows.map((r) => stripSalary(req.ctx, r)));
});

staffRouter.get('/:userId', async (req, res) => {
  const id = parse(uuid, req.params.userId);
  if (id !== req.ctx.userId && !req.ctx.perms.has('staff.manage')) throw forbidden('missing_permission');
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    const p = (await db.query(`${PROFILE_SQL} WHERE u.id = $3 AND ${IS_STAFF}`, [today, NON_STAFF, id])).rows[0];
    if (!p) throw notFound();
    p.leave_balance = await leaveBalance(db, id, Number(today.slice(0, 4)));
    return stripSalary(req.ctx, p);
  });
  res.json(out);
});

staffRouter.put('/:userId', requirePerm('staff.manage'), async (req, res) => {
  const id = parse(uuid, req.params.userId);
  const b = parse(z.object({
    employee_no: z.string().max(50).nullable().optional(),
    job_title: z.string().max(100).nullable().optional(),   // e.g. "محاسب" — accountants get the staff role (fees.manage)
    department: z.string().max(100).nullable().optional(),
    hire_date: dateStr.nullable().optional(),
    contract_type: z.enum(['full_time', 'part_time', 'contract', 'temporary', 'volunteer']).nullable().optional(),
    salary: money.nullable().optional(),
    annual_leave_days: z.number().int().min(0).max(365).nullable().optional(),
    notes: z.string().max(3000).nullable().optional(),
  }), req.body);
  if (b.salary !== undefined && !seesSalary(req.ctx)) throw forbidden('salary_principal_only', 'Only the principal can see or change salaries');
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    if (!(await db.query(`SELECT 1 FROM users u WHERE u.id = $1 AND ${IS_STAFF}`, [id, NON_STAFF])).rows.length) throw badRequest('not_staff');
    const cur = (await db.query('SELECT * FROM staff_profiles WHERE user_id = $1 FOR UPDATE', [id])).rows[0] || {};
    const n = { ...cur, ...b };
    await db.query(
      `INSERT INTO staff_profiles (user_id, institution_id, employee_no, job_title, department, hire_date, contract_type, salary, annual_leave_days, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (user_id) DO UPDATE SET employee_no = $3, job_title = $4, department = $5, hire_date = $6, contract_type = $7, salary = $8,
              annual_leave_days = $9, notes = $10, updated_at = now()`,
      [id, req.ctx.institutionId, n.employee_no ?? null, n.job_title ?? null, n.department ?? null, n.hire_date ?? null, n.contract_type ?? null,
        n.salary ?? null, n.annual_leave_days ?? null, n.notes ?? null]);
    const { salary, ...logged } = b;
    await audit(db, req.ctx, 'staff.profile_updated', 'user', id, { ...logged, salary_changed: salary !== undefined });
    const p = (await db.query(`${PROFILE_SQL} WHERE u.id = $3 AND ${IS_STAFF}`, [today, NON_STAFF, id])).rows[0];
    return stripSalary(req.ctx, p);
  });
  res.json(out);
});
