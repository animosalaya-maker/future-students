import path from 'node:path';
import express from 'express';
import { config } from './config.js';
import { pool, system } from './db.js';
import { HttpError, tooMany } from './lib/errors.js';
import { authenticate, requireInstitution } from './middleware/auth.js';
import { absenceRouter } from './routes/absence.js';
import { assignmentsRouter } from './routes/assignments.js';
import { attendanceRouter } from './routes/attendance.js';
import { authRouter } from './routes/auth.js';
import { announcementsRouter, messagesRouter, notificationsRouter } from './routes/communication.js';
import { examsRouter } from './routes/exams.js';
import { fileDownloadRouter, filesRouter } from './routes/files.js';
import { gradesRouter } from './routes/grades.js';
import { institutionRouter, meRouter } from './routes/me.js';
import { auditRouter, monitoringRouter, reportsRouter } from './routes/monitoring.js';
import { platformRouter } from './routes/platform.js';
import { structureRouter } from './routes/structure.js';
import { schedulingRouter } from './routes/scheduling.js';
import { substitutionsRouter, teacherAbsencesRouter } from './routes/substitutions.js';
import { timetablesRouter } from './routes/timetables.js';
import { parentLinksRouter, teacherAssignmentsRouter, usersRouter } from './routes/users.js';
import { admissionsRouter, publicAdmissionsRouter } from './routes/admissions.js';
import { bookingsRouter } from './routes/bookings.js';
import { feesRouter } from './routes/fees.js';
import { libraryRouter } from './routes/library.js';
import { staffRouter } from './routes/staff.js';
import { transportRouter } from './routes/transport.js';

