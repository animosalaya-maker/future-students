import { Router } from 'express';
import { system, withTx } from '../db.js';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf } from '../lib/notify.js';
import { isVerifiedParentOf } from '../lib/scope.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const feesRouter = Router();

// ------------------------------------------------------------ shared helpers (also used by the other service modules)

/** Money amount: non-negative, at most 2 decimals. All arithmetic is done in integer cents. */
export const money = z.number().min(0).max(9_999_999_999.99)
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'at most 2 decimals');
export const cents = (v) => Math.round(Number(v) * 100);
export const fromCents = (c) => Math.round(c) / 100;

/** The institution's settings row (RLS returns only the current tenant's row). */
export async function instSettings(db) {
  return (await db.query('SELECT * FROM institution_settings')).rows[0];
}
/** Today's date in the institution's time zone. */
export async function todayOf(db) {
  return (await db.query('SELECT (now() AT TIME ZONE timezone)::date::text AS d FROM institution_settings')).rows[0].d;
}
/** Next running number of a kind inside the institution, e.g. INV-000001. Concurrency-safe (row lock). */
export async function nextNumber(db, institutionId, kind, prefix) {
  const { rows } = await db.query(
    `INSERT INTO service_counters (institution_id, kind, last_value) VALUES ($1,$2,1)
     ON CONFLICT (institution_id, kind) DO UPDATE SET last_value = service_counters.last_value + 1 RETURNING last_value`,
    [institutionId, kind]);
  return `${prefix}-${String(rows[0].last_value).padStart(6, '0')}`;
}
/** Throw 400 unless every id is a row of `table` visible in this tenant (FK checks ignore RLS, so we check explicitly). */
export async function assertInTenant(db, table, ids, code) {
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(Boolean))];
  if (!list.length) return;
  const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE id = ANY($1::uuid[])`, [list]);
  if (rows[0].n !== list.length) throw badRequest(code);
}
const addMonths = (d, n) => {
  const [y, m, day] = d.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
};
/** Split total cents into n parts; rounding remainder goes to the last part. */
const splitCents = (total, n) => {
  const base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - base * (n - 1) : base));
};

/** Effective status of an invoice (an unpaid one past its due date is overdue even before the nightly job runs). */
const EFF_STATUS = (a, today) => `(CASE WHEN ${a}.status IN ('unpaid','partially_paid') AND ${a}.due_on < ${today} THEN 'overdue' ELSE ${a}.status END)`;
function statusOf(inv, today) {
  if (inv.cancelled_at) return 'cancelled';
  if (cents(inv.paid_amount) >= cents(inv.total)) return 'paid';
  if (inv.due_on < today) return 'overdue';
  return cents(inv.paid_amount) > 0 ? 'partially_paid' : 'unpaid';
}

/** Who gets billing notifications for students: verified parents, plus adult (non-minor) students themselves. */
export async function billingContacts(db, studentIds) {
  const adults = (await db.query('SELECT user_id FROM students WHERE user_id = ANY($1::uuid[]) AND NOT is_minor', [studentIds])).rows.map((r) => r.user_id);
  return [...new Set([...(await parentsOf(db, studentIds)), ...adults])];
}

const canManageFinance = (ctx) => ctx.perms.has('fees.view') || ctx.perms.has('fees.manage');

/** Finance staff, the student, or a verified parent of the student. */
async function assertCanSeeFinance(db, ctx, studentId) {
  if (canManageFinance(ctx)) {
    const s = await db.query('SELECT 1 FROM students WHERE user_id = $1', [studentId]);
    if (!s.rows.length) throw notFound('student_not_found');
    return;
  }
  if (ctx.userId === studentId) return;
  if (ctx.roles.includes('parent') && (await isVerifiedParentOf(db, ctx.userId, studentId))) return;
  throw forbidden('cannot_view_student');
}

// ------------------------------------------------------------ settings
feesRouter.get('/settings', async (req, res) => {
  res.json(await req.tx(async (db) => {
    const s = await instSettings(db);
    return { currency: s.currency, fee_reminder_days: s.fee_reminder_days };
  }));
});
feesRouter.patch('/settings', requirePerm('institution.settings'), async (req, res) => {
  const b = parse(z.object({
    currency: z.string().regex(/^[A-Z]{3}$/, 'ISO 4217 code, e.g. USD, SYP, TRY').optional(),
    fee_reminder_days: z.number().int().min(0).max(60).optional(),
  }), req.body);
  res.json(await req.tx(async (db) => {
    const s = (await db.query(
      `UPDATE institution_settings SET currency = coalesce($1, currency), fee_reminder_days = coalesce($2, fee_reminder_days), updated_at = now()
       RETURNING currency, fee_reminder_days`, [b.currency ?? null, b.fee_reminder_days ?? null])).rows[0];
    await audit(db, req.ctx, 'fees.settings_updated', 'institution', req.ctx.institutionId, b);
    return s;
  }));
});

// ------------------------------------------------------------ fee types
const CATEGORIES = ['tuition', 'transport', 'books', 'uniform', 'exam', 'other'];
feesRouter.get('/types', requirePerm('fees.view', 'fees.manage'), async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query('SELECT * FROM fee_types ORDER BY is_active DESC, category, name')).rows));
});
feesRouter.post('/types', requirePerm('fees.manage'), async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2).max(100), category: z.enum(CATEGORIES), default_amount: money.default(0) }), req.body);
  const out = await req.tx(async (db) => {
    const t = (await db.query('INSERT INTO fee_types (institution_id, name, category, default_amount) VALUES ($1,$2,$3,$4) RETURNING *',
      [req.ctx.institutionId, b.name.trim(), b.category, b.default_amount])).rows[0];
    await audit(db, req.ctx, 'fees.type_created', 'fee_type', t.id, b);
    return t;
  });
  res.status(201).json(out);
});
feesRouter.patch('/types/:id', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ name: z.string().min(2).max(100).optional(), category: z.enum(CATEGORIES).optional(), default_amount: money.optional(), is_active: z.boolean().optional() }), req.body);
  const out = await req.tx(async (db) => {
    const t = (await db.query(
      `UPDATE fee_types SET name = coalesce($2, name), category = coalesce($3, category), default_amount = coalesce($4, default_amount),
              is_active = coalesce($5, is_active) WHERE id = $1 RETURNING *`,
      [id, b.name ?? null, b.category ?? null, b.default_amount ?? null, b.is_active ?? null])).rows[0];
    if (!t) throw notFound();
    await audit(db, req.ctx, 'fees.type_updated', 'fee_type', id, b);
    return t;
  });
  res.json(out);
});

// ------------------------------------------------------------ fee plans
const planSchema = z.object({
  name: z.string().min(2).max(150),
  academic_year_id: uuid.optional(),
  class_id: uuid.optional(),
  stage_id: uuid.optional(),
  notes: z.string().max(2000).optional(),
  items: z.array(z.object({ fee_type_id: uuid, amount: money.optional() })).min(1).max(20),
  // either explicit installments (amounts optional -> equal split) ...
  installments: z.array(z.object({ due_on: dateStr, amount: money.optional(), label: z.string().max(100).optional() })).min(1).max(24).optional(),
  // ... or a schedule: N equal monthly installments
  schedule: z.object({ count: z.number().int().min(1).max(24), first_due_on: dateStr, every_months: z.number().int().min(1).max(12).default(1) }).optional(),
}).refine((b) => Boolean(b.installments) !== Boolean(b.schedule), { message: 'give either installments or schedule', path: ['installments'] });

async function planDetail(db, id) {
  const p = (await db.query(
    `SELECT p.*, c.name AS class_name, st.name AS stage_name, y.name AS academic_year_name,
            (SELECT count(*)::int FROM student_fee_plans s WHERE s.plan_id = p.id AND s.status = 'active') AS students_count
       FROM fee_plans p LEFT JOIN classes c ON c.id = p.class_id LEFT JOIN stages st ON st.id = p.stage_id
       LEFT JOIN academic_years y ON y.id = p.academic_year_id WHERE p.id = $1`, [id])).rows[0];
  if (!p) throw notFound();
  p.items = (await db.query(
    'SELECT i.fee_type_id, t.name AS fee_type_name, t.category, i.amount FROM fee_plan_items i JOIN fee_types t ON t.id = i.fee_type_id WHERE i.plan_id = $1 ORDER BY t.category, t.name', [id])).rows;
  p.installments = (await db.query('SELECT seq, label, due_on, amount FROM fee_plan_installments WHERE plan_id = $1 ORDER BY seq', [id])).rows;
  return p;
}

feesRouter.get('/plans', requirePerm('fees.view', 'fees.manage'), async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT p.*, c.name AS class_name, st.name AS stage_name, y.name AS academic_year_name,
            (SELECT count(*)::int FROM fee_plan_installments i WHERE i.plan_id = p.id) AS installments_count,
            (SELECT count(*)::int FROM student_fee_plans s WHERE s.plan_id = p.id AND s.status = 'active') AS students_count
       FROM fee_plans p LEFT JOIN classes c ON c.id = p.class_id LEFT JOIN stages st ON st.id = p.stage_id
       LEFT JOIN academic_years y ON y.id = p.academic_year_id
      ORDER BY p.is_active DESC, p.created_at DESC`)).rows));
});

