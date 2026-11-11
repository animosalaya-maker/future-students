// Runs with the database ADMIN connection (DATABASE_URL), e.g. on hosted Postgres that only gives a superuser:
// applies migrations, creates/updates the non-superuser role the API uses (so row-level security applies),
// seeds base data and, if DEMO_DATA=true, the demo school + university.
import pg from 'pg';
import { migrate } from './migrate.js';
import { pool } from '../src/db.js';
import { seedBase, seedDemo } from './seed.js';

export const APP_ROLE = process.env.APP_DB_ROLE || 'edu_app';

const password = process.env.APP_DB_PASSWORD;
if (!password || password.length < 16) throw new Error('APP_DB_PASSWORD (16+ chars) is required');
if (!/^[a-z_][a-z0-9_]{1,30}$/.test(APP_ROLE)) throw new Error('bad APP_DB_ROLE');

await migrate();
const client = await pool.connect();
try {
  const lit = pg.escapeLiteral(password);
  const exists = (await client.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [APP_ROLE])).rows.length;
  await client.query(exists
    ? `ALTER ROLE ${APP_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD ${lit}`
    : `CREATE ROLE ${APP_ROLE} LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB PASSWORD ${lit}`);
  const db = (await client.query('SELECT current_database() AS d')).rows[0].d;
  await client.query(`GRANT CONNECT ON DATABASE "${db}" TO ${APP_ROLE}`);
  await client.query(`GRANT USAGE ON SCHEMA public TO ${APP_ROLE}`);
  await client.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_ROLE}`);
  await client.query(`GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE}`);
  await client.query(`GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO ${APP_ROLE}`);
  // the app role may read the migration list but not change the schema
  await client.query(`REVOKE INSERT, UPDATE, DELETE ON schema_migrations FROM ${APP_ROLE}`);
} finally {
  client.release();
}

await seedBase({ superEmail: process.env.SUPER_ADMIN_EMAIL, superPassword: process.env.SUPER_ADMIN_PASSWORD });
if (process.env.DEMO_DATA === 'true') {
  const accounts = await seedDemo();
  if (accounts.length) console.log(`demo data loaded (${accounts.length} accounts, password: see README)`);
}
await pool.end();
console.log(`bootstrap done; API will connect as ${APP_ROLE}`);
