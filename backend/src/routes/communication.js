import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionStudents, sectionTeachers } from '../lib/notify.js';
import { ADMIN_ROLES, ROLES } from '../lib/rbac.js';
import { teachesSection, visibleSectionIds } from '../lib/scope.js';
import { parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

// ------------------------------------------------------------ announcements
export const announcementsRouter = Router();

announcementsRouter.post('/', requirePerm('announcements.create'), async (req, res) => {
  const b = parse(z.object({
    scope: z.enum(['institution', 'section', 'department']),
    section_id: uuid.optional(),
    department_id: uuid.optional(),
    audience: z.array(z.enum(ROLES)).default([]),
    title: z.string().min(2).max(200),
    body: z.string().min(1).max(10000),
    file_ids: z.array(uuid).max(10).optional(),
  }), req.body);
  const out = await req.tx(async (db) => {
    const staffWide = req.ctx.isAdmin || req.ctx.roles.includes('staff');
    if (b.scope === 'section') {
      if (!b.section_id) throw badRequest('section_id_required');
      if (!staffWide && !(await teachesSection(db, req.ctx.userId, b.section_id))) throw forbidden('not_assigned_to_section');
    } else if (!staffWide) {
      throw forbidden('teachers_can_only_post_to_their_classes');
    }
    if (b.scope === 'department' && !b.department_id) throw badRequest('department_id_required');
    const a = (await db.query(
      `INSERT INTO announcements (institution_id, author_user_id, scope, section_id, department_id, audience, title, body)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [req.ctx.institutionId, req.ctx.userId, b.scope, b.section_id || null, b.department_id || null, b.audience, b.title, b.body])).rows[0];
    if (b.file_ids?.length) {
      const own = await db.query('SELECT id FROM files WHERE id = ANY($1::uuid[]) AND uploaded_by = $2', [b.file_ids, req.ctx.userId]);
      for (const f of own.rows) await db.query('INSERT INTO announcement_attachments (announcement_id, file_id, institution_id) VALUES ($1,$2,$3)', [a.id, f.id, req.ctx.institutionId]);
    }
    // recipients
    let recipients;
    if (b.scope === 'section') {
      const students = await sectionStudents(db, b.section_id);
      recipients = [...students, ...(await parentsOf(db, students)), ...(await sectionTeachers(db, b.section_id))];
    } else if (b.scope === 'department') {
      const students = (await db.query(
        `SELECT e.student_user_id FROM enrollments e JOIN sections s ON s.id = e.section_id JOIN classes c ON c.id = s.class_id
          WHERE c.department_id = $1 AND e.status = 'active'`, [b.department_id])).rows.map((r) => r.student_user_id);
      const teachers = (await db.query(
        `SELECT DISTINCT ta.teacher_user_id FROM teacher_assignments ta JOIN sections s ON s.id = ta.section_id JOIN classes c ON c.id = s.class_id WHERE c.department_id = $1`, [b.department_id])).rows.map((r) => r.teacher_user_id);
      recipients = [...students, ...(await parentsOf(db, students)), ...teachers];
    } else {
      recipients = (await db.query("SELECT id FROM users WHERE status = 'active'")).rows.map((r) => r.id);
    }
    if (b.audience.length) {
      const allowed = new Set((await db.query('SELECT user_id FROM user_roles WHERE role = ANY($1)', [b.audience])).rows.map((r) => r.user_id));
      recipients = recipients.filter((r) => allowed.has(r));
    }
    await notify(db, req.ctx.institutionId, recipients.filter((r) => r !== req.ctx.userId),
      { type: 'announcement', title: b.title, body: b.body.slice(0, 140), data: { announcement_id: a.id } });
    await audit(db, req.ctx, 'announcement.published', 'announcement', a.id, { scope: b.scope, section_id: b.section_id, recipients: recipients.length });
    return a;
  });
  res.status(201).json(out);
});

announcementsRouter.get('/', async (req, res) => {
  const rows = await req.tx(async (db) => {
    const sections = await visibleSectionIds(db, req.ctx);
    const depts = sections ? (await db.query('SELECT DISTINCT c.department_id FROM sections s JOIN classes c ON c.id = s.class_id WHERE s.id = ANY($1) AND c.department_id IS NOT NULL', [sections])).rows.map((r) => r.department_id) : null;
    return (await db.query(
      `SELECT a.*, u.full_name AS author_name, (c.name || ' – ' || s.name) AS section_name,
              array(SELECT jsonb_build_object('id', f.id, 'name', f.original_name, 'mime_type', f.mime_type)
                      FROM announcement_attachments x JOIN files f ON f.id = x.file_id WHERE x.announcement_id = a.id) AS attachments
         FROM announcements a JOIN users u ON u.id = a.author_user_id
         LEFT JOIN sections s ON s.id = a.section_id LEFT JOIN classes c ON c.id = s.class_id
        WHERE ($1::uuid[] IS NULL
               OR (a.scope = 'institution')
               OR (a.scope = 'section' AND a.section_id = ANY($1))
               OR (a.scope = 'department' AND a.department_id = ANY($2)))
          AND (cardinality(a.audience) = 0 OR a.audience && $3 OR a.author_user_id = $4 OR $5)
          AND ($6::uuid IS NULL OR a.section_id = $6)
        ORDER BY a.created_at DESC LIMIT 100`,
      [sections, depts || [], req.ctx.roles, req.ctx.userId, req.ctx.isAdmin, req.query.section_id || null])).rows;
  });
  res.json(rows);
});

announcementsRouter.delete('/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const a = (await db.query('SELECT * FROM announcements WHERE id = $1', [id])).rows[0];
    if (!a) throw notFound();
    if (a.author_user_id !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden();
    await db.query('DELETE FROM announcements WHERE id = $1', [id]);
    await audit(db, req.ctx, 'announcement.deleted', 'announcement', id, { title: a.title });
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ direct messages
export const messagesRouter = Router();

const STAFF = [...ADMIN_ROLES, 'staff', 'supervisor'];
const TEACH = ['teacher', 'professor'];

/**
 * Who may message whom (child protection: students cannot use direct messages at all;
 * parents talk only to the school's staff and to their children's teachers).
 */
export async function canMessage(db, from, toId) {
  if (from.roles.includes('student') && from.roles.length === 1) return false;
  const to = (await db.query("SELECT u.id, u.status, array(SELECT role FROM user_roles WHERE user_id = u.id) AS roles FROM users u WHERE u.id = $1", [toId])).rows[0];
  if (!to || to.status !== 'active' || to.id === from.userId) return false;
  const blocked = await db.query('SELECT 1 FROM user_blocks WHERE blocker_user_id = $1 AND blocked_user_id = $2', [toId, from.userId]);
  if (blocked.rows.length) return false;
  const fromStaff = from.roles.some((r) => STAFF.includes(r));
  const fromTeach = from.roles.some((r) => TEACH.includes(r));
  const toStaff = to.roles.some((r) => STAFF.includes(r));
  const toTeach = to.roles.some((r) => TEACH.includes(r));
  const toParent = to.roles.includes('parent');
  if (to.roles.includes('student') && to.roles.length === 1) return false;
  if (fromStaff) return true;                                  // administration ↔ anyone except students
  if (fromTeach && (toStaff || toTeach)) return true;          // teachers ↔ administration / colleagues
  const teacherParent = async (teacherId, parentId) => (await db.query(
    `SELECT 1 FROM parent_student_relations p JOIN enrollments e ON e.student_user_id = p.student_user_id AND e.status = 'active'
      WHERE p.parent_user_id = $2 AND p.verified_at IS NOT NULL
        AND (e.section_id IN (SELECT section_id FROM teacher_assignments WHERE teacher_user_id = $1)
             OR e.section_id IN (SELECT id FROM sections WHERE homeroom_teacher_id = $1)) LIMIT 1`, [teacherId, parentId])).rows.length > 0;
  if (fromTeach && toParent) return teacherParent(from.userId, toId);
  if (from.roles.includes('parent')) {
    if (toStaff) return true;
    if (toTeach) return teacherParent(toId, from.userId);
  }
  return false;
}

messagesRouter.get('/contacts', requirePerm('messages.send'), async (req, res) => {
  const rows = await req.tx(async (db) => {
    const candidates = (await db.query(
      `SELECT u.id, u.full_name, array(SELECT role FROM user_roles WHERE user_id = u.id) AS roles FROM users u
        WHERE u.status = 'active' AND u.id <> $1 AND NOT EXISTS (SELECT 1 FROM user_roles r WHERE r.user_id = u.id AND r.role = 'student' AND
              NOT EXISTS (SELECT 1 FROM user_roles r2 WHERE r2.user_id = u.id AND r2.role <> 'student'))
        ORDER BY u.full_name LIMIT 2000`, [req.ctx.userId])).rows;
    const out = [];
    for (const c of candidates) if (await canMessage(db, req.ctx, c.id)) out.push(c);
    return out;
  });
  res.json(rows);
});

messagesRouter.get('/conversations', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT DISTINCT ON (other) other AS user_id, u.full_name, m.body AS last_body, m.created_at AS last_at,
            (SELECT count(*) FROM messages x WHERE x.sender_user_id = other AND x.recipient_user_id = $1 AND x.read_at IS NULL AND NOT x.is_hidden)::int AS unread
       FROM (SELECT *, CASE WHEN sender_user_id = $1 THEN recipient_user_id ELSE sender_user_id END AS other
               FROM messages WHERE (sender_user_id = $1 OR recipient_user_id = $1) AND NOT is_hidden) m
       JOIN users u ON u.id = m.other
      ORDER BY other, m.created_at DESC`, [req.ctx.userId])).rows.sort((a, b) => new Date(b.last_at) - new Date(a.last_at))));
});

messagesRouter.get('/with/:userId', async (req, res) => {
  const other = parse(uuid, req.params.userId);
  const rows = await req.tx(async (db) => {
    await db.query('UPDATE messages SET read_at = now() WHERE sender_user_id = $1 AND recipient_user_id = $2 AND read_at IS NULL', [other, req.ctx.userId]);
    return (await db.query(
      `SELECT * FROM messages WHERE ((sender_user_id = $1 AND recipient_user_id = $2) OR (sender_user_id = $2 AND recipient_user_id = $1))
          AND NOT is_hidden ORDER BY created_at DESC LIMIT 200`, [req.ctx.userId, other])).rows.reverse();
  });
  res.json(rows);
});

messagesRouter.post('/', requirePerm('messages.send'), async (req, res) => {
  const b = parse(z.object({ recipient_user_id: uuid, body: z.string().min(1).max(5000), file_id: uuid.optional() }), req.body);
  const out = await req.tx(async (db) => {
    if (!(await canMessage(db, req.ctx, b.recipient_user_id))) throw forbidden('messaging_not_allowed', 'You cannot message this user');
    if (b.file_id) {
      const f = await db.query('SELECT 1 FROM files WHERE id = $1 AND uploaded_by = $2', [b.file_id, req.ctx.userId]);
      if (!f.rows.length) throw badRequest('invalid_file');
    }
    const m = (await db.query(
      'INSERT INTO messages (institution_id, sender_user_id, recipient_user_id, body, file_id) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [req.ctx.institutionId, req.ctx.userId, b.recipient_user_id, b.body, b.file_id || null])).rows[0];
    const type = req.ctx.isAdmin ? 'admin_message' : 'message';
    await notify(db, req.ctx.institutionId, [b.recipient_user_id], { type, title: `رسالة من ${req.ctx.name}`, body: b.body.slice(0, 120), data: { message_id: m.id, from: req.ctx.userId } });
    return m;
  });
  res.status(201).json(out);
});

messagesRouter.post('/:id/report', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const { reason } = parse(z.object({ reason: z.string().min(3).max(1000) }), req.body);
  await req.tx(async (db) => {
    const m = (await db.query('SELECT * FROM messages WHERE id = $1 AND recipient_user_id = $2', [id, req.ctx.userId])).rows[0];
    if (!m) throw notFound();
    await db.query('INSERT INTO message_reports (institution_id, message_id, reporter_user_id, reason) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [req.ctx.institutionId, id, req.ctx.userId, reason]);
    const mods = (await db.query("SELECT DISTINCT user_id FROM user_roles WHERE role = ANY($1)", [ADMIN_ROLES])).rows.map((r) => r.user_id);
    await notify(db, req.ctx.institutionId, mods, { type: 'message_reported', title: 'إبلاغ عن رسالة', body: reason.slice(0, 120), data: { message_id: id } });
    await audit(db, req.ctx, 'message.reported', 'message', id, { reason });
  });
  res.status(201).json({ ok: true });
});

messagesRouter.post('/block/:userId', async (req, res) => {
  const other = parse(uuid, req.params.userId);
  await req.tx((db) => db.query('INSERT INTO user_blocks (institution_id, blocker_user_id, blocked_user_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [req.ctx.institutionId, req.ctx.userId, other]));
  res.json({ ok: true });
});

messagesRouter.get('/reports', requirePerm('messages.moderate'), async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT r.*, m.body, m.created_at AS message_at, s.full_name AS sender_name, m.sender_user_id, rp.full_name AS reporter_name
       FROM message_reports r JOIN messages m ON m.id = r.message_id JOIN users s ON s.id = m.sender_user_id JOIN users rp ON rp.id = r.reporter_user_id
      WHERE ($1::text IS NULL OR r.status = $1) ORDER BY r.created_at DESC`, [req.query.status || null])).rows));
});

messagesRouter.post('/reports/:id/resolve', requirePerm('messages.moderate'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ action: z.enum(['dismiss', 'hide_message', 'hide_and_suspend_sender']) }), req.body);
  await req.tx(async (db) => {
    const r = (await db.query('SELECT r.*, m.sender_user_id FROM message_reports r JOIN messages m ON m.id = r.message_id WHERE r.id = $1', [id])).rows[0];
    if (!r) throw notFound();
    if (b.action !== 'dismiss') await db.query('UPDATE messages SET is_hidden = true WHERE id = $1', [r.message_id]);
    if (b.action === 'hide_and_suspend_sender') {
      await db.query("UPDATE users SET status = 'suspended' WHERE id = $1", [r.sender_user_id]);
      await db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [r.sender_user_id]);
    }
    await db.query("UPDATE message_reports SET status = $2, handled_by = $3, handled_at = now() WHERE id = $1", [id, b.action === 'dismiss' ? 'dismissed' : 'actioned', req.ctx.userId]);
    await audit(db, req.ctx, 'message_report.resolved', 'message_report', id, b);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ notifications inbox
export const notificationsRouter = Router();

notificationsRouter.get('/', async (req, res) => {
  const unreadOnly = req.query.unread === 'true';
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT id, type, title, body, data, read_at, created_at FROM notifications
      WHERE user_id = $1 AND (NOT $2 OR read_at IS NULL) AND ($3::timestamptz IS NULL OR created_at < $3)
      ORDER BY created_at DESC LIMIT 50`, [req.ctx.userId, unreadOnly, req.query.before || null])).rows));
});

notificationsRouter.get('/unread-count', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query('SELECT count(*)::int AS count FROM notifications WHERE user_id = $1 AND read_at IS NULL', [req.ctx.userId])).rows[0]));
});

notificationsRouter.post('/read-all', async (req, res) => {
  await req.tx((db) => db.query('UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [req.ctx.userId]));
  res.json({ ok: true });
});

notificationsRouter.post('/:id/read', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx((db) => db.query('UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2', [id, req.ctx.userId]));
  res.json({ ok: true });
});
