// Production entry point for hosts whose DATABASE_URL is a superuser (Railway, Render, ...).
// 1) bootstrap with the admin URL, 2) start the API as the restricted app role.
// Without APP_DB_PASSWORD it simply starts the API with DATABASE_URL (which must then be a normal role).
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const env = { ...process.env };

if (env.APP_DB_PASSWORD) {
  execFileSync(process.execPath, [here('./bootstrap-admin.js')], { stdio: 'inherit', env });
  const url = new URL(env.DATABASE_URL);
  url.username = env.APP_DB_ROLE || 'edu_app';
  url.password = env.APP_DB_PASSWORD;
  env.DATABASE_URL = url.toString();
  env.SKIP_MIGRATE = 'true'; // already migrated by the admin step
}

const child = spawn(process.execPath, [here('../src/server.js')], { stdio: 'inherit', env });
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => child.kill(sig));
child.on('exit', (code) => process.exit(code ?? 1));