/** Small in-memory rate limiter (per IP). Put a shared limiter (e.g. at the proxy) in front for multi-instance setups. */
function rateLimit({ windowMs, max }) {
  const hits = new Map();
  setInterval(() => hits.clear(), windowMs).unref();
  return (req, _res, next) => {
    const n = (hits.get(req.ip) || 0) + 1;
    hits.set(req.ip, n);
    if (n > max) throw tooMany();
    next();
  };
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) : 1);

  app.use((req, res, next) => {
    res.setHeader('x-content-type-options', 'nosniff');
    res.setHeader('x-frame-options', 'DENY');
    res.setHeader('referrer-policy', 'no-referrer');
    res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
    if (config.isProd) res.setHeader('strict-transport-security', 'max-age=31536000; includeSubDomains');
    // HTTPS only in production (TLS terminates at the load balancer)
    if (config.isProd && req.headers['x-forwarded-proto'] === 'http') return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    const origin = req.headers.origin;
    if (origin && config.corsOrigins.includes(origin)) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('vary', 'Origin');
      res.setHeader('access-control-allow-headers', 'authorization, content-type, x-institution-id, x-signup-token');
      res.setHeader('access-control-allow-methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  });

  const api = express.Router();
  if (!config.isTest) api.use(rateLimit({ windowMs: 60_000, max: 600 }));
  // per-IP cap on credential endpoints (per-account lockout is separate); token refresh is exempt so a school behind one NAT isn't throttled
  const authLimit = config.isTest ? (_q, _s, n) => n() : rateLimit({ windowMs: 60_000, max: Number(process.env.AUTH_RATE_PER_MIN || 120) });
  api.use('/auth', (req, res, next) => (req.path === '/refresh' ? next() : authLimit(req, res, next)), authRouter);
  api.use('/files', fileDownloadRouter); // signed links, no bearer token

  // client error reports (mobile / dashboard crash reports)
  api.post('/client-errors', async (req, res) => {
    const msg = String(req.body?.message || '').slice(0, 2000);
    if (msg) await system((db) => db.query('INSERT INTO error_reports (source, message, details) VALUES ($1,$2,$3)', [String(req.body?.source || 'client').slice(0, 20), msg, { stack: String(req.body?.stack || '').slice(0, 8000), ua: req.headers['user-agent'] }]));
    res.status(202).json({ ok: true });
  });

  api.use('/public', publicAdmissionsRouter); // anonymous admission form (own per-IP limit)
  api.use(authenticate);
  api.use('/platform', platformRouter);
  api.use('/me', meRouter);
  api.use('/notifications', notificationsRouter);

  const inst = express.Router();
  inst.use(requireInstitution);
  inst.use('/institution', institutionRouter);
  inst.use('/structure', structureRouter);
  inst.use('/users', usersRouter);
  inst.use('/parent-links', parentLinksRouter);
  inst.use('/teacher-assignments', teacherAssignmentsRouter);
  inst.use('/files', filesRouter);
  inst.use('/assignments', assignmentsRouter);
  inst.use('/timetables', timetablesRouter);
  inst.use('/scheduling', schedulingRouter);
  inst.use('/teacher-absences', teacherAbsencesRouter);
  inst.use('/substitutions', substitutionsRouter);
  inst.use('/exams', examsRouter);
  inst.use('/grades', gradesRouter);
  inst.use('/attendance', attendanceRouter);
  inst.use('/absence-requests', absenceRouter);
  inst.use('/monitoring', monitoringRouter);
  inst.use('/reports', reportsRouter);
  inst.use('/audit', auditRouter);
  inst.use('/announcements', announcementsRouter);
  inst.use('/messages', messagesRouter);
  inst.use('/fees', feesRouter);
  inst.use('/transport', transportRouter);
  inst.use('/library', libraryRouter);
  inst.use('/admissions', admissionsRouter);
  inst.use('/staff', staffRouter);
  inst.use('/bookings', bookingsRouter);
  api.use(inst);

  app.use('/api', api);

  // web dashboard (static single-page app)
  const dashDir = path.resolve(new URL('../../dashboard', import.meta.url).pathname);
  app.use('/dashboard', express.static(dashDir, { index: 'index.html', maxAge: config.isProd ? '1h' : 0 }));
  // the app (parents, students, teachers) in the browser, installable on phones. Every file is revalidated on
  // each visit (cheap 304s), so a new deployment reaches everyone immediately; build.json tells open apps to reload.
  const webAppDir = process.env.WEB_APP_DIR || path.resolve(new URL('../../mobile/build/web', import.meta.url).pathname);
  app.get('/app', (req, res, next) => (req.originalUrl === '/app' ? res.redirect(301, '/app/') : next()));
  app.use('/app', express.static(webAppDir, {
    index: 'index.html',
    setHeaders: (res) => res.setHeader('cache-control', 'no-cache'),
  }));
  app.get('/', (_req, res) => res.redirect('/dashboard/'));

  app.use((req, _res, next) => next(new HttpError(404, 'not_found', `No route ${req.method} ${req.path}`)));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err.type === 'entity.parse.failed') err = new HttpError(400, 'invalid_json');
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') err = new HttpError(400, 'too_many_files', 'Too many files in one upload');
    if (err.code === 'LIMIT_FILE_SIZE') err = new HttpError(413, 'file_too_large', `Max ${config.maxUploadBytes / 1024 / 1024} MB`);
    if (err.code === '23505') err = new HttpError(409, 'duplicate', 'Record already exists');
    if (err.code === '23503') err = new HttpError(400, 'invalid_reference', 'Referenced record does not exist');
    if (err.code === '22P02') err = new HttpError(400, 'invalid_input');
    if (err.code === '42501') err = new HttpError(403, 'forbidden', 'Not allowed');
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    }
    console.error(err);
    system((db) => db.query('INSERT INTO error_reports (institution_id, user_id, source, message, details) VALUES ($1,$2,$3,$4,$5)',
      [req.ctx?.institutionId || null, req.ctx?.userId || null, 'api', String(err.message).slice(0, 2000), { path: req.path, method: req.method, stack: err.stack?.slice(0, 8000) }])).catch(() => {});
    res.status(500).json({ error: { code: 'internal_error', message: 'Something went wrong. The team has been notified.' } });
  });
  return app;
}
