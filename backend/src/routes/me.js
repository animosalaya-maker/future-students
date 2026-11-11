import { Router } from 'express';
import { system } from '../db.js';
import { audit } from '../lib/audit.js';
import { badRequest } from '../lib/errors.js';
import { studentSection } from '../lib/scope.js';
import { parse, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const meRouter = Router();

meRouter.get('/', async (req, res) => {
  const out = await req.tx(async (db) => {
    const u = (await db.query(
      'SELECT id, institution_id, full_name, email, phone, locale, status, notification_prefs, must_change_password FROM users WHERE id = $1',
      [req.ctx.userId])).rows[0];
    const institution = req.ctx.institutionId ? (await db.query(
      `SELECT i.id, i.name, i.code, i.type, i.logo_file_id, s.timezone, s.default_locale, s.absence_lead_days,
              s.allow_emergency_absence, s.allow_student_absence_requests, s.document_required_reasons, s.mandatory_notification_types,
              (now() AT TIME ZONE s.timezone)::date::text AS today
         FROM institutions i JOIN institution_settings s ON s.institution_id = i.id WHERE i.id = $1`, [req.ctx.institutionId])).rows[0] : null;
    let student = null;
    if (req.ctx.roles.includes('student')) {
      const sec = await studentSection(db, req.ctx.userId);
      student = sec ? (await db.query(
        `SELECT s.id AS section_id, (c.name || ' – ' || s.name) AS section_name FROM sections s JOIN classes c ON c.id = s.class_id WHERE s.id = $1`, [sec.section_id])).rows[0] : null;
    }
    return { ...u, roles: req.ctx.roles, permissions: [...req.ctx.perms], institution, student };
  });
  res.json(out);
});

meRouter.patch('/', async (req, res) => {
  const b = parse(z.object({
    locale: z.enum(['ar', 'en', 'tr']).optional(),
    notification_prefs: z.record(z.boolean()).optional(),
  }), req.body);
  await req.tx(async (db) => {
    if (b.locale) await db.query('UPDATE users SET locale = $2 WHERE id = $1', [req.ctx.userId, b.locale]);
    if (b.notification_prefs) await db.query('UPDATE users SET notification_prefs = notification_prefs || $2 WHERE id = $1', [req.ctx.userId, b.notification_prefs]);
  });
  res.json({ ok: true });
});

/** Children linked to the parent (only verified links). */
meRouter.get('/children', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT u.id, u.full_name, p.relation, st.student_no, e.section_id, (c.name || ' – ' || s.name) AS section_name
       FROM parent_student_relations p JOIN users u ON u.id = p.student_user_id
       LEFT JOIN students st ON st.user_id = u.id
       LEFT JOIN enrollments e ON e.student_user_id = u.id AND e.status = 'active'
       LEFT JOIN sections s ON s.id = e.section_id LEFT JOIN classes c ON c.id = s.class_id
      WHERE p.parent_user_id = $1 AND p.verified_at IS NOT NULL ORDER BY u.full_name`, [req.ctx.userId])).rows));
});

/** Register a device for push notifications (FCM token). */
meRouter.post('/devices', async (req, res) => {
  const b = parse(z.object({ token: z.string().min(20).max(500), platform: z.enum(['android', 'ios', 'web']) }), req.body);
  await system((db) => db.query(
    `INSERT INTO device_tokens (user_id, institution_id, token, platform) VALUES ($1,$2,$3,$4)
     ON CONFLICT (token) DO UPDATE SET user_id = EXCLUDED.user_id, institution_id = EXCLUDED.institution_id, platform = EXCLUDED.platform`,
    [req.ctx.userId, req.ctx.institutionId, b.token, b.platform]));
  res.json({ ok: true });
});

// ------------------------------------------------------------ institution profile & settings
export const institutionRouter = Router();

institutionRouter.get('/', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT i.*, row_to_json(s) AS settings FROM institutions i JOIN institution_settings s ON s.institution_id = i.id WHERE i.id = $1`,
    [req.ctx.institutionId])).rows[0]));
});

const settingsSchema = z.object({
  timezone: z.string().max(60).optional(),
  default_locale: z.enum(['ar', 'en', 'tr']).optional(),
  absence_lead_days: z.number().int().min(0).max(30).optional(),
  allow_emergency_absence: z.boolean().optional(),
  allow_student_absence_requests: z.boolean().optional(),
  document_required_reasons: z.array(z.enum(['illness', 'doctor_visit', 'family', 'travel', 'official_appointment', 'personal', 'other'])).optional(),
  admin_can_override_decision: z.boolean().optional(),
  notify_parents_on_absence: z.boolean().optional(),
  notify_parents_on_late: z.boolean().optional(),
  allow_self_registration: z.boolean().optional(),
  require_parental_consent_under: z.number().int().min(0).max(21).optional(),
  mandatory_notification_types: z.array(z.string()).optional(),
});
const profileSchema = z.object({
  name: z.string().min(2).optional(), address: z.string().optional(), phone: z.string().optional(),
  email: z.string().email().optional(), city: z.string().optional(), country: z.string().optional(),
  logo_file_id: z.string().uuid().nullable().optional(),
});

institutionRouter.patch('/', requirePerm('institution.settings'), async (req, res) => {
  const { settings = {}, ...profile } = req.body || {};
  const s = parse(settingsSchema, settings);
  const p = parse(profileSchema, profile);
  if (s.timezone) {
    try { new Intl.DateTimeFormat('en', { timeZone: s.timezone }); } catch { throw badRequest('invalid_timezone'); }
  }
  await req.tx(async (db) => {
    const sk = Object.keys(s);
    if (sk.length) await db.query(`UPDATE institution_settings SET ${sk.map((k, n) => `${k} = $${n + 2}`).join(', ')}, updated_at = now() WHERE institution_id = $1`, [req.ctx.institutionId, ...sk.map((k) => s[k])]);
    const pk = Object.keys(p);
    if (pk.length) await db.query(`UPDATE institutions SET ${pk.map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE id = $1`, [req.ctx.institutionId, ...pk.map((k) => p[k])]);
    await audit(db, req.ctx, 'institution.settings_updated', 'institution', req.ctx.institutionId, { settings: s, profile: p });
  });
  res.json({ ok: true });
});
