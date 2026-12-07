import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf } from '../lib/notify.js';
import { isVerifiedParentOf } from '../lib/scope.js';
import { dateStr, parse, phone, timeStr, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';
import { assertInTenant, todayOf } from './fees.js';

export const transportRouter = Router();

const canManage = (ctx) => ctx.perms.has('transport.manage');

// ------------------------------------------------------------ buses
const busSchema = z.object({
  name: z.string().min(1).max(100),
  plate: z.string().min(2).max(30),
  capacity: z.number().int().min(1).max(200),
  driver_name: z.string().max(150).nullable().optional(),
  driver_phone: phone.nullable().optional(),
  escort_user_id: uuid.nullable().optional(),
  escort_name: z.string().max(150).nullable().optional(),
  is_active: z.boolean().optional(),
});

async function assertEscort(db, userId) {
  if (!userId) return;
  const r = await db.query("SELECT 1 FROM users u JOIN user_roles r ON r.user_id = u.id WHERE u.id = $1 AND r.role NOT IN ('student','parent') AND u.status = 'active'", [userId]);
  if (!r.rows.length) throw badRequest('invalid_escort', 'The escort must be an active staff member of the institution');
}

transportRouter.get('/buses', requirePerm('transport.manage'), async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT b.*, eu.full_name AS escort_user_name,
            (SELECT count(*)::int FROM transport_assignments a JOIN bus_routes r ON r.id = a.route_id WHERE r.bus_id = b.id AND a.is_active) AS riders
       FROM buses b LEFT JOIN users eu ON eu.id = b.escort_user_id ORDER BY b.is_active DESC, b.name`)).rows));
});

transportRouter.post('/buses', requirePerm('transport.manage'), async (req, res) => {
  const b = parse(busSchema, req.body);
  const out = await req.tx(async (db) => {
    await assertEscort(db, b.escort_user_id);
    const bus = (await db.query(
      `INSERT INTO buses (institution_id, name, plate, capacity, driver_name, driver_phone, escort_user_id, escort_name)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [req.ctx.institutionId, b.name, b.plate.trim().toUpperCase(), b.capacity, b.driver_name || null, b.driver_phone || null, b.escort_user_id || null, b.escort_name || null])).rows[0];
    await audit(db, req.ctx, 'transport.bus_created', 'bus', bus.id, { name: b.name, plate: bus.plate, capacity: b.capacity });
    return bus;
  });
  res.status(201).json(out);
});