feesRouter.get('/plans/:id', requirePerm('fees.view', 'fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx((db) => planDetail(db, id)));
});

feesRouter.post('/plans', requirePerm('fees.manage'), async (req, res) => {
  const b = parse(planSchema, req.body);
  const out = await req.tx(async (db) => {
    await assertInTenant(db, 'academic_years', b.academic_year_id, 'invalid_academic_year');
    await assertInTenant(db, 'classes', b.class_id, 'invalid_class');
    await assertInTenant(db, 'stages', b.stage_id, 'invalid_stage');
    const typeIds = b.items.map((i) => i.fee_type_id);
    if (new Set(typeIds).size !== typeIds.length) throw badRequest('duplicate_fee_type');
    const types = new Map((await db.query('SELECT id, default_amount FROM fee_types WHERE id = ANY($1::uuid[]) AND is_active', [typeIds])).rows.map((t) => [t.id, t]));
    if (types.size !== typeIds.length) throw badRequest('invalid_fee_type');
    const items = b.items.map((i) => ({ ...i, c: cents(i.amount ?? types.get(i.fee_type_id).default_amount) }));
    const total = items.reduce((s, i) => s + i.c, 0);

    let inst;
    if (b.schedule) {
      const parts = splitCents(total, b.schedule.count);
      inst = parts.map((c, k) => ({ due_on: addMonths(b.schedule.first_due_on, k * b.schedule.every_months), c, label: null }));
    } else {
      const given = b.installments.filter((i) => i.amount !== undefined).length;
      if (given && given !== b.installments.length) throw badRequest('installment_amounts_incomplete', 'Give an amount for every installment, or for none (equal split)');
      const parts = given ? b.installments.map((i) => cents(i.amount)) : splitCents(total, b.installments.length);
      inst = b.installments.map((i, k) => ({ due_on: i.due_on, c: parts[k], label: i.label || null }));
      const sum = inst.reduce((s, i) => s + i.c, 0);
      if (sum !== total) throw badRequest('installments_total_mismatch', 'Installments must add up to the plan total', { plan_total: fromCents(total), installments_total: fromCents(sum) });
      for (let k = 1; k < inst.length; k++) if (inst[k].due_on < inst[k - 1].due_on) throw badRequest('installments_not_in_order');
    }
    const s = await instSettings(db);
    const p = (await db.query(
      `INSERT INTO fee_plans (institution_id, name, academic_year_id, class_id, stage_id, currency, total_amount, notes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [req.ctx.institutionId, b.name.trim(), b.academic_year_id || null, b.class_id || null, b.stage_id || null, s.currency, fromCents(total), b.notes || null, req.ctx.userId])).rows[0];
    for (const i of items) await db.query('INSERT INTO fee_plan_items (institution_id, plan_id, fee_type_id, amount) VALUES ($1,$2,$3,$4)', [req.ctx.institutionId, p.id, i.fee_type_id, fromCents(i.c)]);
    for (const [k, i] of inst.entries()) {
      await db.query('INSERT INTO fee_plan_installments (institution_id, plan_id, seq, label, due_on, amount) VALUES ($1,$2,$3,$4,$5,$6)',
        [req.ctx.institutionId, p.id, k + 1, i.label, i.due_on, fromCents(i.c)]);
    }
    await audit(db, req.ctx, 'fees.plan_created', 'fee_plan', p.id, { name: b.name, total: fromCents(total), installments: inst.length });
    return planDetail(db, p.id);
  });
  res.status(201).json(out);
});

feesRouter.patch('/plans/:id', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ name: z.string().min(2).max(150).optional(), notes: z.string().max(2000).nullable().optional(), is_active: z.boolean().optional() }), req.body);
  const out = await req.tx(async (db) => {
    const r = await db.query(
      `UPDATE fee_plans SET name = coalesce($2, name), notes = CASE WHEN $3 THEN $4 ELSE notes END, is_active = coalesce($5, is_active)
        WHERE id = $1 RETURNING id`, [id, b.name ?? null, b.notes !== undefined, b.notes ?? null, b.is_active ?? null]);
    if (!r.rows.length) throw notFound();
    await audit(db, req.ctx, 'fees.plan_updated', 'fee_plan', id, b);
    return planDetail(db, id);
  });
  res.json(out);
});

const discountSchema = z.object({
  type: z.enum(['percent', 'fixed']),
  value: money,
  category: z.enum(['scholarship', 'sibling', 'staff_child', 'merit', 'other']).optional(),
  reason: z.string().max(500).optional(),
});

/** Assign a plan to students (explicit list, a whole section or a whole class) and issue one invoice per installment. */
feesRouter.post('/plans/:id/assign', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    student_ids: z.array(uuid).max(2000).optional(),
    section_id: uuid.optional(),
    class_id: uuid.optional(),
    discount: discountSchema.optional(),
  }).refine((x) => x.student_ids?.length || x.section_id || x.class_id, { message: 'student_ids, section_id or class_id required' }), req.body);
  const out = await req.tx(async (db) => {
    const plan = await planDetail(db, id);
    if (!plan.is_active) throw conflict('plan_inactive');
    if (!plan.installments.length) throw badRequest('plan_has_no_installments');
    await assertInTenant(db, 'sections', b.section_id, 'invalid_section');
    await assertInTenant(db, 'classes', b.class_id, 'invalid_class');
    let students = [];
    if (b.student_ids?.length) {
      const found = (await db.query('SELECT user_id FROM students WHERE user_id = ANY($1::uuid[])', [b.student_ids])).rows.map((r) => r.user_id);
      if (found.length !== new Set(b.student_ids).size) throw badRequest('invalid_students');
      students.push(...found);
    }
    if (b.section_id || b.class_id) {
      students.push(...(await db.query(
        `SELECT e.student_user_id FROM enrollments e JOIN sections s ON s.id = e.section_id
          WHERE e.status = 'active' AND ($1::uuid IS NULL OR e.section_id = $1) AND ($2::uuid IS NULL OR s.class_id = $2)`,
        [b.section_id || null, b.class_id || null])).rows.map((r) => r.student_user_id));
    }
    students = [...new Set(students)];
    if (!students.length) throw badRequest('no_students');

    const gross = cents(plan.total_amount);
    let disc = 0;
    if (b.discount) {
      if (b.discount.type === 'percent') {
        if (b.discount.value > 100) throw badRequest('invalid_discount', 'Percent discount must be 0–100');
        disc = Math.round((gross * b.discount.value) / 100);
      } else {
        disc = cents(b.discount.value);
        if (disc > gross) throw badRequest('discount_exceeds_total', 'Fixed discount is larger than the plan total');
      }
    }
    // spread the discount over the installments in proportion to their amounts (remainder on the last one)
    const instC = plan.installments.map((i) => cents(i.amount));
    const instDisc = instC.map((c) => (gross ? Math.floor((disc * c) / gross) : 0));
    instDisc[instDisc.length - 1] += disc - instDisc.reduce((s, x) => s + x, 0);

    const existing = new Set((await db.query(
      "SELECT student_user_id FROM student_fee_plans WHERE plan_id = $1 AND status = 'active' AND student_user_id = ANY($2::uuid[])", [id, students])).rows.map((r) => r.student_user_id));
    const assigned = []; const skipped = [];
    for (const sid of students) {
      if (existing.has(sid)) { skipped.push({ student_id: sid, reason: 'already_assigned' }); continue; }
      const sp = (await db.query(
        `INSERT INTO student_fee_plans (institution_id, student_user_id, plan_id, discount_type, discount_value, discount_category, discount_reason,
                gross_amount, discount_amount, net_amount, assigned_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [req.ctx.institutionId, sid, id, b.discount?.type || 'none', b.discount?.value || 0, b.discount?.category || null, b.discount?.reason || null,
          fromCents(gross), fromCents(disc), fromCents(gross - disc), req.ctx.userId])).rows[0];
      const invoiceIds = [];
      for (const [k, inst] of plan.installments.entries()) {
        const number = await nextNumber(db, req.ctx.institutionId, 'invoice', 'INV');
        const total = instC[k] - instDisc[k];
        const inv = (await db.query(
          `INSERT INTO invoices (institution_id, number, student_user_id, student_fee_plan_id, installment_seq, description, currency,
                  amount, discount, total, due_on, status, created_by)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
          [req.ctx.institutionId, number, sid, sp.id, inst.seq, `${plan.name} – ${inst.label || `القسط ${inst.seq}`}`, plan.currency,
            fromCents(instC[k]), fromCents(instDisc[k]), fromCents(total), inst.due_on, total === 0 ? 'paid' : 'unpaid', req.ctx.userId])).rows[0];
        invoiceIds.push(inv.id);
      }
      assigned.push({ student_id: sid, student_fee_plan_id: sp.id, invoice_ids: invoiceIds, net_amount: fromCents(gross - disc) });
      await notify(db, req.ctx.institutionId, await billingContacts(db, [sid]), {
        type: 'fee_invoice_issued', title: 'فواتير رسوم جديدة',
        body: `${plan.name}: ${fromCents(gross - disc)} ${plan.currency} على ${plan.installments.length} أقساط`,
        data: { student_id: sid, student_fee_plan_id: sp.id },
      });
    }
    await audit(db, req.ctx, 'fees.plan_assigned', 'fee_plan', id, {
      students: assigned.length, skipped: skipped.length, discount: b.discount || null, section_id: b.section_id, class_id: b.class_id,
    });
    return { assigned, skipped, currency: plan.currency };
  });
  res.status(201).json(out);
});

feesRouter.get('/student-plans', requirePerm('fees.view', 'fees.manage'), async (req, res) => {
  const f = parse(z.object({ student_id: uuid.optional(), plan_id: uuid.optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT sp.*, p.name AS plan_name, u.full_name AS student_name FROM student_fee_plans sp
       JOIN fee_plans p ON p.id = sp.plan_id JOIN users u ON u.id = sp.student_user_id
      WHERE ($1::uuid IS NULL OR sp.student_user_id = $1) AND ($2::uuid IS NULL OR sp.plan_id = $2)
      ORDER BY sp.created_at DESC LIMIT 2000`, [f.student_id || null, f.plan_id || null])).rows));
});

/** Withdraw a plan from a student: cancels its invoices (refuses if any of them has payments — refund first). */
feesRouter.post('/student-plans/:id/cancel', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ reason: z.string().min(2).max(500) }), req.body);
  const out = await req.tx(async (db) => {
    const sp = (await db.query('SELECT * FROM student_fee_plans WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!sp) throw notFound();
    if (sp.status === 'cancelled') throw conflict('already_cancelled');
    const invs = (await db.query('SELECT paid_amount FROM invoices WHERE student_fee_plan_id = $1 FOR UPDATE', [id])).rows;
    if (invs.some((i) => cents(i.paid_amount) > 0)) throw conflict('invoice_has_payments', 'Refund the payments before cancelling');
    const n = (await db.query(
      "UPDATE invoices SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2 WHERE student_fee_plan_id = $1 AND status <> 'cancelled'", [id, b.reason])).rowCount;
    await db.query("UPDATE student_fee_plans SET status = 'cancelled' WHERE id = $1", [id]);
    await audit(db, req.ctx, 'fees.student_plan_cancelled', 'student_fee_plan', id, { reason: b.reason, invoices_cancelled: n });
    return { ok: true, invoices_cancelled: n };
  });
  res.json(out);
});

