import { Router } from 'express';
import { system } from '../db.js';
import { audit } from '../lib/audit.js';
import { notify } from '../lib/notify.js';
import { conflict, notFound } from '../lib/errors.js';
import { hashPassword, randomToken } from '../lib/password.js';
import { signedUrl } from '../lib/storage.js';
import { parse, phone, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';
import { platformInsightsRouter } from './platform-insights.js';

// Super-admin only. These run with RLS bypass because they span institutions.
export const platformRouter = Router();
platformRouter.use(requirePerm('platform.manage'));
platformRouter.use(platformInsightsRouter);

platformRouter.get('/stats', async (_req, res) => {
  const stats = await system(async (db) => (await db.query(`
    SELECT
      (SELECT count(*) FROM institutions WHERE type = 'school')::int AS schools,
      (SELECT count(*) FROM institutions WHERE type = 'university')::int AS universities,
      (SELECT count(*) FROM institutions WHERE is_active)::int AS active_institutions,
      (SELECT count(DISTINCT user_id) FROM user_roles WHERE role IN ('teacher','professor'))::int AS teachers,
      (SELECT count(*) FROM user_roles WHERE role = 'student')::int AS students,
      (SELECT count(*) FROM user_roles WHERE role = 'parent')::int AS parents,
      (SELECT count(*) FROM users WHERE last_active_at > now() - interval '7 days')::int AS active_users_7d,
      (SELECT count(*) FROM error_reports WHERE resolved_at IS NULL)::int AS open_errors
  `)).rows[0]);
  res.json(stats);
});

platformRouter.get('/usage', async (_req, res) => {
  const rows = await system(async (db) => (await db.query(`
    SELECT i.id, i.name, i.code, i.type, i.subscription_status, i.is_active,
      (SELECT count(*) FROM user_roles r WHERE r.institution_id = i.id AND r.role = 'student')::int AS students,
      (SELECT count(*) FROM user_roles r WHERE r.institution_id = i.id AND r.role IN ('teacher','professor'))::int AS teachers,
      (SELECT count(*) FROM assignments a WHERE a.institution_id = i.id AND a.created_at > now() - interval '30 days')::int AS assignments_30d,
      (SELECT count(*) FROM users u WHERE u.institution_id = i.id AND u.last_active_at > now() - interval '7 days')::int AS active_users_7d
    FROM institutions i ORDER BY i.created_at DESC`)).rows);
  res.json(rows);
});

// ------------------------------------------------------------ institutions
const institutionSchema = z.object({
  name: z.string().min(2).max(200),
  code: z.string().regex(/^[a-z0-9-]{2,40}$/, 'lowercase letters, digits, dashes'),
  type: z.enum(['school', 'university']),
  country: z.string().max(80).optional(),
  city: z.string().max(80).optional(),
  address: z.string().max(300).optional(),
  phone: z.string().max(30).optional(),
  email: z.string().email().optional(),
  subscription_status: z.enum(['trial', 'active', 'past_due', 'suspended', 'expired']).optional(),
  timezone: z.string().max(60).optional(),
  default_locale: z.enum(['ar', 'en', 'tr']).optional(),
});

platformRouter.get('/institutions', async (req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const rows = await system(async (db) => (await db.query(
    `SELECT i.*, u.full_name AS principal_name FROM institutions i LEFT JOIN users u ON u.id = i.principal_user_id
      WHERE ($1::text IS NULL OR i.name ILIKE $1 OR i.code ILIKE $1) AND ($2::text IS NULL OR i.approval_status = $2)
      ORDER BY (i.approval_status = 'pending') DESC, i.created_at DESC`,
    [q, req.query.approval_status || null],
  )).rows);
  res.json(rows);
});

platformRouter.post('/institutions', async (req, res) => {
  const b = parse(institutionSchema, req.body);
  const inst = await system(async (db) => {
    const dup = await db.query('SELECT 1 FROM institutions WHERE code = $1', [b.code]);
    if (dup.rows.length) throw conflict('duplicate_code', 'Institution code already used');
    const i = (await db.query(
      `INSERT INTO institutions (name, code, type, country, city, address, phone, email, subscription_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,coalesce($9,'trial')) RETURNING *`,
      [b.name, b.code, b.type, b.country, b.city, b.address, b.phone, b.email, b.subscription_status],
    )).rows[0];
    await db.query('INSERT INTO institution_settings (institution_id, timezone, default_locale) VALUES ($1, coalesce($2,\'UTC\'), coalesce($3,\'ar\'))', [i.id, b.timezone, b.default_locale]);
    await audit(db, { userId: req.ctx.userId, name: req.ctx.name, roles: req.ctx.roles, ip: req.ip, institutionId: i.id }, 'institution.created', 'institution', i.id, { name: i.name, type: i.type });
    return i;
  });
  res.status(201).json(inst);
});

platformRouter.patch('/institutions/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(institutionSchema.partial().extend({ is_active: z.boolean().optional() }).omit({ timezone: true, default_locale: true }), req.body);
  const inst = await system(async (db) => {
    const keys = Object.keys(b);
    if (b.is_active) {
      const cur = (await db.query('SELECT approval_status FROM institutions WHERE id = $1', [id])).rows[0];
      if (cur && cur.approval_status !== 'approved') throw conflict('not_approved', 'Approve the application first');
    }
    if (!keys.length) return (await db.query('SELECT * FROM institutions WHERE id = $1', [id])).rows[0];
    const sets = keys.map((k, n) => `${k} = $${n + 2}`).join(', ');
    const i = (await db.query(`UPDATE institutions SET ${sets} WHERE id = $1 RETURNING *`, [id, ...keys.map((k) => b[k])])).rows[0];
    if (!i) throw notFound();
    await audit(db, { userId: req.ctx.userId, name: req.ctx.name, roles: req.ctx.roles, ip: req.ip, institutionId: id }, 'institution.updated', 'institution', id, b);
    return i;
  });
  res.json(inst);
});

