import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify, usersWithRoles } from '../lib/notify.js';
import { ADMIN_ROLES } from '../lib/rbac.js';
import { dateStr, parse, timeStr, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';
import { instSettings, todayOf } from './fees.js';

export const bookingsRouter = Router();

const canManage = (ctx) => ctx.perms.has('bookings.manage');
const ACTIVE = ['pending', 'approved'];
const hhmm = (t) => String(t).slice(0, 5);

// ------------------------------------------------------------ settings
bookingsRouter.get('/settings', async (req, res) => {
  res.json(await req.tx(async (db) => ({ bookings_need_approval: (await instSettings(db)).bookings_need_approval })));
});
bookingsRouter.patch('/settings', requirePerm('institution.settings'), async (req, res) => {
  const b = parse(z.object({ bookings_need_approval: z.boolean() }), req.body);
  res.json(await req.tx(async (db) => {
    const s = (await db.query('UPDATE institution_settings SET bookings_need_approval = $1, updated_at = now() RETURNING bookings_need_approval', [b.bookings_need_approval])).rows[0];
    await audit(db, req.ctx, 'bookings.settings_updated', 'institution', req.ctx.institutionId, b);
    return s;
  }));
});

// ------------------------------------------------------------ conflicts & availability
/** Other active bookings of the room that overlap [start, end) on that date. */
async function bookingConflicts(db, roomId, date, start, end, { excludeId = null, statuses = ACTIVE } = {}) {
  return (await db.query(
    `SELECT b.id, b.starts_at, b.ends_at, b.status, b.purpose, u.full_name AS booked_by_name FROM room_bookings b JOIN users u ON u.id = b.booked_by
      WHERE b.room_id = $1 AND b.booking_date = $2 AND b.status = ANY($5) AND b.starts_at < $4::time AND b.ends_at > $3::time
        AND ($6::uuid IS NULL OR b.id <> $6) ORDER BY b.starts_at`,
    [roomId, date, start, end, statuses, excludeId])).rows;
}
/** Regular lessons in the room that day (weekly timetable or a one-off change for the date). */
async function timetableConflicts(db, roomId, date, start, end) {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  return (await db.query(
    `SELECT p.id, p.starts_at, p.ends_at, s.name AS subject_name FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
       JOIN subjects s ON s.id = p.subject_id
      WHERE p.room_id = $1 AND (p.specific_date = $2 OR (p.specific_date IS NULL AND p.day_of_week = $3))
        AND p.starts_at < $5::time AND p.ends_at > $4::time ORDER BY p.starts_at`,
    [roomId, date, dow, start, end])).rows;
}
async function assertFree(db, roomId, date, start, end, opts) {
  const c = await bookingConflicts(db, roomId, date, start, end, opts);
  if (c.length) {
    throw conflict('booking_conflict', 'The room is already booked at this time',
      { conflicts: c.map((x) => ({ id: x.id, starts_at: hhmm(x.starts_at), ends_at: hhmm(x.ends_at), status: x.status, booked_by_name: x.booked_by_name })) });
  }
  const t = await timetableConflicts(db, roomId, date, start, end);
  if (t.length) {
    throw conflict('room_in_use_by_timetable', 'A timetable lesson uses the room at this time',
      { lessons: t.map((x) => ({ starts_at: hhmm(x.starts_at), ends_at: hhmm(x.ends_at), subject_name: x.subject_name })) });
  }
}

bookingsRouter.get('/availability', requirePerm('bookings.create', 'bookings.manage'), async (req, res) => {
  const f = parse(z.object({ date: dateStr, room_id: uuid.optional(), kind: z.enum(['classroom', 'hall', 'lab', 'other']).optional() }), req.query);
  const out = await req.tx(async (db) => {
    const rooms = (await db.query(
      'SELECT id, name, kind, capacity FROM rooms WHERE ($1::uuid IS NULL OR id = $1) AND ($2::text IS NULL OR kind = $2) ORDER BY kind, name',
      [f.room_id || null, f.kind || null])).rows;
    for (const r of rooms) {
      const bookings = await bookingConflicts(db, r.id, f.date, '00:00', '23:59:59');
      const lessons = await timetableConflicts(db, r.id, f.date, '00:00', '23:59:59');
      r.busy = [
        ...bookings.map((b) => ({ source: 'booking', id: b.id, starts_at: hhmm(b.starts_at), ends_at: hhmm(b.ends_at), status: b.status, purpose: b.purpose, booked_by_name: b.booked_by_name })),
        ...lessons.map((l) => ({ source: 'timetable', starts_at: hhmm(l.starts_at), ends_at: hhmm(l.ends_at), subject_name: l.subject_name })),
      ].sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    }
    return { date: f.date, rooms };
  });
  res.json(out);
});

// ------------------------------------------------------------ bookings
const BOOKING_SQL = `
  SELECT b.*, r.name AS room_name, r.kind AS room_kind, u.full_name AS booked_by_name, d.full_name AS decided_by_name
    FROM room_bookings b JOIN rooms r ON r.id = b.room_id JOIN users u ON u.id = b.booked_by LEFT JOIN users d ON d.id = b.decided_by`;

bookingsRouter.get('/', requirePerm('bookings.create', 'bookings.manage'), async (req, res) => {
  const f = parse(z.object({ date: dateStr.optional(), from: dateStr.optional(), to: dateStr.optional(), room_id: uuid.optional(),
    status: z.string().max(100).optional(), mine: z.enum(['true', 'false']).optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `${BOOKING_SQL} WHERE ($1::date IS NULL OR b.booking_date = $1) AND ($2::date IS NULL OR b.booking_date >= $2) AND ($3::date IS NULL OR b.booking_date <= $3)
        AND ($4::uuid IS NULL OR b.room_id = $4) AND ($5::text[] IS NULL OR b.status = ANY($5)) AND (NOT $6 OR b.booked_by = $7)
      ORDER BY b.booking_date, b.starts_at LIMIT 1000`,
    [f.date || null, f.from || null, f.to || null, f.room_id || null, f.status ? f.status.split(',') : null, f.mine === 'true', req.ctx.userId])).rows));
});