transportRouter.patch('/buses/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(busSchema.partial(), req.body);
  const out = await req.tx(async (db) => {
    const cur = (await db.query('SELECT * FROM buses WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!cur) throw notFound();
    await assertEscort(db, b.escort_user_id);
    if (b.capacity !== undefined) {
      const riders = (await db.query('SELECT count(*)::int AS n FROM transport_assignments a JOIN bus_routes r ON r.id = a.route_id WHERE r.bus_id = $1 AND a.is_active', [id])).rows[0].n;
      if (b.capacity < riders) throw conflict('capacity_below_riders', `${riders} students already ride this bus`, { riders });
    }
    const next = { ...cur, ...b, plate: b.plate ? b.plate.trim().toUpperCase() : cur.plate };
    const bus = (await db.query(
      `UPDATE buses SET name = $2, plate = $3, capacity = $4, driver_name = $5, driver_phone = $6, escort_user_id = $7, escort_name = $8, is_active = $9
        WHERE id = $1 RETURNING *`,
      [id, next.name, next.plate, next.capacity, next.driver_name, next.driver_phone, next.escort_user_id, next.escort_name, next.is_active])).rows[0];
    await audit(db, req.ctx, 'transport.bus_updated', 'bus', id, b);
    return bus;
  });
  res.json(out);
});

transportRouter.delete('/buses/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query('DELETE FROM buses WHERE id = $1 RETURNING plate', [id]);
    if (!r.rows.length) throw notFound();
    await audit(db, req.ctx, 'transport.bus_deleted', 'bus', id, { plate: r.rows[0].plate });
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ routes & stops
async function routeDetail(db, id, { withStudents = true } = {}) {
  const r = (await db.query(
    `SELECT r.*, b.name AS bus_name, b.plate, b.capacity, b.driver_name, b.driver_phone, b.escort_name, eu.full_name AS escort_user_name
       FROM bus_routes r LEFT JOIN buses b ON b.id = r.bus_id LEFT JOIN users eu ON eu.id = b.escort_user_id WHERE r.id = $1`, [id])).rows[0];
  if (!r) throw notFound();
  r.stops = (await db.query('SELECT id, seq, name, pickup_time, dropoff_time, lat, lng FROM bus_stops WHERE route_id = $1 ORDER BY seq', [id])).rows;
  if (withStudents) {
    r.students = (await db.query(
      `SELECT a.id AS assignment_id, a.student_user_id, u.full_name, st.student_no, a.stop_id, s.name AS stop_name, s.seq
         FROM transport_assignments a JOIN users u ON u.id = a.student_user_id LEFT JOIN students st ON st.user_id = u.id
         JOIN bus_stops s ON s.id = a.stop_id WHERE a.route_id = $1 AND a.is_active ORDER BY s.seq, u.full_name`, [id])).rows;
  }
  return r;
}

transportRouter.get('/routes', requirePerm('transport.manage'), async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT r.*, b.name AS bus_name, b.plate, b.capacity,
            (SELECT count(*)::int FROM bus_stops s WHERE s.route_id = r.id) AS stops_count,
            (SELECT count(*)::int FROM transport_assignments a WHERE a.route_id = r.id AND a.is_active) AS students_count
       FROM bus_routes r LEFT JOIN buses b ON b.id = r.bus_id ORDER BY r.is_active DESC, r.name`)).rows));
});

transportRouter.get('/routes/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    if (canManage(req.ctx)) return routeDetail(db, id);
    // the bus escort sees the full route; others use /transport/my
    const r = await routeDetail(db, id);
    const bus = r.bus_id ? (await db.query('SELECT escort_user_id FROM buses WHERE id = $1', [r.bus_id])).rows[0] : null;
    if (bus?.escort_user_id !== req.ctx.userId) throw notFound();
    return r;
  });
  res.json(out);
});

const stopSchema = z.object({
  name: z.string().min(1).max(150),
  pickup_time: timeStr.nullable().optional(),
  dropoff_time: timeStr.nullable().optional(),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
});

async function insertStops(db, ctx, routeId, stops, startSeq) {
  for (const [k, s] of stops.entries()) {
    await db.query('INSERT INTO bus_stops (institution_id, route_id, seq, name, pickup_time, dropoff_time, lat, lng) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [ctx.institutionId, routeId, startSeq + k, s.name, s.pickup_time || null, s.dropoff_time || null, s.lat ?? null, s.lng ?? null]);
  }
}

transportRouter.post('/routes', requirePerm('transport.manage'), async (req, res) => {
  const b = parse(z.object({ name: z.string().min(1).max(150), bus_id: uuid.nullable().optional(), notes: z.string().max(1000).optional(), stops: z.array(stopSchema).max(60).default([]) }), req.body);
  const out = await req.tx(async (db) => {
    await assertInTenant(db, 'buses', b.bus_id, 'invalid_bus');
    const r = (await db.query('INSERT INTO bus_routes (institution_id, name, bus_id, notes) VALUES ($1,$2,$3,$4) RETURNING id',
      [req.ctx.institutionId, b.name, b.bus_id || null, b.notes || null])).rows[0];
    await insertStops(db, req.ctx, r.id, b.stops, 1);
    await audit(db, req.ctx, 'transport.route_created', 'bus_route', r.id, { name: b.name, bus_id: b.bus_id, stops: b.stops.length });
    return routeDetail(db, r.id);
  });
  res.status(201).json(out);
});

transportRouter.patch('/routes/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ name: z.string().min(1).max(150).optional(), bus_id: uuid.nullable().optional(), notes: z.string().max(1000).nullable().optional(), is_active: z.boolean().optional() }), req.body);
  const out = await req.tx(async (db) => {
    const cur = (await db.query('SELECT * FROM bus_routes WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!cur) throw notFound();
    if (b.bus_id) {
      const bus = (await db.query('SELECT * FROM buses WHERE id = $1 FOR UPDATE', [b.bus_id])).rows[0];
      if (!bus) throw badRequest('invalid_bus');
      // riders already on the new bus (other routes) + this route's riders must fit
      const n = (await db.query(
        `SELECT count(*)::int AS n FROM transport_assignments a JOIN bus_routes r ON r.id = a.route_id
          WHERE a.is_active AND (r.bus_id = $1 AND r.id <> $2 OR r.id = $2)`, [b.bus_id, id])).rows[0].n;
      if (n > bus.capacity) throw conflict('bus_full', `The bus has ${bus.capacity} seats; ${n} students would ride it`, { capacity: bus.capacity, riders: n });
    }
    const next = { ...cur, ...b };
    await db.query('UPDATE bus_routes SET name = $2, bus_id = $3, notes = $4, is_active = $5 WHERE id = $1', [id, next.name, next.bus_id, next.notes, next.is_active]);
    await audit(db, req.ctx, 'transport.route_updated', 'bus_route', id, b);
    return routeDetail(db, id);
  });
  res.json(out);
});

transportRouter.delete('/routes/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query('DELETE FROM bus_routes WHERE id = $1 RETURNING name', [id]);
    if (!r.rows.length) throw notFound();
    await audit(db, req.ctx, 'transport.route_deleted', 'bus_route', id, { name: r.rows[0].name });
  });
  res.json({ ok: true });
});

/** Add stops at the end of the route (or at `seq`, shifting the following ones). */
transportRouter.post('/routes/:id/stops', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(stopSchema.extend({ seq: z.number().int().min(1).optional() }), req.body);
  const out = await req.tx(async (db) => {
    if (!(await db.query('SELECT 1 FROM bus_routes WHERE id = $1 FOR UPDATE', [id])).rows.length) throw notFound();
    const max = (await db.query('SELECT coalesce(max(seq), 0)::int AS m FROM bus_stops WHERE route_id = $1', [id])).rows[0].m;
    const seq = Math.min(b.seq ?? max + 1, max + 1);
    await db.query('UPDATE bus_stops SET seq = seq + 1 WHERE route_id = $1 AND seq >= $2', [id, seq]);
    await insertStops(db, req.ctx, id, [b], seq);
    await audit(db, req.ctx, 'transport.stop_added', 'bus_route', id, { name: b.name, seq });
    return routeDetail(db, id);
  });
  res.status(201).json(out);
});

transportRouter.patch('/stops/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(stopSchema.partial(), req.body);
  const out = await req.tx(async (db) => {
    const cur = (await db.query('SELECT * FROM bus_stops WHERE id = $1', [id])).rows[0];
    if (!cur) throw notFound();
    const n = { ...cur, ...b };
    await db.query('UPDATE bus_stops SET name = $2, pickup_time = $3, dropoff_time = $4, lat = $5, lng = $6 WHERE id = $1',
      [id, n.name, n.pickup_time, n.dropoff_time, n.lat, n.lng]);
    await audit(db, req.ctx, 'transport.stop_updated', 'bus_stop', id, b);
    return routeDetail(db, cur.route_id);
  });
  res.json(out);
});

transportRouter.delete('/stops/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const cur = (await db.query('SELECT * FROM bus_stops WHERE id = $1', [id])).rows[0];
    if (!cur) throw notFound();
    const used = (await db.query('SELECT count(*)::int AS n FROM transport_assignments WHERE stop_id = $1 AND is_active', [id])).rows[0].n;
    if (used) throw conflict('stop_in_use', `${used} students use this stop`, { students: used });
    await db.query('DELETE FROM transport_assignments WHERE stop_id = $1', [id]); // ended assignments only
    await db.query('DELETE FROM bus_stops WHERE id = $1', [id]);
    await db.query('UPDATE bus_stops SET seq = seq - 1 WHERE route_id = $1 AND seq > $2', [cur.route_id, cur.seq]);
    await audit(db, req.ctx, 'transport.stop_deleted', 'bus_stop', id, { name: cur.name });
    return routeDetail(db, cur.route_id);
  });
  res.json(out);
});

// ------------------------------------------------------------ students on routes
transportRouter.get('/assignments', requirePerm('transport.manage'), async (req, res) => {
  const f = parse(z.object({ route_id: uuid.optional(), student_id: uuid.optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT a.*, u.full_name AS student_name, r.name AS route_name, s.name AS stop_name, s.pickup_time, s.dropoff_time
       FROM transport_assignments a JOIN users u ON u.id = a.student_user_id JOIN bus_routes r ON r.id = a.route_id JOIN bus_stops s ON s.id = a.stop_id
      WHERE a.is_active AND ($1::uuid IS NULL OR a.route_id = $1) AND ($2::uuid IS NULL OR a.student_user_id = $2)
      ORDER BY r.name, s.seq, u.full_name`, [f.route_id || null, f.student_id || null])).rows));
});