// ------------------------------------------------------------ invoices
const INVOICE_SQL = (today) => `
  SELECT i.id, i.number, i.student_user_id, u.full_name AS student_name, st.student_no, i.student_fee_plan_id, i.installment_seq,
         i.fee_type_id, i.description, i.currency, i.amount, i.discount, i.total, i.paid_amount, (i.total - i.paid_amount) AS balance,
         i.due_on, ${EFF_STATUS('i', today)} AS status, i.issued_at, i.cancelled_at, i.cancel_reason,
         i.reminder_due_sent_at, i.reminder_overdue_sent_at, e.section_id, (c.name || ' – ' || s.name) AS section_name, c.id AS class_id
    FROM invoices i JOIN users u ON u.id = i.student_user_id
    LEFT JOIN students st ON st.user_id = i.student_user_id
    LEFT JOIN enrollments e ON e.student_user_id = i.student_user_id AND e.status = 'active'
    LEFT JOIN sections s ON s.id = e.section_id LEFT JOIN classes c ON c.id = s.class_id`;

feesRouter.get('/invoices', async (req, res) => {
  const f = parse(z.object({
    student_id: uuid.optional(), section_id: uuid.optional(), class_id: uuid.optional(),
    status: z.string().max(100).optional(), from: dateStr.optional(), to: dateStr.optional(), q: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(200), offset: z.coerce.number().int().min(0).default(0),
  }), req.query);
  const rows = await req.tx(async (db) => {
    const today = await todayOf(db);
    // finance staff see all; others only their own invoices or their verified children's
    const scope = canManageFinance(req.ctx) ? '$2::uuid IS NOT NULL'
      : `(i.student_user_id = $2 OR i.student_user_id IN (SELECT student_user_id FROM parent_student_relations WHERE parent_user_id = $2 AND verified_at IS NOT NULL))`;
    return (await db.query(
      `${INVOICE_SQL('$1::date')}
        WHERE ${scope}
          AND ($3::uuid IS NULL OR i.student_user_id = $3) AND ($4::uuid IS NULL OR e.section_id = $4) AND ($5::uuid IS NULL OR c.id = $5)
          AND ($6::text[] IS NULL OR ${EFF_STATUS('i', '$1::date')} = ANY($6)) AND ($7::date IS NULL OR i.due_on >= $7) AND ($8::date IS NULL OR i.due_on <= $8)
          AND ($9::text IS NULL OR u.full_name ILIKE $9 OR st.student_no ILIKE $9 OR i.number ILIKE $9)
        ORDER BY i.due_on, i.number LIMIT $10 OFFSET $11`,
      [today, req.ctx.userId, f.student_id || null, f.section_id || null, f.class_id || null, f.status ? f.status.split(',') : null,
        f.from || null, f.to || null, f.q ? `%${f.q}%` : null, f.limit, f.offset])).rows;
  });
  res.json(rows);
});

