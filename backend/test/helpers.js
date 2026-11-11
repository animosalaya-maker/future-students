// Test harness: fresh test database (schema dropped and re-migrated), demo data, app on a random port.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || 'postgres://edu:edu@localhost:5432/edu_test';
process.env.SCHEDULER = 'off';
process.env.STORAGE_DIR = new URL('../.test-storage', import.meta.url).pathname;

const { pool, system, withTx } = await import('../src/db.js');
const { migrate } = await import('../scripts/migrate.js');
const { seedBase, seedDemo, DEMO_PASSWORD } = await import('../scripts/seed.js');
const { createApp } = await import('../src/app.js');

export { pool, system, withTx, DEMO_PASSWORD };

let server; let base;

export async function setup() {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate({ log: false });
  await seedBase();
  await seedDemo();
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
  process.env.PUBLIC_BASE_URL = base;
}

export async function teardown() {
  await new Promise((r) => server.close(r));
  await pool.end();
}

export async function request(method, path, { token, body, headers = {}, form } = {}) {
  const h = { ...headers };
  if (token) h.authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { h['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(base + path, { method, headers: h, body: payload });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, body: json, headers: res.headers };
}

const tokens = new Map();
export async function login(email, password = DEMO_PASSWORD, extra = {}) {
  const key = `${email}|${extra.institution_code || ''}`;
  if (tokens.has(key) && password === DEMO_PASSWORD) return tokens.get(key);
  const r = await request('POST', '/api/auth/login', { body: { identifier: email, password, ...extra } });
  if (r.status !== 200) throw new Error(`login ${email} failed: ${r.status} ${JSON.stringify(r.body)}`);
  tokens.set(key, r.body.access_token);
  return r.body.access_token;
}

/** Small client bound to one user. */
export async function as(email, extra) {
  const token = await login(email, DEMO_PASSWORD, extra);
  const c = (method) => (path, body, opts = {}) => request(method, path, { token, body, ...opts });
  return { token, get: c('GET'), post: c('POST'), put: c('PUT'), patch: c('PATCH'), del: c('DELETE') };
}

export async function upload(client, name, mime, buffer, { sensitive = false } = {}) {
  const form = new FormData();
  form.append('files', new Blob([buffer], { type: mime }), name);
  const r = await request('POST', `/api/files${sensitive ? '?sensitive=true' : ''}`, { token: client.token, form });
  if (r.status !== 201) throw new Error(`upload failed ${r.status} ${JSON.stringify(r.body)}`);
  return r.body[0];
}

export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

/** Notifications of a user (latest first). */
export async function notificationsOf(email) {
  const c = await as(email);
  return (await c.get('/api/notifications')).body;
}

/** Date string N days from today in the institution time zone (Asia/Damascus in demo data). */
export async function dateIn(days, tz = 'Asia/Damascus') {
  const { rows } = await pool.query('SELECT ((now() AT TIME ZONE $1)::date + $2::int)::text AS d', [tz, days]);
  return rows[0].d;
}

export async function q(sql, params) {
  return (await system((db) => db.query(sql, params))).rows;
}
