import crypto from 'node:crypto';
import { Router } from 'express';
import { config } from '../config.js';
import { system } from '../db.js';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, tooMany, unauthorized } from '../lib/errors.js';
import { notify, usersWithRoles } from '../lib/notify.js';
import { hashPassword, isStrongPassword, sha256, verifyPassword } from '../lib/password.js';
import { checkLoginThrottle, issueSession, loadRoles, publicUser, recordLoginAttempt } from '../lib/session.js';
import { sendSms } from '../lib/sms.js';
import { parse, phone, z } from '../lib/validate.js';
import { authenticate } from '../middleware/auth.js';

export const authRouter = Router();
const meta = (req) => ({ ip: req.ip, userAgent: req.headers['user-agent'] });

/**
 * Find candidate accounts for an identifier. A person may hold accounts in several institutions;
 * if more than one matches and no institution_code was given, the client must choose.
 */
async function findAccounts(db, column, value, institutionCode) {
  const { rows } = await db.query(
    `SELECT u.*, i.code AS institution_code, i.name AS institution_name, i.is_active AS inst_active
       FROM users u LEFT JOIN institutions i ON i.id = u.institution_id
      WHERE u.${column} = $1 AND ($2::text IS NULL OR i.code = $2 OR (u.institution_id IS NULL AND $2 IS NULL))`,
    [value, institutionCode || null],
  );
  return rows;
}

function pickAccount(rows) {
  if (rows.length > 1) {
    throw Object.assign(conflict('choose_institution', 'Account exists in several institutions'), {
      details: rows.map((r) => ({ code: r.institution_code, name: r.institution_name })),
    });
  }
  return rows[0];
}

function assertCanLogin(user) {
  if (user.status === 'pending') throw forbidden('account_pending_approval', 'Your account is waiting for approval');
  if (user.status !== 'active') throw forbidden('account_inactive');
  if (user.institution_id && !user.inst_active) throw forbidden('institution_suspended');
}

// ------------------------------------------------------------- email/phone + password
authRouter.post('/login', async (req, res) => {
  const body = parse(z.object({
    identifier: z.string().min(3).max(200),
    password: z.string().min(1).max(200),
    institution_code: z.string().max(50).optional(),
  }), req.body);
  const identifier = body.identifier.trim().toLowerCase();
  const column = identifier.includes('@') ? 'email' : 'phone';

  const result = await system(async (db) => {
    await checkLoginThrottle(db, identifier, req.ip);
    const rows = await findAccounts(db, column, identifier, body.institution_code);
    // verify against every candidate so "choose_institution" never leaks account existence without the password
    const matches = [];
    for (const r of rows) if (await verifyPassword(body.password, r.password_hash)) matches.push(r);
    if (!matches.length) {
      await recordLoginAttempt(db, identifier, req.ip, false);
      return { error: unauthorized('invalid_credentials', 'Wrong email/phone or password') };
    }
    const user = pickAccount(matches);
    assertCanLogin(user);
    await recordLoginAttempt(db, identifier, req.ip, true);
    const session = await issueSession(db, user, meta(req));
    await audit(db, { institutionId: user.institution_id, userId: user.id, name: user.full_name, ip: req.ip }, 'auth.login', 'user', user.id, { method: 'password' });
    return session;
  });
  if (result.error) throw result.error; // thrown outside tx so the failed attempt is committed
  res.json(result);
});

// ------------------------------------------------------------- phone OTP
authRouter.post('/otp/request', async (req, res) => {
  const body = parse(z.object({ phone }), req.body);
  const out = await system(async (db) => {
    const recent = await db.query(
      "SELECT count(*)::int AS n FROM otp_codes WHERE phone = $1 AND created_at > now() - interval '10 minutes'",
      [body.phone],
    );
    if (recent.rows[0].n >= 3) throw tooMany('otp_rate_limited', 'Too many codes requested. Wait 10 minutes.');
    const exists = await db.query("SELECT 1 FROM users WHERE phone = $1 AND status <> 'suspended' LIMIT 1", [body.phone]);
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    if (exists.rows.length) {
      await db.query(
        `INSERT INTO otp_codes (phone, code_hash, expires_at) VALUES ($1,$2, now() + make_interval(mins => $3))`,
        [body.phone, sha256(`${body.phone}:${code}`), config.otp.ttlMinutes],
      );
      await sendSms(body.phone, `رمز التحقق: ${code}`);
    }
    // same response whether or not the phone exists (no account enumeration)
    return { sent: true, expires_in_seconds: config.otp.ttlMinutes * 60, ...(config.otp.devEcho && exists.rows.length ? { dev_code: code } : {}) };
  });
  res.json(out);
});