feesRouter.get('/invoices/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    const inv = (await db.query(`${INVOICE_SQL('$2::date')} WHERE i.id = $1`, [id, today])).rows[0];
    if (!inv) throw notFound();
    await assertCanSeeFinance(db, req.ctx, inv.student_user_id).catch((e) => { throw e.status === 403 ? notFound() : e; });
    inv.payments = (await db.query(
      `SELECT p.id, p.kind, p.receipt_no, p.amount, p.currency, p.method, p.reference, p.notes, p.refund_of, p.paid_at, r.full_name AS received_by_name
         FROM fee_payments p LEFT JOIN users r ON r.id = p.received_by WHERE p.invoice_id = $1 ORDER BY p.paid_at, p.created_at`, [id])).rows;
    return inv;
  });
  res.json(out);
});

/** One-off invoice (e.g. uniform, exam fee) for a student. */
feesRouter.post('/invoices', requirePerm('fees.manage'), async (req, res) => {
  const b = parse(z.object({
    student_user_id: uuid, fee_type_id: uuid.optional(), description: z.string().min(2).max(300),
    amount: money, discount: money.default(0), due_on: dateStr,
  }), req.body);
  const out = await req.tx(async (db) => {
    if (!(await db.query('SELECT 1 FROM students WHERE user_id = $1', [b.student_user_id])).rows.length) throw badRequest('invalid_student');
    await assertInTenant(db, 'fee_types', b.fee_type_id, 'invalid_fee_type');
    if (cents(b.discount) > cents(b.amount)) throw badRequest('discount_exceeds_total');
    const s = await instSettings(db);
    const number = await nextNumber(db, req.ctx.institutionId, 'invoice', 'INV');
    const total = cents(b.amount) - cents(b.discount);
    const inv = (await db.query(
      `INSERT INTO invoices (institution_id, number, student_user_id, fee_type_id, description, currency, amount, discount, total, due_on, status, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
      [req.ctx.institutionId, number, b.student_user_id, b.fee_type_id || null, b.description, s.currency, b.amount, b.discount, fromCents(total),
        b.due_on, total === 0 ? 'paid' : 'unpaid', req.ctx.userId])).rows[0];
    await notify(db, req.ctx.institutionId, await billingContacts(db, [b.student_user_id]), {
      type: 'fee_invoice_issued', title: 'فاتورة جديدة', body: `${b.description}: ${fromCents(total)} ${s.currency} – ${b.due_on}`,
      data: { invoice_id: inv.id, student_id: b.student_user_id },
    });
    await audit(db, req.ctx, 'fees.invoice_created', 'invoice', inv.id, { number, student_user_id: b.student_user_id, total: fromCents(total) });
    return inv;
  });
  res.status(201).json(out);
});

feesRouter.post('/invoices/:id/cancel', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ reason: z.string().min(2).max(500) }), req.body);
  const out = await req.tx(async (db) => {
    const inv = (await db.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!inv) throw notFound();
    if (inv.status === 'cancelled') throw conflict('already_cancelled');
    if (cents(inv.paid_amount) > 0) throw conflict('invoice_has_payments', 'Refund the payments before cancelling');
    const u = (await db.query("UPDATE invoices SET status = 'cancelled', cancelled_at = now(), cancel_reason = $2 WHERE id = $1 RETURNING *", [id, b.reason])).rows[0];
    await audit(db, req.ctx, 'fees.invoice_cancelled', 'invoice', id, { number: inv.number, reason: b.reason });
    return u;
  });
  res.json(out);
});

// ------------------------------------------------------------ payments, receipts, refunds
const METHODS = ['cash', 'bank', 'card', 'online'];

feesRouter.post('/invoices/:id/payments', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    amount: money.refine((v) => v > 0, 'must be positive'), method: z.enum(METHODS),
    reference: z.string().max(200).optional(), notes: z.string().max(1000).optional(), paid_at: z.string().datetime({ offset: true }).optional(),
  }), req.body);
  const out = await req.tx(async (db) => {
    const inv = (await db.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!inv) throw notFound();
    if (inv.status === 'cancelled') throw conflict('invoice_cancelled');
    const balance = cents(inv.total) - cents(inv.paid_amount);
    if (balance <= 0) throw conflict('invoice_already_paid');
    if (cents(b.amount) > balance) throw badRequest('amount_exceeds_balance', 'Payment is larger than the remaining balance', { balance: fromCents(balance) });
    const receipt = await nextNumber(db, req.ctx.institutionId, 'receipt', 'RCP');
    const p = (await db.query(
      `INSERT INTO fee_payments (institution_id, invoice_id, student_user_id, kind, receipt_no, amount, currency, method, reference, notes, received_by, paid_at)
       VALUES ($1,$2,$3,'payment',$4,$5,$6,$7,$8,$9,$10, coalesce($11::timestamptz, now())) RETURNING *`,
      [req.ctx.institutionId, id, inv.student_user_id, receipt, b.amount, inv.currency, b.method, b.reference || null, b.notes || null, req.ctx.userId, b.paid_at || null])).rows[0];
    const paid = cents(inv.paid_amount) + cents(b.amount);
    const today = await todayOf(db);
    const status = statusOf({ ...inv, paid_amount: fromCents(paid) }, today);
    const u = (await db.query('UPDATE invoices SET paid_amount = $2, status = $3 WHERE id = $1 RETURNING *', [id, fromCents(paid), status])).rows[0];
    await notify(db, req.ctx.institutionId, await billingContacts(db, [inv.student_user_id]), {
      type: 'fee_payment_received', title: 'تم استلام دفعة',
      body: `${b.amount} ${inv.currency} – ${inv.description} (إيصال ${receipt})`,
      data: { invoice_id: id, payment_id: p.id, student_id: inv.student_user_id },
    });
    await audit(db, req.ctx, 'fees.payment_recorded', 'fee_payment', p.id, { invoice: inv.number, receipt, amount: b.amount, method: b.method });
    return { payment: p, invoice: { ...u, balance: fromCents(cents(u.total) - cents(u.paid_amount)) } };
  });
  res.status(201).json(out);
});

feesRouter.post('/payments/:id/refund', requirePerm('fees.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    amount: money.refine((v) => v > 0, 'must be positive'), reason: z.string().min(2).max(500), method: z.enum(METHODS).optional(), reference: z.string().max(200).optional(),
  }), req.body);
  const out = await req.tx(async (db) => {
    const p = (await db.query('SELECT * FROM fee_payments WHERE id = $1', [id])).rows[0];
    if (!p) throw notFound();
    if (p.kind !== 'payment') throw badRequest('not_a_payment');
    const inv = (await db.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [p.invoice_id])).rows[0];
    const refunded = (await db.query("SELECT coalesce(sum(amount), 0) AS s FROM fee_payments WHERE refund_of = $1", [id])).rows[0].s;
    const refundable = cents(p.amount) - cents(refunded);
    if (cents(b.amount) > refundable) throw badRequest('amount_exceeds_refundable', 'Refund is larger than what is left of this payment', { refundable: fromCents(refundable) });
    const receipt = await nextNumber(db, req.ctx.institutionId, 'refund', 'RFD');
    const r = (await db.query(
      `INSERT INTO fee_payments (institution_id, invoice_id, student_user_id, kind, receipt_no, amount, currency, method, reference, notes, refund_of, received_by)
       VALUES ($1,$2,$3,'refund',$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [req.ctx.institutionId, inv.id, inv.student_user_id, receipt, b.amount, inv.currency, b.method || p.method, b.reference || null, b.reason, id, req.ctx.userId])).rows[0];
    const paid = cents(inv.paid_amount) - cents(b.amount);
    const status = statusOf({ ...inv, paid_amount: fromCents(paid) }, await todayOf(db));
    const u = (await db.query('UPDATE invoices SET paid_amount = $2, status = $3 WHERE id = $1 RETURNING *', [inv.id, fromCents(paid), status])).rows[0];
    await audit(db, req.ctx, 'fees.refund_recorded', 'fee_payment', r.id, { invoice: inv.number, refund_of: p.receipt_no, receipt, amount: b.amount, reason: b.reason });
    return { refund: r, invoice: { ...u, balance: fromCents(cents(u.total) - cents(u.paid_amount)) } };
  });
  res.status(201).json(out);
});

/** Receipt (payment or refund). */
feesRouter.get('/payments/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const p = (await db.query(
      `SELECT p.*, i.number AS invoice_number, i.description AS invoice_description, i.total AS invoice_total, i.paid_amount AS invoice_paid,
              u.full_name AS student_name, st.student_no, r.full_name AS received_by_name, ins.name AS institution_name, orig.receipt_no AS refund_of_receipt
         FROM fee_payments p JOIN invoices i ON i.id = p.invoice_id JOIN users u ON u.id = p.student_user_id
         LEFT JOIN students st ON st.user_id = p.student_user_id LEFT JOIN users r ON r.id = p.received_by
         LEFT JOIN fee_payments orig ON orig.id = p.refund_of
         JOIN institutions ins ON ins.id = p.institution_id WHERE p.id = $1`, [id])).rows[0];
    if (!p) throw notFound();
    await assertCanSeeFinance(db, req.ctx, p.student_user_id).catch((e) => { throw e.status === 403 ? notFound() : e; });
    return p;
  });
  res.json(out);
});