/** Approve a school/university that a principal applied for with Google sign-up: activates it and its principal. */
platformRouter.post('/institutions/:id/approve', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ code: z.string().regex(/^[a-z0-9-]{2,40}$/).optional(), note: z.string().max(1000).optional() }), req.body);
  const inst = await system(async (db) => {
    const cur = (await db.query('SELECT * FROM institutions WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!cur) throw notFound();
    if (cur.approval_status !== 'pending') throw conflict('not_pending', `Institution is ${cur.approval_status}`);
    if (b.code && (await db.query('SELECT 1 FROM institutions WHERE code = $1 AND id <> $2', [b.code, id])).rows.length) throw conflict('duplicate_code');
    const i = (await db.query(
      `UPDATE institutions SET approval_status = 'approved', approved_at = now(), approved_by = $2, approval_note = $3,
              is_active = true, code = coalesce($4, code) WHERE id = $1 RETURNING *`, [id, req.ctx.userId, b.note || null, b.code || null])).rows[0];
    if (i.principal_user_id) {
      await db.query("UPDATE users SET status = 'active' WHERE id = $1 AND status = 'pending'", [i.principal_user_id]);
      await notify(db, id, [i.principal_user_id], { type: 'institution_approved', title: 'تمت الموافقة على مؤسستك', body: `${i.name} – رمز المؤسسة: ${i.code}`, data: { institution_id: id, code: i.code } });
    }
    await audit(db, { ...req.ctx, institutionId: id }, 'institution.approved', 'institution', id, b);
    return i;
  });
  res.json(inst);
});

platformRouter.post('/institutions/:id/reject', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { note } = parse(z.object({ note: z.string().min(3).max(1000) }), req.body);
  await system(async (db) => {
    const cur = (await db.query("UPDATE institutions SET approval_status = 'rejected', approval_note = $2, is_active = false WHERE id = $1 AND approval_status = 'pending' RETURNING *", [id, note])).rows[0];
    if (!cur) throw notFound();
    if (cur.principal_user_id) await db.query("UPDATE users SET status = 'suspended' WHERE id = $1", [cur.principal_user_id]);
    await audit(db, { ...req.ctx, institutionId: id }, 'institution.rejected', 'institution', id, { note });
  });
  res.json({ ok: true });
});

/** Proof documents uploaded by the applicant of a new institution, with 5-minute links. Viewing is audited. */
platformRouter.get('/institutions/:id/signup-documents', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await system(async (db) => {
    const inst = (await db.query('SELECT principal_user_id, approval_status FROM institutions WHERE id = $1', [id])).rows[0];
    if (!inst) throw notFound();
    const app = (await db.query('SELECT full_name, email, phone, phone_verified_at, signup_note, created_at FROM users WHERE id = $1', [inst.principal_user_id])).rows[0] || null;
    const docs = (await db.query(
      `SELECT d.id, d.kind, d.created_at, f.id AS file_id, f.original_name, f.mime_type, f.size_bytes
         FROM signup_documents d JOIN files f ON f.id = d.file_id WHERE d.institution_id = $1 AND d.user_id = $2 ORDER BY d.created_at`,
      [id, inst.principal_user_id])).rows.map((d) => ({ ...d, link: signedUrl(d.file_id).url }));
    if (docs.length) await audit(db, { ...req.ctx, institutionId: id }, 'platform.signup_documents_viewed', 'institution', id, { count: docs.length });
    return { applicant: app, documents: docs };
  });
  res.json(out);
});