authRouter.post('/otp/verify', async (req, res) => {
  const body = parse(z.object({ phone, code: z.string().regex(/^\d{6}$/), institution_code: z.string().optional() }), req.body);
  const result = await system(async (db) => {
    await checkLoginThrottle(db, body.phone, req.ip);
    const { rows } = await db.query(
      `SELECT * FROM otp_codes WHERE phone = $1 AND consumed_at IS NULL AND expires_at > now()
        ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [body.phone],
    );
    const otp = rows[0];
    const ok = otp && otp.attempts < config.otp.maxAttempts && otp.code_hash === sha256(`${body.phone}:${body.code}`);
    if (!ok) {
      if (otp) await db.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [otp.id]);
      await recordLoginAttempt(db, body.phone, req.ip, false);
      return { error: unauthorized('invalid_code', 'Invalid or expired code') };
    }
    const user = pickAccount(await findAccounts(db, 'phone', body.phone, body.institution_code));
    if (!user) return { error: unauthorized('invalid_code') };
    assertCanLogin(user);
    await db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [otp.id]);
    await recordLoginAttempt(db, body.phone, req.ip, true);
    const session = await issueSession(db, user, meta(req));
    await audit(db, { institutionId: user.institution_id, userId: user.id, name: user.full_name, ip: req.ip }, 'auth.login', 'user', user.id, { method: 'otp' });
    return session;
  });
  if (result.error) throw result.error;
  res.json(result);
});

// ------------------------------------------------------------- Google sign-in
// Verifies a Google ID token (from Google Sign-In / Firebase) and logs in the account linked
// to that Google identity, or the account with the same verified email (linking it on first use).
authRouter.post('/google', async (req, res) => {
  const body = parse(z.object({ id_token: z.string().min(20), institution_code: z.string().optional() }), req.body);
  if (!config.googleClientIds.length) throw badRequest('google_not_configured', 'Set GOOGLE_CLIENT_IDS to enable Google sign-in');
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(body.id_token)}`);
  const info = r.ok ? await r.json() : null;
  if (!info || !config.googleClientIds.includes(info.aud) || info.email_verified !== 'true') throw unauthorized('invalid_google_token');
  const session = await system(async (db) => {
    let rows = await findAccounts(db, 'google_sub', info.sub, body.institution_code);
    if (!rows.length) rows = await findAccounts(db, 'email', info.email.toLowerCase(), body.institution_code);
    const user = pickAccount(rows);
    if (!user) throw unauthorized('no_account', 'No account for this Google user. Ask your institution to create one.');
    assertCanLogin(user);
    if (!user.google_sub) await db.query('UPDATE users SET google_sub = $1 WHERE id = $2', [info.sub, user.id]);
    const s = await issueSession(db, user, meta(req));
    await audit(db, { institutionId: user.institution_id, userId: user.id, name: user.full_name, ip: req.ip }, 'auth.login', 'user', user.id, { method: 'google' });
    return s;
  });
  res.json(session);
});

// ------------------------------------------------------------- refresh / logout (refresh tokens rotate)
authRouter.post('/refresh', async (req, res) => {
  const { refresh_token } = parse(z.object({ refresh_token: z.string().min(20) }), req.body);
  const out = await system(async (db) => {
    const { rows } = await db.query(
      `SELECT s.*, u.status, u.institution_id, i.is_active AS inst_active
         FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN institutions i ON i.id = u.institution_id
        WHERE s.refresh_hash = $1 FOR UPDATE OF s`,
      [sha256(refresh_token)],
    );
    const s = rows[0];
    if (!s) throw unauthorized('invalid_refresh_token');
    if (s.revoked_at) {
      // reuse of a rotated token: assume theft, revoke every session of this user
      await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [s.user_id]);
      return { error: unauthorized('refresh_token_reused') };
    }
    if (new Date(s.expires_at) < new Date()) throw unauthorized('session_expired');
    await db.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [s.id]);
    const user = (await db.query('SELECT u.*, i.is_active AS inst_active FROM users u LEFT JOIN institutions i ON i.id = u.institution_id WHERE u.id = $1', [s.user_id])).rows[0];
    assertCanLogin(user);
    return issueSession(db, user, meta(req));
  });
  if (out.error) throw out.error;
  res.json(out);
});