feesRouter.get('/payments', requirePerm('fees.view', 'fees.manage'), async (req, res) => {
  const f = parse(z.object({ from: dateStr.optional(), to: dateStr.optional(), student_id: uuid.optional(), method: z.enum(METHODS).optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(200), offset: z.coerce.number().int().min(0).default(0) }), req.query);
  res.json(await req.tx(async (db) => {
    const tz = (await instSettings(db)).timezone;
    return (await db.query(
      `SELECT p.id, p.kind, p.receipt_no, p.amount, p.currency, p.method, p.reference, p.paid_at, i.number AS invoice_number,
              u.full_name AS student_name, r.full_name AS received_by_name
         FROM fee_payments p JOIN invoices i ON i.id = p.invoice_id JOIN users u ON u.id = p.student_user_id LEFT JOIN users r ON r.id = p.received_by
        WHERE ($1::date IS NULL OR (p.paid_at AT TIME ZONE $6)::date >= $1) AND ($2::date IS NULL OR (p.paid_at AT TIME ZONE $6)::date <= $2)
          AND ($3::uuid IS NULL OR p.student_user_id = $3) AND ($4::text IS NULL OR p.method = $4)
        ORDER BY p.paid_at DESC, p.created_at DESC LIMIT $5 OFFSET $7`,
      [f.from || null, f.to || null, f.student_id || null, f.method || null, f.limit, tz, f.offset])).rows;
  }));
});