bookingsRouter.get('/:id', requirePerm('bookings.create', 'bookings.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx(async (db) => {
    const b = (await db.query(`${BOOKING_SQL} WHERE b.id = $1`, [id])).rows[0];
    if (!b) throw notFound();
    return b;
  }));
});

bookingsRouter.post('/', requirePerm('bookings.create', 'bookings.manage'), async (req, res) => {
  const b = parse(z.object({ room_id: uuid, date: dateStr, starts_at: timeStr, ends_at: timeStr, purpose: z.string().min(2).max(500) })
    , req.body);
  if (b.ends_at <= b.starts_at) throw badRequest('ends_before_start', 'ends_at must be after starts_at');
  const out = await req.tx(async (db) => {
    // lock the room so two people can't book the same slot at the same moment
    const room = (await db.query('SELECT * FROM rooms WHERE id = $1 FOR UPDATE', [b.room_id])).rows[0];
    if (!room) throw badRequest('invalid_room');
    if (b.date < (await todayOf(db))) throw badRequest('date_in_past');
    await assertFree(db, b.room_id, b.date, b.starts_at, b.ends_at);
    const s = await instSettings(db);
    const status = s.bookings_need_approval && !canManage(req.ctx) ? 'pending' : 'approved';
    const row = (await db.query(
      `INSERT INTO room_bookings (institution_id, room_id, booked_by, booking_date, starts_at, ends_at, purpose, status, decided_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8, CASE WHEN $8 = 'approved' THEN now() END) RETURNING id`,
      [req.ctx.institutionId, b.room_id, req.ctx.userId, b.date, b.starts_at, b.ends_at, b.purpose, status])).rows[0];
    if (status === 'pending') {
      await notify(db, req.ctx.institutionId, (await usersWithRoles(db, [...ADMIN_ROLES, 'staff'])).filter((u) => u !== req.ctx.userId), {
        type: 'booking_requested', title: 'طلب حجز قاعة', body: `${room.name} – ${b.date} ${b.starts_at}–${b.ends_at} – ${req.ctx.name}: ${b.purpose}`,
        data: { booking_id: row.id, room_id: room.id, date: b.date },
      });
    }
    await audit(db, req.ctx, 'bookings.created', 'room_booking', row.id, { room: room.name, date: b.date, starts_at: b.starts_at, ends_at: b.ends_at, status });
    return (await db.query(`${BOOKING_SQL} WHERE b.id = $1`, [row.id])).rows[0];
  });
  res.status(201).json(out);
});

async function decide(req, action) {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ note: action === 'reject' ? z.string().min(2).max(1000) : z.string().max(1000).optional() }), req.body);
  return req.tx(async (db) => {
    const cur = (await db.query('SELECT * FROM room_bookings WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!cur) throw notFound();
    if (action === 'cancel') {
      if (cur.booked_by !== req.ctx.userId && !canManage(req.ctx)) throw notFound();
      if (!ACTIVE.includes(cur.status)) throw conflict('already_closed', `This booking is ${cur.status}`);
    } else {
      if (!canManage(req.ctx)) throw forbidden('missing_permission');
      if (cur.status !== 'pending') throw conflict('already_decided', `This booking is ${cur.status}`);
    }
    if (action === 'approve') {
      await db.query('SELECT 1 FROM rooms WHERE id = $1 FOR UPDATE', [cur.room_id]);
      await assertFree(db, cur.room_id, cur.booking_date, cur.starts_at, cur.ends_at, { excludeId: id, statuses: ['approved'] });
    }
    const status = { approve: 'approved', reject: 'rejected', cancel: 'cancelled' }[action];
    await db.query('UPDATE room_bookings SET status = $2, decided_by = $3, decided_at = now(), decision_note = coalesce($4, decision_note) WHERE id = $1',
      [id, status, req.ctx.userId, b.note || null]);
    const room = (await db.query('SELECT name FROM rooms WHERE id = $1', [cur.room_id])).rows[0];
    if (cur.booked_by !== req.ctx.userId) {
      await notify(db, req.ctx.institutionId, [cur.booked_by], {
        type: 'booking_decided',
        title: { approved: 'تمت الموافقة على حجز القاعة', rejected: 'تم رفض حجز القاعة', cancelled: 'تم إلغاء حجز القاعة' }[status],
        body: `${room.name} – ${cur.booking_date} ${hhmm(cur.starts_at)}–${hhmm(cur.ends_at)}${b.note ? ` – ${b.note}` : ''}`,
        data: { booking_id: id, status },
      });
    }
    await audit(db, req.ctx, `bookings.${status}`, 'room_booking', id, { note: b.note, room: room.name, date: cur.booking_date });
    return (await db.query(`${BOOKING_SQL} WHERE b.id = $1`, [id])).rows[0];
  });
}
bookingsRouter.post('/:id/approve', requirePerm('bookings.manage'), async (req, res) => res.json(await decide(req, 'approve')));
bookingsRouter.post('/:id/reject', requirePerm('bookings.manage'), async (req, res) => res.json(await decide(req, 'reject')));
bookingsRouter.post('/:id/cancel', requirePerm('bookings.create', 'bookings.manage'), async (req, res) => res.json(await decide(req, 'cancel')));
