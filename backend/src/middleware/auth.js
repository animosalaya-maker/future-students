import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { system, withTx } from '../db.js';
import { forbidden, unauthorized } from '../lib/errors.js';
import { ADMIN_ROLES, permissionsFor } from '../lib/rbac.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifies the bearer token, checks the server-side session is still valid,
 * the user is active and their institution is active. Builds req.ctx and req.tx.
 */
export async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw unauthorized('missing_token');
  let claims;
  try {
    claims = jwt.verify(token, config.jwtSecret, { issuer: 'edu-platform' });
  } catch {
    throw unauthorized('invalid_token');
  }

  const row = await system(async (db) => {
    const { rows } = await db.query(
      `SELECT u.id, u.full_name, u.status, u.institution_id, u.locale,
              s.revoked_at, s.expires_at, i.is_active AS inst_active, i.subscription_status, i.type AS inst_type
         FROM users u
         JOIN sessions s ON s.id = $2 AND s.user_id = u.id
         LEFT JOIN institutions i ON i.id = u.institution_id
        WHERE u.id = $1`,
      [claims.sub, claims.sid],
    );
    const r = rows[0];
    if (r && r.status === 'active') {
      db.query("UPDATE users SET last_active_at = now() WHERE id = $1 AND (last_active_at IS NULL OR last_active_at < now() - interval '1 minute')", [r.id]).catch(() => {});
    }
    return r;
  });
  if (!row || row.revoked_at || new Date(row.expires_at) < new Date()) throw unauthorized('session_expired');
  if (row.status !== 'active') throw forbidden('account_inactive');

  const roles = claims.roles || [];
  let institutionId = row.institution_id;
  let effectiveRoles = roles;
  let institutionType = row.inst_type;

  if (roles.includes('super_admin')) {
    // Platform admin may act inside one institution for support, by sending X-Institution-Id.
    const target = req.headers['x-institution-id'];
    if (target) {
      if (!UUID_RE.test(target)) throw forbidden('bad_institution_header');
      const inst = await system(async (db) => (await db.query('SELECT id, type FROM institutions WHERE id = $1', [target])).rows[0]);
      if (!inst) throw forbidden('institution_not_found');
      institutionId = inst.id;
      institutionType = inst.type;
      effectiveRoles = ['super_admin', inst.type === 'university' ? 'university_president' : 'school_principal'];
    }
  } else if (!row.inst_active || ['suspended', 'expired'].includes(row.subscription_status)) {
    throw forbidden('institution_suspended');
  }

  req.ctx = {
    userId: row.id,
    name: row.full_name,
    institutionId,
    institutionType,
    roles: effectiveRoles,
    perms: permissionsFor(effectiveRoles),
    isSuper: roles.includes('super_admin'),
    isAdmin: effectiveRoles.some((r) => ADMIN_ROLES.includes(r)),
    locale: row.locale,
    sessionId: claims.sid,
    ip: req.ip,
  };
  // Every tenant query goes through this: RLS restricts it to the user's institution.
  req.tx = (fn) => withTx({ institutionId, userId: row.id }, fn);
  next();
}

/** Allow the request if the user has ANY of the given permissions. */
export const requirePerm = (...perms) => (req, _res, next) => {
  if (!perms.some((p) => req.ctx.perms.has(p))) throw forbidden('missing_permission', `Requires: ${perms.join(' | ')}`);
  next();
};

/** Requires the request to be scoped to an institution (not a bare platform request). */
export const requireInstitution = (req, _res, next) => {
  if (!req.ctx.institutionId) throw forbidden('institution_scope_required', 'Send X-Institution-Id to act inside an institution');
  next();
};