// ------------------------------------------------------------ balances (finance staff, parents, students)
async function studentTotals(db, studentIds, today) {
  const { rows } = await db.query(
    `SELECT i.student_user_id,
            coalesce(sum(i.amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS gross,
            coalesce(sum(i.discount) FILTER (WHERE i.status <> 'cancelled'), 0) AS discount,
            coalesce(sum(i.total) FILTER (WHERE i.status <> 'cancelled'), 0) AS billed,
            coalesce(sum(i.paid_amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS paid,
            coalesce(sum(i.total - i.paid_amount) FILTER (WHERE i.status <> 'cancelled'), 0) AS balance,
            coalesce(sum(i.total - i.paid_amount) FILTER (WHERE ${EFF_STATUS('i', '$2::date')} = 'overdue'), 0) AS overdue,
            min(i.due_on) FILTER (WHERE i.status NOT IN ('cancelled','paid') AND i.total > i.paid_amount) AS next_due_on
       FROM invoices i WHERE i.student_user_id = ANY($1::uuid[]) GROUP BY i.student_user_id`, [studentIds, today]);
  const byId = new Map(rows.map((r) => [r.student_user_id, r]));
  return (sid) => {
    const r = byId.get(sid) || { gross: 0, discount: 0, billed: 0, paid: 0, balance: 0, overdue: 0, next_due_on: null };
    const { student_user_id: _drop, ...t } = r;
    return t;
  };
}

