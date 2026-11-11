import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { randomToken, sha256 } from './password.js';
import { tooMany } from './errors.js';

export async function loadRoles(db, userId) {
  const { rows } = await db.query('SELECT role FROM user_roles WHERE user_id = $1 ORDER BY role', [userId]);
  return rows.map((r) => r.role);
}

/** Create a server-side session and return access + refresh tokens. db must be a system (bypass) client. */
export async function issueSession(db, user, { ip, userAgent }) {
  const roles = await loadRoles(db, user.id);
  const refresh = randomToken(48);
  const { rows } = await db.query(
    `INSERT INTO sessions (user_id, refresh_hash, ip, user_agent, expires_at)
     VALUES ($1,$2,$3,$4, now() + make_interval(days => $5)) RETURNING id`,
    [user.id, sha256(refresh), ip, userAgent?.slice(0, 300), config.refreshTokenDays],
  );
  await db.query('UPDATE users SET last_login_at = now(), last_active_at = now() WHERE id = $1', [user.id]);
  const access = jwt.sign(
    { sub: user.id, inst: user.institution_id, sid: rows[0].id, roles },
    config.jwtSecret,
    { expiresIn: config.accessTokenTtl, issuer: 'edu-platform' },
  );
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: 'Bearer',
    user: publicUser(user, roles),
  };
}

export function publicUser(u, roles) {
  return {
    id: u.id,
    institution_id: u.institution_id,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone,
    locale: u.locale,
    status: u.status,
    must_change_password: u.must_change_password,
    roles,
  };
}

/** Brute-force protection: too many recent failures for this identifier or IP -> 429. */
export async function checkLoginThrottle(db, identifier, ip) {
  const { rows } = await db.query(
    `SELECT
       count(*) FILTER (WHERE identifier = $1) AS by_id,
       count(*) FILTER (WHERE ip = $2) AS by_ip
     FROM login_attempts
     WHERE success = false AND created_at > now() - make_interval(mins => $3)
       AND (identifier = $1 OR ip = $2)`,
    [identifier, ip, config.login.windowMinutes],
  );
  const { by_id, by_ip } = rows[0];
  if (by_id >= config.login.maxFailures || by_ip >= config.login.maxFailures * 4) {
    throw tooMany('login_locked', `Too many failed attempts. Try again in ${config.login.windowMinutes} minutes.`);
  }
}

export async function recordLoginAttempt(db, identifier, ip, success) {
  await db.query('INSERT INTO login_attempts (identifier, ip, success) VALUES ($1,$2,$3)', [identifier, ip, success]);
  if (success) {
    await db.query('DELETE FROM login_attempts WHERE identifier = $1 AND success = false', [identifier]);
  }
}