authRouter.post('/logout', authenticate, async (req, res) => {
  await system((db) => db.query('UPDATE sessions SET revoked_at = now() WHERE id = $1', [req.ctx.sessionId]));
  if (req.body?.device_token) await system((db) => db.query('DELETE FROM device_tokens WHERE token = $1 AND user_id = $2', [req.body.device_token, req.ctx.userId]));
  res.json({ ok: true });
});

authRouter.post('/logout-all', authenticate, async (req, res) => {
  await system((db) => db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [req.ctx.userId]));
  res.json({ ok: true });
});

authRouter.post('/change-password', authenticate, async (req, res) => {
  const body = parse(z.object({ current_password: z.string().optional(), new_password: z.string() }), req.body);
  if (!isStrongPassword(body.new_password)) throw badRequest('weak_password', 'Password must be 8+ characters with letters and numbers');
  await system(async (db) => {
    const u = (await db.query('SELECT * FROM users WHERE id = $1', [req.ctx.userId])).rows[0];
    if (u.password_hash && !(await verifyPassword(body.current_password || '', u.password_hash))) throw unauthorized('wrong_password');
    await db.query('UPDATE users SET password_hash = $1, must_change_password = false WHERE id = $2', [await hashPassword(body.new_password), u.id]);
    await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND id <> $2 AND revoked_at IS NULL', [u.id, req.ctx.sessionId]);
    await audit(db, req.ctx, 'auth.password_changed', 'user', u.id);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------- self registration (needs admin approval)
authRouter.post('/register', async (req, res) => {
  const body = parse(z.object({
    institution_code: z.string().min(2),
    role: z.enum(['parent', 'student', 'teacher', 'professor']),
    full_name: z.string().min(3).max(150),
    email: z.string().email().optional(),
    phone: phone.optional(),
    password: z.string(),
    student_no: z.string().max(50).optional(),
  }).refine((b) => b.email || b.phone, 'email or phone is required'), req.body);
  if (!isStrongPassword(body.password)) throw badRequest('weak_password');

  const out = await system(async (db) => {
    const inst = (await db.query(
      `SELECT i.id, i.type, s.allow_self_registration FROM institutions i
         JOIN institution_settings s ON s.institution_id = i.id WHERE i.code = $1 AND i.is_active`,
      [body.institution_code],
    )).rows[0];
    if (!inst || !inst.allow_self_registration) throw forbidden('registration_closed', 'This institution does not accept self registration');
    const dup = await db.query(
      'SELECT 1 FROM users WHERE institution_id = $1 AND (email = $2 OR phone = $3)',
      [inst.id, body.email?.toLowerCase() || null, body.phone || null],
    );
    if (dup.rows.length) throw conflict('duplicate_account', 'An account with this email or phone already exists');
    const u = (await db.query(
      `INSERT INTO users (institution_id, full_name, email, phone, password_hash, status)
       VALUES ($1,$2,$3,$4,$5,'pending') RETURNING *`,
      [inst.id, body.full_name, body.email?.toLowerCase() || null, body.phone || null, await hashPassword(body.password)],
    )).rows[0];
    await db.query('INSERT INTO user_roles (user_id, role, institution_id) VALUES ($1,$2,$3)', [u.id, body.role, inst.id]);
    if (body.role === 'student') await db.query('INSERT INTO students (user_id, institution_id, student_no) VALUES ($1,$2,$3)', [u.id, inst.id, body.student_no || null]);
    if (body.role === 'parent') await db.query('INSERT INTO parents (user_id, institution_id) VALUES ($1,$2)', [u.id, inst.id]);
    if (body.role === 'teacher' || body.role === 'professor') await db.query('INSERT INTO teachers (user_id, institution_id) VALUES ($1,$2)', [u.id, inst.id]);
    await audit(db, { institutionId: inst.id, userId: u.id, name: u.full_name, ip: req.ip }, 'user.self_registered', 'user', u.id, { role: body.role });
    await db.query("SELECT set_config('app.institution_id', $1, true)", [inst.id]);
    const admins = await usersWithRoles(db, ['school_principal', 'university_president', 'vice_principal', 'staff']);
    await notify(db, inst.id, admins, { type: 'registration_pending', title: 'طلب تسجيل جديد', body: `${u.full_name} طلب إنشاء حساب`, data: { user_id: u.id } });
    return publicUser(u, [body.role]);
  });
  res.status(201).json({ user: out, message: 'Registration received. Waiting for approval.' });
});

export { loadRoles };