feesRouter.get('/students/:id/balance', async (req, res) => {
  const sid = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    await assertCanSeeFinance(db, req.ctx, sid);
    const today = await todayOf(db);
    const s = await instSettings(db);
    const student = (await db.query(
      `SELECT u.id, u.full_name, st.student_no, (c.name || ' – ' || sec.name) AS section_name FROM users u JOIN students st ON st.user_id = u.id
         LEFT JOIN enrollments e ON e.student_user_id = u.id AND e.status = 'active' LEFT JOIN sections sec ON sec.id = e.section_id
         LEFT JOIN classes c ON c.id = sec.class_id WHERE u.id = $1`, [sid])).rows[0];
    const totals = (await studentTotals(db, [sid], today))(sid);
    const invoices = (await db.query(`${INVOICE_SQL('$2::date')} WHERE i.student_user_id = $1 ORDER BY i.due_on, i.number`, [sid, today])).rows;
    const payments = (await db.query(
      `SELECT p.id, p.kind, p.receipt_no, p.amount, p.currency, p.method, p.reference, p.paid_at, i.number AS invoice_number, i.description AS invoice_description
         FROM fee_payments p JOIN invoices i ON i.id = p.invoice_id WHERE p.student_user_id = $1 ORDER BY p.paid_at DESC, p.created_at DESC`, [sid])).rows;
    const plans = (await db.query(
      `SELECT sp.id, p.name AS plan_name, sp.gross_amount, sp.discount_type, sp.discount_value, sp.discount_category, sp.discount_reason,
              sp.discount_amount, sp.net_amount, sp.status
         FROM student_fee_plans sp JOIN fee_plans p ON p.id = sp.plan_id WHERE sp.student_user_id = $1 ORDER BY sp.created_at`, [sid])).rows;
    return { student, currency: s.currency, totals, plans, invoices, payments };
  });
  res.json(out);
});

/** Parent: balances of each verified child. Student: own balance. */
feesRouter.get('/my', async (req, res) => {
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    const s = await instSettings(db);
    const students = (await db.query(
      `SELECT u.id, u.full_name, st.student_no FROM users u JOIN students st ON st.user_id = u.id
        WHERE u.id = $1 OR u.id IN (SELECT student_user_id FROM parent_student_relations WHERE parent_user_id = $1 AND verified_at IS NOT NULL)
        ORDER BY u.full_name`, [req.ctx.userId])).rows;
    const totals = await studentTotals(db, students.map((x) => x.id), today);
    return { currency: s.currency, students: students.map((x) => ({ ...x, totals: totals(x.id) })) };
  });
  res.json(out);
});

// ------------------------------------------------------------ reports
feesRouter.get('/reports/summary', requirePerm('fees.view'), async (req, res) => {
  const f = parse(z.object({ from: dateStr.optional(), to: dateStr.optional() }), req.query);
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    const s = await instSettings(db);
    const where = "i.status <> 'cancelled' AND ($2::date IS NULL OR i.due_on >= $2) AND ($3::date IS NULL OR i.due_on <= $3)";
    const agg = `count(*)::int AS invoices, coalesce(sum(i.total), 0) AS billed, coalesce(sum(i.discount), 0) AS discount,
                 coalesce(sum(i.paid_amount), 0) AS collected, coalesce(sum(i.total - i.paid_amount), 0) AS outstanding,
                 coalesce(sum(i.total - i.paid_amount) FILTER (WHERE ${EFF_STATUS('i', '$1::date')} = 'overdue'), 0) AS overdue`;
    const params = [today, f.from || null, f.to || null];
    const totals = (await db.query(`SELECT ${agg} FROM invoices i WHERE ${where}`, params)).rows[0];
    const byClass = (await db.query(
      `SELECT c.id AS class_id, c.name AS class_name, ${agg}
         FROM invoices i LEFT JOIN enrollments e ON e.student_user_id = i.student_user_id AND e.status = 'active'
         LEFT JOIN sections sec ON sec.id = e.section_id LEFT JOIN classes c ON c.id = sec.class_id
        WHERE ${where} GROUP BY c.id, c.name, c.level ORDER BY c.level NULLS LAST, c.name`, params)).rows;
    const byMonth = (await db.query(
      `SELECT to_char(i.due_on, 'YYYY-MM') AS month, ${agg} FROM invoices i WHERE ${where} GROUP BY 1 ORDER BY 1`, params)).rows;
    const collections = (await db.query(
      `SELECT to_char((p.paid_at AT TIME ZONE $4)::date, 'YYYY-MM') AS month,
              coalesce(sum(p.amount) FILTER (WHERE p.kind = 'payment'), 0) AS received,
              coalesce(sum(p.amount) FILTER (WHERE p.kind = 'refund'), 0) AS refunded
         FROM fee_payments p
        WHERE ($2::date IS NULL OR (p.paid_at AT TIME ZONE $4)::date >= $2) AND ($3::date IS NULL OR (p.paid_at AT TIME ZONE $4)::date <= $3)
          AND $1::date IS NOT NULL
        GROUP BY 1 ORDER BY 1`, [...params, s.timezone])).rows;
    return { currency: s.currency, from: f.from || null, to: f.to || null, totals, by_class: byClass, by_month: byMonth, collections_by_month: collections };
  });
  res.json(out);
});