/** Put students on a route at a stop. Moves a student who already rides another route. Refuses when the bus is full. */
transportRouter.post('/assignments', requirePerm('transport.manage'), async (req, res) => {
  const b = parse(z.object({ student_ids: z.array(uuid).min(1).max(200), route_id: uuid, stop_id: uuid }), req.body);
  const out = await req.tx(async (db) => {
    const route = (await db.query('SELECT * FROM bus_routes WHERE id = $1', [b.route_id])).rows[0];
    if (!route) throw badRequest('invalid_route');
    if (!route.is_active) throw conflict('route_inactive');
    const stop = (await db.query('SELECT * FROM bus_stops WHERE id = $1 AND route_id = $2', [b.stop_id, b.route_id])).rows[0];
    if (!stop) throw badRequest('stop_not_on_route');
    if (!route.bus_id) throw conflict('route_has_no_bus', 'Assign a bus to the route first');
    const ids = [...new Set(b.student_ids)];
    const found = (await db.query('SELECT user_id FROM students WHERE user_id = ANY($1::uuid[])', [ids])).rows;
    if (found.length !== ids.length) throw badRequest('invalid_students');
    // lock the bus so two concurrent assignments can't both take the last seat
    const bus = (await db.query('SELECT * FROM buses WHERE id = $1 FOR UPDATE', [route.bus_id])).rows[0];
    const riders = (await db.query(
      `SELECT a.student_user_id FROM transport_assignments a JOIN bus_routes r ON r.id = a.route_id WHERE r.bus_id = $1 AND a.is_active`, [bus.id])).rows.map((r) => r.student_user_id);
    const newRiders = ids.filter((s) => !riders.includes(s));
    if (riders.length + newRiders.length > bus.capacity) {
      throw conflict('bus_full', `The bus has ${bus.capacity} seats and ${riders.length} are taken`, { capacity: bus.capacity, riders: riders.length, requested: newRiders.length });
    }
    const out2 = [];
    for (const sid of ids) {
      await db.query('UPDATE transport_assignments SET is_active = false, ended_at = now() WHERE student_user_id = $1 AND is_active', [sid]);
      out2.push((await db.query(
        'INSERT INTO transport_assignments (institution_id, student_user_id, route_id, stop_id, assigned_by) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [req.ctx.institutionId, sid, b.route_id, b.stop_id, req.ctx.userId])).rows[0]);
    }
    await notify(db, req.ctx.institutionId, await parentsOf(db, ids), {
      type: 'bus_assigned', title: 'تم تسجيل ابنك في النقل المدرسي',
      body: `${route.name} – موقف ${stop.name}${stop.pickup_time ? ` – ${String(stop.pickup_time).slice(0, 5)}` : ''}`,
      data: { route_id: route.id, stop_id: stop.id },
    });
    await audit(db, req.ctx, 'transport.students_assigned', 'bus_route', route.id, { student_ids: ids, stop_id: stop.id });
    return out2;
  });
  res.status(201).json(out);
});

transportRouter.delete('/assignments/:id', requirePerm('transport.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query('UPDATE transport_assignments SET is_active = false, ended_at = now() WHERE id = $1 AND is_active RETURNING student_user_id, route_id', [id]);
    if (!r.rows.length) throw notFound();
    await audit(db, req.ctx, 'transport.student_removed', 'transport_assignment', id, r.rows[0]);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ trips (daily runs)
/** transport.manage, or the escort riding this trip's bus. */
async function loadTripForWrite(db, ctx, id) {
  const t = (await db.query('SELECT t.*, b.escort_user_id, r.name AS route_name FROM bus_trips t JOIN bus_routes r ON r.id = t.route_id LEFT JOIN buses b ON b.id = t.bus_id WHERE t.id = $1 FOR UPDATE OF t', [id])).rows[0];
  if (!t) throw notFound();
  if (!canManage(ctx) && t.escort_user_id !== ctx.userId) throw forbidden('not_bus_escort');
  return t;
}
async function routeRiders(db, routeId) {
  return (await db.query('SELECT student_user_id FROM transport_assignments WHERE route_id = $1 AND is_active', [routeId])).rows.map((r) => r.student_user_id);
}
const DIRECTION_AR = { to_school: 'رحلة الذهاب إلى المدرسة', from_school: 'رحلة العودة إلى المنزل' };

async function tripDetail(db, id) {
  const t = (await db.query(
    `SELECT t.*, r.name AS route_name, b.name AS bus_name, b.plate FROM bus_trips t JOIN bus_routes r ON r.id = t.route_id
       LEFT JOIN buses b ON b.id = t.bus_id WHERE t.id = $1`, [id])).rows[0];
  if (!t) throw notFound();
  t.records = (await db.query(
    `SELECT a.student_user_id, u.full_name, s.name AS stop_name, s.seq, rec.status, rec.recorded_at
       FROM transport_assignments a JOIN users u ON u.id = a.student_user_id JOIN bus_stops s ON s.id = a.stop_id
       LEFT JOIN bus_trip_records rec ON rec.trip_id = $1 AND rec.student_user_id = a.student_user_id
      WHERE a.route_id = $2 AND a.is_active ORDER BY s.seq, u.full_name`, [id, t.route_id])).rows;
  t.events = (await db.query('SELECT kind, delay_minutes, message, created_at FROM bus_trip_events WHERE trip_id = $1 ORDER BY created_at', [id])).rows;
  return t;
}

transportRouter.get('/trips', async (req, res) => {
  const f = parse(z.object({ date: dateStr.optional(), route_id: uuid.optional() }), req.query);
  const out = await req.tx(async (db) => {
    const date = f.date || (await todayOf(db));
    const scope = canManage(req.ctx) ? 'true' : 'b.escort_user_id = $3';
    return (await db.query(
      `SELECT t.*, r.name AS route_name, b.plate,
              (SELECT count(*)::int FROM bus_trip_records x WHERE x.trip_id = t.id AND x.status = 'boarded') AS boarded,
              (SELECT count(*)::int FROM bus_trip_records x WHERE x.trip_id = t.id AND x.status = 'absent') AS absent
         FROM bus_trips t JOIN bus_routes r ON r.id = t.route_id LEFT JOIN buses b ON b.id = t.bus_id
        WHERE t.trip_date = $1 AND ($2::uuid IS NULL OR t.route_id = $2) AND ${scope} ORDER BY r.name, t.direction`,
      [date, f.route_id || null, ...(canManage(req.ctx) ? [] : [req.ctx.userId])])).rows;
  });
  res.json(out);
});

transportRouter.get('/trips/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    await loadTripForWrite(db, req.ctx, id).catch((e) => { throw e.status === 403 ? notFound() : e; });
    return tripDetail(db, id);
  });
  res.json(out);
});

/** Start today's trip on a route → parents of the riders are notified. */
transportRouter.post('/trips', async (req, res) => {
  const b = parse(z.object({ route_id: uuid, direction: z.enum(['to_school', 'from_school']), message: z.string().max(300).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const route = (await db.query('SELECT r.*, b.escort_user_id FROM bus_routes r LEFT JOIN buses b ON b.id = r.bus_id WHERE r.id = $1', [b.route_id])).rows[0];
    if (!route) throw notFound('route_not_found');
    if (!canManage(req.ctx) && route.escort_user_id !== req.ctx.userId) throw forbidden('not_bus_escort');
    if (!route.bus_id) throw conflict('route_has_no_bus');
    const today = await todayOf(db);
    const t = (await db.query(
      `INSERT INTO bus_trips (institution_id, route_id, bus_id, trip_date, direction, started_by) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (route_id, trip_date, direction) DO NOTHING RETURNING *`,
      [req.ctx.institutionId, b.route_id, route.bus_id, today, b.direction, req.ctx.userId])).rows[0];
    if (!t) throw conflict('trip_already_started');
    await db.query('INSERT INTO bus_trip_events (institution_id, trip_id, kind, message, created_by) VALUES ($1,$2,$3,$4,$5)',
      [req.ctx.institutionId, t.id, 'started', b.message || null, req.ctx.userId]);
    await notify(db, req.ctx.institutionId, await parentsOf(db, await routeRiders(db, b.route_id)), {
      type: 'bus_trip_started', title: 'انطلق الباص', body: `${route.name} – ${DIRECTION_AR[b.direction]}${b.message ? ` – ${b.message}` : ''}`,
      data: { trip_id: t.id, route_id: route.id, direction: b.direction },
    });
    await audit(db, req.ctx, 'transport.trip_started', 'bus_trip', t.id, { route_id: route.id, direction: b.direction });
    return tripDetail(db, t.id);
  });
  res.status(201).json(out);
});

/** Record who boarded / was absent / was dropped off; each change notifies that student's parents. */
transportRouter.post('/trips/:id/records', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ records: z.array(z.object({ student_user_id: uuid, status: z.enum(['boarded', 'absent', 'dropped_off']) })).min(1).max(200) }), req.body);
  const out = await req.tx(async (db) => {
    const t = await loadTripForWrite(db, req.ctx, id);
    if (t.status !== 'in_progress') throw conflict('trip_not_in_progress');
    const riders = new Set(await routeRiders(db, t.route_id));
    for (const r of b.records) if (!riders.has(r.student_user_id)) throw badRequest('student_not_on_route', r.student_user_id);
    const names = new Map((await db.query('SELECT id, full_name FROM users WHERE id = ANY($1::uuid[])', [b.records.map((r) => r.student_user_id)])).rows.map((u) => [u.id, u.full_name]));
    const TEXT = {
      boarded: ['bus_student_boarded', 'صعد إلى الباص'],
      absent: ['bus_student_absent', 'لم يصعد إلى الباص'],
      dropped_off: ['bus_student_dropped_off', t.direction === 'to_school' ? 'وصل إلى المدرسة' : 'نزل في موقفه'],
    };
    for (const r of b.records) {
      const prev = (await db.query('SELECT status FROM bus_trip_records WHERE trip_id = $1 AND student_user_id = $2', [id, r.student_user_id])).rows[0];
      if (prev?.status === r.status) continue;
      await db.query(
        `INSERT INTO bus_trip_records (institution_id, trip_id, student_user_id, status, recorded_by) VALUES ($1,$2,$3,$4,$5)
         ON CONFLICT (trip_id, student_user_id) DO UPDATE SET status = EXCLUDED.status, recorded_by = EXCLUDED.recorded_by, recorded_at = now()`,
        [req.ctx.institutionId, id, r.student_user_id, r.status, req.ctx.userId]);
      const [type, verb] = TEXT[r.status];
      await notify(db, req.ctx.institutionId, await parentsOf(db, [r.student_user_id]), {
        type, title: `${names.get(r.student_user_id)} ${verb}`, body: `${t.route_name} – ${DIRECTION_AR[t.direction]}`,
        data: { trip_id: id, student_id: r.student_user_id, status: r.status },
      });
    }
    await audit(db, req.ctx, 'transport.trip_records', 'bus_trip', id, { records: b.records });
    return tripDetail(db, id);
  });
  res.json(out);
});

