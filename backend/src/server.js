import { createApp } from './app.js';
import { config } from './config.js';
import { pool } from './db.js';
import { startScheduler } from './scheduler.js';
import { migrate } from '../scripts/migrate.js';

if (process.env.SKIP_MIGRATE !== 'true') await migrate();

// Institution isolation relies on row-level security; superusers and BYPASSRLS roles skip it.
const role = (await pool.query('SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user')).rows[0];
if (role.rolsuper || role.rolbypassrls) {
  const msg = 'DATABASE_URL uses a superuser / BYPASSRLS role: institution data isolation would be bypassed. Use a normal role.';
  if (config.isProd) throw new Error(msg);
  console.warn(`WARNING: ${msg}`);
}
const app = createApp();
const server = app.listen(config.port, () => console.log(`edu-platform API listening on :${config.port}`));
if (config.schedulerEnabled) startScheduler();

const shutdown = () => {
  server.close(() => pool.end().then(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