feesRouter.get('/reports/debtors', requirePerm('fees.view'), async (req, res) => {
  const f = parse(z.object({ overdue_only: z.enum(['true', 'false']).optional(), min_balance: z.coerce.number().min(0).optional(), section_id: uuid.optional() }), req.query);
  const out = await req.tx(async (db) => {
    const today = await todayOf(db);
    return (await db.query(
      `SELECT i.student_user_id AS student_id, u.full_name, st.student_no, e.section_id, (c.name || ' – ' || sec.name) AS section_name,
              sum(i.total - i.paid_amount) AS balance,
              coalesce(sum(i.total - i.paid_amount) FILTER (WHERE ${EFF_STATUS('i', '$1::date')} = 'overdue'), 0) AS overdue_amount,
              min(i.due_on) FILTER (WHERE ${EFF_STATUS('i', '$1::date')} = 'overdue') AS oldest_overdue_on,
              count(*)::int AS open_invoices,
              (SELECT coalesce(json_agg(json_build_object('id', pu.id, 'full_name', pu.full_name, 'phone', pu.phone, 'email', pu.email)), '[]')
                 FROM parent_student_relations r JOIN users pu ON pu.id = r.parent_user_id
                WHERE r.student_user_id = i.student_user_id AND r.verified_at IS NOT NULL) AS guardians
         FROM invoices i JOIN users u ON u.id = i.student_user_id LEFT JOIN students st ON st.user_id = i.student_user_id
         LEFT JOIN enrollments e ON e.student_user_id = i.student_user_id AND e.status = 'active'
         LEFT JOIN sections sec ON sec.id = e.section_id LEFT JOIN classes c ON c.id = sec.class_id
        WHERE i.status NOT IN ('cancelled','paid') AND i.total > i.paid_amount AND ($4::uuid IS NULL OR e.section_id = $4)
        GROUP BY i.student_user_id, u.full_name, st.student_no, e.section_id, c.name, sec.name
       HAVING sum(i.total - i.paid_amount) >= $2
          AND (NOT $3 OR coalesce(sum(i.total - i.paid_amount) FILTER (WHERE ${EFF_STATUS('i', '$1::date')} = 'overdue'), 0) > 0)
        ORDER BY overdue_amount DESC, balance DESC`,
      [today, f.min_balance ?? 0, f.overdue_only === 'true', f.section_id || null])).rows;
  });
  res.json(out);
});

// ------------------------------------------------------------ scheduler job
/**
 * Fee reminders (scheduler): marks unpaid invoices past their due date as overdue and notifies
 * parents (and adult students) once "N days before due" and once "overdue", per invoice.
 * The timestamps on the invoice guarantee each reminder is sent only once.
 */
export async function runFeeReminders() {
  const insts = await system(async (db) => (await db.query(
    `SELECT DISTINCT institution_id FROM invoices
      WHERE status IN ('unpaid','partially_paid','overdue') AND (reminder_due_sent_at IS NULL OR reminder_overdue_sent_at IS NULL)`)).rows);
  const sent = { due_soon: 0, overdue: 0 };
  for (const { institution_id: instId } of insts) {
    await withTx({ institutionId: instId }, async (db) => {
      const s = await instSettings(db);
      const today = await todayOf(db);
      await db.query("UPDATE invoices SET status = 'overdue' WHERE status IN ('unpaid','partially_paid') AND due_on < $1", [today]);
      const dueSoon = (await db.query(
        `SELECT * FROM invoices WHERE status IN ('unpaid','partially_paid') AND reminder_due_sent_at IS NULL
            AND due_on >= $1 AND due_on <= $1::date + $2::int FOR UPDATE SKIP LOCKED`, [today, s.fee_reminder_days])).rows;
      for (const inv of dueSoon) {
        await notify(db, instId, await billingContacts(db, [inv.student_user_id]), {
          type: 'fee_due_soon', title: 'اقترب موعد استحقاق القسط',
          body: `${inv.description}: ${fromCents(cents(inv.total) - cents(inv.paid_amount))} ${inv.currency} – ${inv.due_on}`,
          data: { invoice_id: inv.id, student_id: inv.student_user_id, due_on: inv.due_on },
        });
        await db.query('UPDATE invoices SET reminder_due_sent_at = now() WHERE id = $1', [inv.id]);
        sent.due_soon++;
      }
      const overdue = (await db.query(
        "SELECT * FROM invoices WHERE status = 'overdue' AND reminder_overdue_sent_at IS NULL FOR UPDATE SKIP LOCKED")).rows;
      for (const inv of overdue) {
        await notify(db, instId, await billingContacts(db, [inv.student_user_id]), {
          type: 'fee_overdue', title: 'قسط متأخر عن موعده',
          body: `${inv.description}: ${fromCents(cents(inv.total) - cents(inv.paid_amount))} ${inv.currency} – كان مستحقاً في ${inv.due_on}`,
          data: { invoice_id: inv.id, student_id: inv.student_user_id, due_on: inv.due_on },
        });
        await db.query('UPDATE invoices SET reminder_overdue_sent_at = now() WHERE id = $1', [inv.id]);
        sent.overdue++;
      }
    });
  }
  return sent;
}