/** Delay or free-text message to all parents on the route. */
transportRouter.post('/trips/:id/events', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ kind: z.enum(['delay', 'message']), delay_minutes: z.number().int().min(1).max(600).optional(), message: z.string().min(2).max(500) }), req.body);
  const out = await req.tx(async (db) => {
    const t = await loadTripForWrite(db, req.ctx, id);
    if (t.status !== 'in_progress') throw conflict('trip_not_in_progress');
    await db.query('INSERT INTO bus_trip_events (institution_id, trip_id, kind, delay_minutes, message, created_by) VALUES ($1,$2,$3,$4,$5,$6)',
      [req.ctx.institutionId, id, b.kind, b.delay_minutes ?? null, b.message, req.ctx.userId]);
    await notify(db, req.ctx.institutionId, await parentsOf(db, await routeRiders(db, t.route_id)), {
      type: b.kind === 'delay' ? 'bus_delay' : 'bus_message',
      title: b.kind === 'delay' ? `تأخر الباص${b.delay_minutes ? ` ${b.delay_minutes} دقيقة` : ''}` : 'رسالة من باص المدرسة',
      body: `${t.route_name}: ${b.message}`,
      data: { trip_id: id, route_id: t.route_id, delay_minutes: b.delay_minutes ?? null },
    });
    await audit(db, req.ctx, `transport.trip_${b.kind}`, 'bus_trip', id, b);
    return tripDetail(db, id);
  });
  res.status(201).json(out);
});