// Create the principal / president account of an institution.
platformRouter.post('/institutions/:id/principal', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    full_name: z.string().min(3),
    email: z.string().email().optional(),
    phone: phone.optional(),
    password: z.string().min(8).optional(),
  }).refine((x) => x.email || x.phone, 'email or phone required'), req.body);
  const out = await system(async (db) => {
    const inst = (await db.query('SELECT * FROM institutions WHERE id = $1', [id])).rows[0];
    if (!inst) throw notFound();
    const tempPassword = b.password || `${randomToken(6)}9a`;
    const dup = await db.query('SELECT 1 FROM users WHERE institution_id = $1 AND (email = $2 OR phone = $3)', [id, b.email?.toLowerCase() || null, b.phone || null]);
    if (dup.rows.length) throw conflict('duplicate_account');
    const u = (await db.query(
      `INSERT INTO users (institution_id, full_name, email, phone, password_hash, must_change_password, created_by)
       VALUES ($1,$2,$3,$4,$5,true,$6) RETURNING id, full_name, email, phone`,
      [id, b.full_name, b.email?.toLowerCase() || null, b.phone || null, await hashPassword(tempPassword), req.ctx.userId],
    )).rows[0];
    const role = inst.type === 'university' ? 'university_president' : 'school_principal';
    await db.query('INSERT INTO user_roles (user_id, role, institution_id) VALUES ($1,$2,$3)', [u.id, role, id]);
    await db.query('UPDATE institutions SET principal_user_id = $1 WHERE id = $2', [u.id, id]);
    await audit(db, { userId: req.ctx.userId, name: req.ctx.name, roles: req.ctx.roles, ip: req.ip, institutionId: id }, 'institution.principal_created', 'user', u.id, { role });
    return { user: { ...u, roles: [role] }, temporary_password: b.password ? undefined : tempPassword };
  });
  res.status(201).json(out);
});

// ------------------------------------------------------------ plans & subscriptions
platformRouter.get('/plans', async (_req, res) => res.json(await system(async (db) => (await db.query('SELECT * FROM plans ORDER BY price_monthly')).rows)));

platformRouter.post('/plans', async (req, res) => {
  const b = parse(z.object({ name: z.string().min(2), max_students: z.number().int().positive().nullable().optional(), price_monthly: z.number().nonnegative(), currency: z.string().length(3).default('USD'), features: z.record(z.any()).default({}) }), req.body);
  const plan = await system(async (db) => {
    const p = (await db.query('INSERT INTO plans (name, max_students, price_monthly, currency, features) VALUES ($1,$2,$3,$4,$5) RETURNING *', [b.name, b.max_students ?? null, b.price_monthly, b.currency, b.features])).rows[0];
    await audit(db, req.ctx, 'plan.created', 'plan', p.id, b);
    return p;
  });
  res.status(201).json(plan);
});

platformRouter.patch('/plans/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ name: z.string().min(2).optional(), max_students: z.number().int().positive().nullable().optional(), price_monthly: z.number().nonnegative().optional(), currency: z.string().length(3).optional(), features: z.record(z.any()).optional(), is_active: z.boolean().optional() }), req.body);
  const keys = Object.keys(b);
  const plan = await system(async (db) => {
    const p = keys.length
      ? (await db.query(`UPDATE plans SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE id = $1 RETURNING *`, [id, ...keys.map((k) => b[k])])).rows[0]
      : (await db.query('SELECT * FROM plans WHERE id = $1', [id])).rows[0];
    if (!p) throw notFound();
    await audit(db, req.ctx, 'plan.updated', 'plan', id, b);
    return p;
  });
  res.json(plan);
});

platformRouter.get('/subscriptions', async (_req, res) => {
  res.json(await system(async (db) => (await db.query(
    `SELECT s.*, i.name AS institution_name, p.name AS plan_name FROM subscriptions s
       JOIN institutions i ON i.id = s.institution_id JOIN plans p ON p.id = s.plan_id ORDER BY s.created_at DESC`)).rows));
});

