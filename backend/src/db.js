import pg from 'pg';
import { config } from './config.js';

// keep DATE columns as 'YYYY-MM-DD' strings (no timezone shifting)
pg.types.setTypeParser(1082, (v) => v);
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v))); // numeric -> number
pg.types.setTypeParser(20, (v) => Number(v)); // bigint -> number

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: Number(process.env.DB_POOL_MAX || 20) });

/**
 * Run fn inside a transaction scoped to one institution.
 * scope: { institutionId?: string, userId?: string, bypass?: boolean }
 * Postgres Row Level Security guarantees queries only see rows of scope.institutionId,
 * even if application code forgets a WHERE clause.
 * Callbacks registered with client.afterCommit(cb) run only after a successful commit.
 */
export async function withTx(scope, fn) {
  const client = await pool.connect();
  const after = [];
  client.afterCommit = (cb) => after.push(cb);
  try {
    await client.query('BEGIN');
    await client.query(
      "SELECT set_config('app.institution_id', $1, true), set_config('app.bypass_rls', $2, true), set_config('app.user_id', $3, true)",
      [scope?.institutionId || '', scope?.bypass ? 'on' : 'off', scope?.userId || ''],
    );
    const result = await fn(client);
    await client.query('COMMIT');
    for (const cb of after) {
      Promise.resolve().then(cb).catch((e) => console.error('afterCommit failed', e));
    }
    return result;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.afterCommit = undefined;
    client.release();
  }
}

/** Platform-level transaction (bypasses tenant isolation). Use only for auth and super-admin code. */
export const system = (fn) => withTx({ bypass: true }, fn);