transportRouter.post('/trips/:id/complete', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const t = await loadTripForWrite(db, req.ctx, id);
    if (t.status !== 'in_progress') throw conflict('trip_not_in_progress');
    await db.query("UPDATE bus_trips SET status = 'completed', completed_at = now() WHERE id = $1", [id]);
    await db.query("INSERT INTO bus_trip_events (institution_id, trip_id, kind, created_by) VALUES ($1,$2,'completed',$3)", [req.ctx.institutionId, id, req.ctx.userId]);
    await audit(db, req.ctx, 'transport.trip_completed', 'bus_trip', id, {});
    return tripDetail(db, id);
  });
  res.json(out);
});

// ------------------------------------------------------------ parent / student view
/** The bus, route, stop and times of my children (parent) or myself (student), with today's trips. */
transportRouter.get('/my', async (req, res) => {
  const f = parse(z.object({ student_id: uuid.optional() }), req.query);
  const out = await req.tx(async (db) => {
    let ids;
    if (f.student_id) {
      if (f.student_id !== req.ctx.userId && !(req.ctx.roles.includes('parent') && (await isVerifiedParentOf(db, req.ctx.userId, f.student_id)))) {
        throw forbidden('not_your_child');
      }
      ids = [f.student_id];
    } else {
      ids = (await db.query(
        `SELECT $1::uuid AS id WHERE EXISTS (SELECT 1 FROM students WHERE user_id = $1)
         UNION SELECT student_user_id FROM parent_student_relations WHERE parent_user_id = $1 AND verified_at IS NOT NULL`, [req.ctx.userId])).rows.map((r) => r.id);
    }
    const today = await todayOf(db);
    const result = [];
    for (const sid of ids) {
      const a = (await db.query(
        `SELECT a.route_id, a.stop_id, u.full_name, s.name AS stop_name, s.seq AS stop_seq, s.pickup_time, s.dropoff_time, s.lat, s.lng
           FROM transport_assignments a JOIN users u ON u.id = a.student_user_id JOIN bus_stops s ON s.id = a.stop_id
          WHERE a.student_user_id = $1 AND a.is_active`, [sid])).rows[0];
      const name = a?.full_name || (await db.query('SELECT full_name FROM users WHERE id = $1', [sid])).rows[0]?.full_name;
      if (!a) { result.push({ student_id: sid, full_name: name, route: null }); continue; }
      const route = await routeDetail(db, a.route_id, { withStudents: false });
      const trips = (await db.query(
        `SELECT t.id, t.direction, t.status, t.started_at, t.completed_at, rec.status AS my_status, rec.recorded_at,
                (SELECT coalesce(json_agg(json_build_object('kind', e.kind, 'delay_minutes', e.delay_minutes, 'message', e.message, 'created_at', e.created_at) ORDER BY e.created_at), '[]')
                   FROM bus_trip_events e WHERE e.trip_id = t.id) AS events
           FROM bus_trips t LEFT JOIN bus_trip_records rec ON rec.trip_id = t.id AND rec.student_user_id = $2
          WHERE t.route_id = $1 AND t.trip_date = $3 ORDER BY t.started_at`, [a.route_id, sid, today])).rows;
      result.push({
        student_id: sid, full_name: name,
        route: { id: route.id, name: route.name, stops: route.stops },
        bus: route.bus_id ? { name: route.bus_name, plate: route.plate, driver_name: route.driver_name, driver_phone: route.driver_phone, escort_name: route.escort_name || route.escort_user_name } : null,
        stop: { id: a.stop_id, name: a.stop_name, seq: a.stop_seq, pickup_time: a.pickup_time, dropoff_time: a.dropoff_time, lat: a.lat, lng: a.lng },
        today, trips,
      });
    }
    return result;
  });
  res.json(out);
});