platformRouter.post('/subscriptions', async (req, res) => {
  const b = parse(z.object({ institution_id: uuid, plan_id: uuid, status: z.enum(['trial', 'active', 'past_due', 'cancelled', 'expired']).default('active'), starts_on: z.string(), ends_on: z.string().optional() }), req.body);
  const sub = await system(async (db) => {
    const s = (await db.query('INSERT INTO subscriptions (institution_id, plan_id, status, starts_on, ends_on) VALUES ($1,$2,$3,$4,$5) RETURNING *', [b.institution_id, b.plan_id, b.status, b.starts_on, b.ends_on || null])).rows[0];
    const instStatus = b.status === 'cancelled' ? 'expired' : b.status;
    await db.query('UPDATE institutions SET subscription_status = $1 WHERE id = $2', [instStatus, b.institution_id]);
    await audit(db, { ...req.ctx, institutionId: b.institution_id }, 'subscription.created', 'subscription', s.id, b);
    return s;
  });
  res.status(201).json(sub);
});

platformRouter.get('/payments', async (req, res) => {
  res.json(await system(async (db) => (await db.query(
    `SELECT p.*, i.name AS institution_name FROM payments p JOIN institutions i ON i.id = p.institution_id
      WHERE ($1::uuid IS NULL OR p.institution_id = $1) ORDER BY p.paid_at DESC LIMIT 500`, [req.query.institution_id || null])).rows));
});

platformRouter.post('/payments', async (req, res) => {
  const b = parse(z.object({ institution_id: uuid, subscription_id: uuid.optional(), amount: z.number().positive(), currency: z.string().length(3).default('USD'), method: z.string().optional(), reference: z.string().optional() }), req.body);
  const p = await system(async (db) => {
    const row = (await db.query('INSERT INTO payments (institution_id, subscription_id, amount, currency, method, reference) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *', [b.institution_id, b.subscription_id || null, b.amount, b.currency, b.method, b.reference])).rows[0];
    await audit(db, { ...req.ctx, institutionId: b.institution_id }, 'payment.recorded', 'payment', row.id, b);
    return row;
  });
  res.status(201).json(p);
});

// ------------------------------------------------------------ languages, settings, errors, audit
platformRouter.get('/languages', async (_req, res) => res.json(await system(async (db) => (await db.query('SELECT * FROM languages ORDER BY code')).rows)));
platformRouter.put('/languages/:code', async (req, res) => {
  const b = parse(z.object({ name: z.string(), direction: z.enum(['ltr', 'rtl']), is_active: z.boolean().default(true) }), req.body);
  const code = parse(z.string().regex(/^[a-z]{2}(-[A-Z]{2})?$/), req.params.code);
  const row = await system(async (db) => {
    const r = (await db.query(`INSERT INTO languages (code, name, direction, is_active) VALUES ($1,$2,$3,$4)
      ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, direction = EXCLUDED.direction, is_active = EXCLUDED.is_active RETURNING *`, [code, b.name, b.direction, b.is_active])).rows[0];
    await audit(db, req.ctx, 'language.saved', 'language', code, b);
    return r;
  });
  res.json(row);
});

platformRouter.get('/settings', async (_req, res) => res.json(await system(async (db) => (await db.query('SELECT * FROM platform_settings ORDER BY key')).rows)));
platformRouter.put('/settings/:key', async (req, res) => {
  const key = parse(z.string().regex(/^[a-z0-9_.]{2,60}$/), req.params.key);
  const row = await system(async (db) => {
    const r = (await db.query(`INSERT INTO platform_settings (key, value) VALUES ($1,$2)
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now() RETURNING *`, [key, JSON.stringify(req.body?.value ?? null)])).rows[0];
    await audit(db, req.ctx, 'platform_setting.saved', 'platform_setting', key, { value: req.body?.value });
    return r;
  });
  res.json(row);
});

platformRouter.get('/errors', async (_req, res) => res.json(await system(async (db) => (await db.query('SELECT * FROM error_reports ORDER BY created_at DESC LIMIT 200')).rows)));
platformRouter.post('/errors/:id/resolve', async (req, res) => {
  await system((db) => db.query('UPDATE error_reports SET resolved_at = now() WHERE id = $1', [Number(req.params.id)]));
  res.json({ ok: true });
});

platformRouter.get('/audit', async (req, res) => {
  const rows = await system(async (db) => (await db.query(
    `SELECT a.*, i.name AS institution_name FROM audit_logs a LEFT JOIN institutions i ON i.id = a.institution_id
      WHERE ($1::uuid IS NULL OR a.institution_id = $1) AND ($2::text IS NULL OR a.action LIKE $2 || '%')
        AND ($3::bigint IS NULL OR a.id < $3)
      ORDER BY a.id DESC LIMIT 200`,
    [req.query.institution_id || null, req.query.action || null, req.query.before_id ? Number(req.query.before_id) : null],
  )).rows);
  res.json(rows);
});
