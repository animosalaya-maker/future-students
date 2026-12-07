import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionStudents } from '../lib/notify.js';
import { generateBest, generateTimetable } from '../lib/timetable-engine.js';
import { dateStr, parse, timeStr, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

// Automatic timetables: week settings, bell times, subject plans, teacher constraints, generation runs.
export const schedulingRouter = Router();

const DAY = z.number().int().min(0).max(6);
const addMinutes = (hhmm, m) => {
  const [h, mi] = hhmm.split(':').map(Number);
  const t = h * 60 + mi + m;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(`${s}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

// ------------------------------------------------------------ week settings & bells
schedulingRouter.get('/settings', async (req, res) => {
  res.json(await req.tx(async (db) => {
    const s = (await db.query('SELECT school_days, periods_per_day, substitution_notify_parents, max_substitutions_per_teacher_day FROM institution_settings')).rows[0];
    const bells = (await db.query('SELECT * FROM bell_periods ORDER BY stage_id NULLS FIRST, period_no')).rows;
    return { ...s, bells };
  }));
});

schedulingRouter.put('/settings', requirePerm('timetable.manage'), async (req, res) => {
  const b = parse(z.object({
    school_days: z.array(DAY).min(1).max(7).optional(),
    periods_per_day: z.number().int().min(1).max(14).optional(),
    substitution_notify_parents: z.boolean().optional(),
    max_substitutions_per_teacher_day: z.number().int().min(0).max(10).optional(),
  }), req.body);
  await req.tx(async (db) => {
    const keys = Object.keys(b);
    if (keys.length) await db.query(`UPDATE institution_settings SET ${keys.map((k, n) => `${k} = $${n + 1}`).join(', ')}, updated_at = now()`, keys.map((k) => (k === 'school_days' ? [...new Set(b[k])].sort() : b[k])));
    await audit(db, req.ctx, 'scheduling.settings_updated', 'institution', req.ctx.institutionId, b);
  });
  res.json({ ok: true });
});

/** Replace the bell times (institution default, or for one stage with stage_id). */
schedulingRouter.put('/bells', requirePerm('timetable.manage'), async (req, res) => {
  const b = parse(z.object({
    stage_id: uuid.nullable().optional(),
    periods: z.array(z.object({ period_no: z.number().int().min(1).max(14), starts_at: timeStr, ends_at: timeStr })).max(14),
  }).refine((x) => x.periods.length || x.stage_id, { message: 'the default bell times need at least one period', path: ['periods'] }), req.body);
  // an empty list for a stage removes its own times, so the stage uses the default bell times again
  for (const p of b.periods) if (p.ends_at <= p.starts_at) throw badRequest('ends_before_start', `period ${p.period_no}`);
  const sorted = [...b.periods].sort((x, y) => x.period_no - y.period_no);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].starts_at < sorted[i - 1].ends_at) throw badRequest('bells_overlap', `periods ${sorted[i - 1].period_no} and ${sorted[i].period_no}`);
  await req.tx(async (db) => {
    await db.query('DELETE FROM bell_periods WHERE stage_id IS NOT DISTINCT FROM $1', [b.stage_id || null]);
    for (const p of sorted) {
      await db.query('INSERT INTO bell_periods (institution_id, stage_id, period_no, starts_at, ends_at) VALUES ($1,$2,$3,$4,$5)',
        [req.ctx.institutionId, b.stage_id || null, p.period_no, p.starts_at, p.ends_at]);
    }
    if (!b.stage_id) await db.query('UPDATE institution_settings SET periods_per_day = $1', [sorted.length]);
    await audit(db, req.ctx, 'scheduling.bells_updated', 'stage', b.stage_id || null, { periods: sorted.length });
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ subject plans (weekly hours per class)
schedulingRouter.get('/plans', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT p.*, sb.name AS subject_name, c.name AS class_name, c.level
       FROM class_subject_plans p JOIN subjects sb ON sb.id = p.subject_id JOIN classes c ON c.id = p.class_id
      WHERE ($1::uuid IS NULL OR p.class_id = $1) ORDER BY c.level, c.name, sb.name`, [req.query.class_id || null])).rows));
});

/** Replace the whole plan of one class. */
schedulingRouter.put('/plans/:classId', requirePerm('timetable.manage', 'structure.manage'), async (req, res) => {
  const classId = parse(uuid, req.params.classId);
  const { subjects } = parse(z.object({
    subjects: z.array(z.object({
      subject_id: uuid, periods_per_week: z.number().int().min(1).max(30), max_per_day: z.number().int().min(1).max(8).default(2),
      allow_double: z.boolean().default(false), room_kind: z.enum(['classroom', 'hall', 'lab', 'other']).nullable().optional(), prefer_morning: z.boolean().default(false),
    })).max(40),
  }), req.body);
  const out = await req.tx(async (db) => {
    if (!(await db.query('SELECT 1 FROM classes WHERE id = $1', [classId])).rows.length) throw notFound();
    await db.query('DELETE FROM class_subject_plans WHERE class_id = $1', [classId]);
    for (const s of subjects) {
      await db.query(
        `INSERT INTO class_subject_plans (institution_id, class_id, subject_id, periods_per_week, max_per_day, allow_double, room_kind, prefer_morning)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [req.ctx.institutionId, classId, s.subject_id, s.periods_per_week, s.max_per_day, s.allow_double, s.room_kind || null, s.prefer_morning]);
    }
    const total = subjects.reduce((a, s) => a + s.periods_per_week, 0);
    const st = (await db.query('SELECT cardinality(school_days) AS days, periods_per_day FROM institution_settings')).rows[0];
    await audit(db, req.ctx, 'scheduling.plan_updated', 'class', classId, { subjects: subjects.length, total });
    return { ok: true, total_periods: total, week_capacity: st.days * st.periods_per_day };
  });
  res.json(out);
});

// ------------------------------------------------------------ teacher constraints
schedulingRouter.get('/teachers', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT u.id, u.full_name, te.max_periods_per_week, te.max_periods_per_day, te.work_days,
            coalesce((SELECT json_agg(json_build_object('day_of_week', x.day_of_week, 'period_no', x.period_no, 'note', x.note) ORDER BY x.day_of_week, x.period_no)
                        FROM teacher_unavailability x WHERE x.teacher_user_id = u.id), '[]') AS unavailable,
            (SELECT coalesce(sum(coalesce(ta.periods_per_week, csp.periods_per_week, 0)), 0)::int
               FROM teacher_assignments ta JOIN sections s ON s.id = ta.section_id
               LEFT JOIN class_subject_plans csp ON csp.class_id = s.class_id AND csp.subject_id = ta.subject_id
              WHERE ta.teacher_user_id = u.id) AS planned_load,
            (SELECT count(*) FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
              WHERE p.teacher_user_id = u.id AND p.specific_date IS NULL)::int AS scheduled_load
       FROM users u JOIN teachers te ON te.user_id = u.id
      WHERE u.status = 'active' ORDER BY u.full_name`)).rows));
});

schedulingRouter.put('/teachers/:id', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({
    max_periods_per_week: z.number().int().min(0).max(60).nullable().optional(),
    max_periods_per_day: z.number().int().min(0).max(14).nullable().optional(),
    work_days: z.array(DAY).max(7).nullable().optional(),
    unavailable: z.array(z.object({ day_of_week: DAY, period_no: z.number().int().min(1).max(14).nullable().optional(), note: z.string().max(200).optional() })).max(100).optional(),
  }), req.body);
  await req.tx(async (db) => {
    const t = await db.query('SELECT 1 FROM teachers WHERE user_id = $1', [id]);
    if (!t.rows.length) throw notFound();
    const keys = ['max_periods_per_week', 'max_periods_per_day', 'work_days'].filter((k) => b[k] !== undefined);
    if (keys.length) await db.query(`UPDATE teachers SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE user_id = $1`, [id, ...keys.map((k) => b[k])]);
    if (b.unavailable) {
      await db.query('DELETE FROM teacher_unavailability WHERE teacher_user_id = $1', [id]);
      const seen = new Set();
      for (const u of b.unavailable) {
        const key = `${u.day_of_week}|${u.period_no ?? '*'}`;
        if (seen.has(key)) continue; seen.add(key);
        await db.query('INSERT INTO teacher_unavailability (institution_id, teacher_user_id, day_of_week, period_no, note) VALUES ($1,$2,$3,$4,$5)',
          [req.ctx.institutionId, id, u.day_of_week, u.period_no ?? null, u.note || null]);
      }
    }
    await audit(db, req.ctx, 'scheduling.teacher_constraints', 'user', id, b);
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ build the generator input from the database
async function buildInput(db, { sectionIds, scope, weekStart }) {
  const settings = (await db.query('SELECT school_days, periods_per_day FROM institution_settings')).rows[0];
  const allSections = (await db.query(
    `SELECT s.id, s.class_id, c.stage_id, (c.name || ' – ' || s.name) AS name FROM sections s JOIN classes c ON c.id = s.class_id`)).rows;
  const sections = sectionIds?.length ? allSections.filter((s) => sectionIds.includes(s.id)) : allSections;
  if (!sections.length) throw badRequest('no_sections');
  if (sectionIds?.length && sections.length !== new Set(sectionIds).size) throw notFound('section_not_found');
  const ids = sections.map((s) => s.id);

  const bells = (await db.query('SELECT * FROM bell_periods ORDER BY period_no')).rows;
  const bellsFor = (stageId) => {
    const own = bells.filter((x) => x.stage_id === stageId);
    if (stageId && own.length) return own;
    const def = bells.filter((x) => !x.stage_id);
    if (def.length) return def;
    // no bell times saved: 45-minute periods from 08:00 with 5-minute breaks
    return Array.from({ length: settings.periods_per_day }, (_, i) => ({ period_no: i + 1, starts_at: addMinutes('08:00', i * 50), ends_at: addMinutes('08:00', i * 50 + 45) }));
  };
  const timesBySection = new Map(sections.map((s) => [s.id, bellsFor(s.stage_id)]));

  const assignments = (await db.query(
    `SELECT ta.section_id, ta.subject_id, ta.teacher_user_id, s.class_id,
            coalesce(ta.periods_per_week, p.periods_per_week) AS count, p.max_per_day, p.allow_double, p.room_kind, p.prefer_morning
       FROM teacher_assignments ta JOIN sections s ON s.id = ta.section_id
       LEFT JOIN class_subject_plans p ON p.class_id = s.class_id AND p.subject_id = ta.subject_id
      WHERE ta.section_id = ANY($1)`, [ids])).rows;
  const plans = (await db.query('SELECT * FROM class_subject_plans WHERE class_id = ANY($1)', [sections.map((s) => s.class_id)])).rows;

  const lessons = []; const warnings = [];
  for (const s of sections) {
    const sAssign = assignments.filter((a) => a.section_id === s.id);
    const covered = new Set();
    for (const a of sAssign) {
      covered.add(a.subject_id);
      if (!a.count) { warnings.push({ code: 'no_plan', section_id: s.id, subject_id: a.subject_id }); continue; }
      lessons.push({ section_id: s.id, subject_id: a.subject_id, teacher_id: a.teacher_user_id, count: a.count, max_per_day: a.max_per_day || 2, allow_double: a.allow_double || false, room_kind: a.room_kind || null, prefer_morning: a.prefer_morning || false });
    }
    for (const p of plans.filter((x) => x.class_id === s.class_id && !covered.has(x.subject_id))) {
      lessons.push({ section_id: s.id, subject_id: p.subject_id, teacher_id: null, count: p.periods_per_week, max_per_day: p.max_per_day, allow_double: p.allow_double, room_kind: p.room_kind, prefer_morning: p.prefer_morning });
    }
  }

  const teacherRows = (await db.query('SELECT user_id, max_periods_per_week, max_periods_per_day, work_days FROM teachers')).rows;
  const unav = (await db.query('SELECT * FROM teacher_unavailability')).rows;
  const teachers = {};
  for (const t of teacherRows) {
    teachers[t.user_id] = { work_days: t.work_days, max_day: t.max_periods_per_day, max_week: t.max_periods_per_week,
      unavailable: unav.filter((u) => u.teacher_user_id === t.user_id).map((u) => ({ day: u.day_of_week, period: u.period_no })) };
  }
  const dates = {};
  if (scope === 'week') {
    for (let i = 0; i < 7; i++) { const d = addDays(weekStart, i); dates[new Date(`${d}T12:00:00Z`).getUTCDay()] = d; }
    // teachers absent that week can't be scheduled on those days/periods
    const abs = (await db.query("SELECT * FROM teacher_absences WHERE status = 'active' AND starts_on <= $2 AND ends_on >= $1", [weekStart, addDays(weekStart, 6)])).rows;
    for (const a of abs) {
      teachers[a.teacher_user_id] ||= { unavailable: [] };
      for (const [day, d] of Object.entries(dates)) {
        if (d < a.starts_on || d > a.ends_on) continue;
        if (a.period_nos) for (const p of a.period_nos) teachers[a.teacher_user_id].unavailable.push({ day: +day, period: p });
        else teachers[a.teacher_user_id].unavailable.push({ day: +day, period: null });
      }
    }
  }

  const rooms = {};
  for (const r of (await db.query('SELECT id, kind FROM rooms')).rows) (rooms[r.kind] ||= []).push(r.id);

  // lessons of OTHER classes keep their teachers/rooms busy; locked lessons of these classes stay fixed
  const existing = (await db.query(
    `SELECT p.*, t.section_id FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active WHERE p.specific_date IS NULL`)).rows;
  const busy = []; const fixed = [];
  for (const p of existing) {
    if (ids.includes(p.section_id)) {
      if (p.locked) fixed.push({ section_id: p.section_id, day: p.day_of_week, period: p.period_no, subject_id: p.subject_id, teacher_id: p.teacher_user_id, room_id: p.room_id });
    } else {
      busy.push({ teacher_id: p.teacher_user_id, room_id: p.room_id, day: p.day_of_week, period: p.period_no });
    }
  }
  if (scope === 'week') {
    // a locked lesson can't stay where its teacher is absent that week: it is placed again like the others
    const blocked = (f) => (teachers[f.teacher_id]?.unavailable || []).some((u) => u.day === f.day && (u.period == null || u.period === f.period));
    for (let i = fixed.length - 1; i >= 0; i--) if (fixed[i].teacher_id && blocked(fixed[i])) fixed.splice(i, 1);
  }
  return {
    settings, sections, timesBySection, dates, warnings,
    input: {
      days: settings.school_days, sections: sections.map((s) => ({ id: s.id, periods: timesBySection.get(s.id).length })),
      lessons, teachers, rooms, fixed, busy,
    },
  };
}

async function names(db) {
  const subjects = Object.fromEntries((await db.query('SELECT id, name FROM subjects')).rows.map((r) => [r.id, r.name]));
  const users = Object.fromEntries((await db.query("SELECT u.id, u.full_name FROM users u JOIN teachers t ON t.user_id = u.id")).rows.map((r) => [r.id, r.full_name]));
  const sections = Object.fromEntries((await db.query("SELECT s.id, c.name || ' – ' || s.name AS n FROM sections s JOIN classes c ON c.id = s.class_id")).rows.map((r) => [r.id, r.n]));
  return { subjects, users, sections };
}
function describe(list, n) {
  return list.map((w) => ({ ...w, section_name: n.sections[w.section_id], subject_name: n.subjects[w.subject_id], teacher_name: n.users[w.teacher_id] }));
}

/** Feasibility check without generating (what would block a full timetable). */
schedulingRouter.post('/check', requirePerm('timetable.manage'), async (req, res) => {
  const b = parse(z.object({ section_ids: z.array(uuid).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const built = await buildInput(db, { sectionIds: b.section_ids, scope: 'weekly' });
    const r = generateTimetable({ ...built.input, timeLimitMs: 300 });
    const n = await names(db);
    const demand = {};
    for (const l of built.input.lessons) demand[l.section_id] = (demand[l.section_id] || 0) + l.count;
    return {
      sections: built.sections.map((s) => ({ section_id: s.id, name: s.name, required: demand[s.id] || 0, capacity: built.settings.school_days.length * built.timesBySection.get(s.id).length })),
      warnings: describe([...built.warnings, ...r.warnings], n),
      would_place: r.stats.placed, required: r.stats.required,
    };
  });
  res.json(out);
});

/** Generate a draft timetable (weekly, or a one-off week). Nothing changes until the run is applied. */
schedulingRouter.post('/generate', requirePerm('timetable.manage'), async (req, res) => {
  const b = parse(z.object({
    section_ids: z.array(uuid).max(500).optional(),
    scope: z.enum(['weekly', 'week']).default('weekly'),
    week_start: dateStr.optional(),
    time_limit_ms: z.number().int().min(200).max(20000).default(3000),
    seed: z.number().int().optional(),
  }).refine((x) => x.scope === 'weekly' || x.week_start, { message: 'week_start required for scope week', path: ['week_start'] }), req.body);
  const out = await req.tx(async (db) => {
    const built = await buildInput(db, { sectionIds: b.section_ids, scope: b.scope, weekStart: b.week_start });
    if (!built.input.lessons.length) throw badRequest('nothing_to_schedule', 'Add subject plans or teacher assignments with weekly periods first');
    const r = generateBest({ ...built.input, timeLimitMs: b.time_limit_ms, seed: b.seed ?? 42 });
    const n = await names(db);
    const run = (await db.query(
      `INSERT INTO timetable_runs (institution_id, created_by, scope, week_start, section_ids, stats, unplaced, warnings)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [req.ctx.institutionId, req.ctx.userId, b.scope, b.week_start || null, built.sections.map((s) => s.id), r.stats,
        JSON.stringify(describe(r.unplaced, n)), JSON.stringify(describe([...built.warnings, ...r.warnings], n))])).rows[0];
    for (const p of r.placements) {
      const t = built.timesBySection.get(p.section_id).find((x) => x.period_no === p.period);
      await db.query(
        `INSERT INTO timetable_run_periods (institution_id, run_id, section_id, day_of_week, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at, locked)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [req.ctx.institutionId, run.id, p.section_id, p.day, p.period, p.subject_id, p.teacher_id || null, p.room_id || null, t.starts_at, t.ends_at, Boolean(p.locked)]);
    }
    await audit(db, req.ctx, 'timetable.generated', 'timetable_run', run.id, { scope: b.scope, week_start: b.week_start, sections: built.sections.length, ...r.stats });
    return loadRun(db, run.id);
  });
  res.status(201).json(out);
});

async function loadRun(db, id) {
  const run = (await db.query('SELECT * FROM timetable_runs WHERE id = $1', [id])).rows[0];
  if (!run) throw notFound();
  run.periods = (await db.query(
    `SELECT p.*, sb.name AS subject_name, u.full_name AS teacher_name, r.name AS room_name, (c.name || ' – ' || s.name) AS section_name
       FROM timetable_run_periods p JOIN subjects sb ON sb.id = p.subject_id LEFT JOIN users u ON u.id = p.teacher_user_id
       LEFT JOIN rooms r ON r.id = p.room_id JOIN sections s ON s.id = p.section_id JOIN classes c ON c.id = s.class_id
      WHERE p.run_id = $1 ORDER BY c.level, c.name, s.name, p.day_of_week, p.period_no`, [id])).rows;
  return run;
}

schedulingRouter.get('/runs', requirePerm('timetable.manage'), async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT r.id, r.scope, r.week_start, r.status, r.stats, r.created_at, r.applied_at, cardinality(r.section_ids) AS sections,
            jsonb_array_length(r.unplaced) AS unplaced_count, u.full_name AS created_by_name
       FROM timetable_runs r JOIN users u ON u.id = r.created_by ORDER BY r.created_at DESC LIMIT 50`)).rows));
});

schedulingRouter.get('/runs/:id', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx((db) => loadRun(db, id)));
});

schedulingRouter.post('/runs/:id/discard', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query("UPDATE timetable_runs SET status = 'discarded' WHERE id = $1 AND status = 'draft'", [id]);
    if (!r.rowCount) throw notFound();
    await audit(db, req.ctx, 'timetable.run_discarded', 'timetable_run', id);
  });
  res.json({ ok: true });
});

/** Make a draft the real timetable and notify students, parents and teachers. */
schedulingRouter.post('/runs/:id/apply', requirePerm('timetable.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const run = (await db.query('SELECT * FROM timetable_runs WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!run) throw notFound();
    if (run.status !== 'draft') throw conflict('run_not_draft', `Run is ${run.status}`);
    const periods = (await db.query('SELECT * FROM timetable_run_periods WHERE run_id = $1', [id])).rows;
    const sectionIds = run.section_ids;

    // the timetables of other classes may have changed since the draft was made: re-check teacher/room clashes
    const others = (await db.query(
      `SELECT p.teacher_user_id, p.room_id, p.day_of_week, p.period_no FROM timetable_periods p JOIN timetables t ON t.id = p.timetable_id AND t.is_active
        WHERE p.specific_date IS NULL AND NOT (t.section_id = ANY($1))`, [sectionIds])).rows;
    const taken = new Set();
    for (const o of others) {
      if (o.teacher_user_id) taken.add(`t|${o.teacher_user_id}|${o.day_of_week}|${o.period_no}`);
      if (o.room_id) taken.add(`r|${o.room_id}|${o.day_of_week}|${o.period_no}`);
    }
    if (run.scope === 'weekly' && periods.some((p) => (p.teacher_user_id && taken.has(`t|${p.teacher_user_id}|${p.day_of_week}|${p.period_no}`)) || (p.room_id && taken.has(`r|${p.room_id}|${p.day_of_week}|${p.period_no}`)))) {
      throw conflict('stale_run', 'Other timetables changed since this draft was generated; generate again');
    }

    for (const sid of sectionIds) {
      let tt = (await db.query('SELECT * FROM timetables WHERE section_id = $1 AND is_active', [sid])).rows[0];
      if (!tt) tt = (await db.query('INSERT INTO timetables (institution_id, section_id) VALUES ($1,$2) RETURNING *', [req.ctx.institutionId, sid])).rows[0];
      const mine = periods.filter((p) => p.section_id === sid);
      if (run.scope === 'weekly') {
        await db.query('DELETE FROM timetable_periods WHERE timetable_id = $1 AND specific_date IS NULL AND NOT locked', [tt.id]);
        for (const p of mine.filter((x) => !x.locked)) {
          await db.query(
            `INSERT INTO timetable_periods (institution_id, timetable_id, day_of_week, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [req.ctx.institutionId, tt.id, p.day_of_week, p.period_no, p.subject_id, p.teacher_user_id, p.room_id, p.starts_at, p.ends_at]);
        }
      } else {
        const weekEnd = addDays(run.week_start, 6);
        await db.query('DELETE FROM timetable_periods WHERE timetable_id = $1 AND specific_date BETWEEN $2 AND $3', [tt.id, run.week_start, weekEnd]);
        for (const p of mine) {
          let date = run.week_start;
          for (let i = 0; i < 7; i++) { const d = addDays(run.week_start, i); if (new Date(`${d}T12:00:00Z`).getUTCDay() === p.day_of_week) date = d; }
          await db.query(
            `INSERT INTO timetable_periods (institution_id, timetable_id, specific_date, replaces_day, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at)
             VALUES ($1,$2,$3,true,$4,$5,$6,$7,$8,$9)`,
            [req.ctx.institutionId, tt.id, date, p.period_no, p.subject_id, p.teacher_user_id, p.room_id, p.starts_at, p.ends_at]);
        }
      }
      await db.query('UPDATE timetables SET updated_at = now() WHERE id = $1', [tt.id]);
    }
    await db.query("UPDATE timetable_runs SET status = 'applied', applied_at = now() WHERE id = $1", [id]);
    // other drafts for the same classes are now outdated
    await db.query("UPDATE timetable_runs SET status = 'discarded' WHERE id <> $1 AND status = 'draft' AND section_ids && $2", [id, sectionIds]);

    const students = [];
    for (const sid of sectionIds) students.push(...(await sectionStudents(db, sid)));
    const teachers = [...new Set(periods.map((p) => p.teacher_user_id).filter(Boolean))];
    const body = run.scope === 'week' ? `جدول خاص لأسبوع ${run.week_start}` : 'تم توزيع الحصص على الجدول الأسبوعي الجديد';
    const payload = { type: 'timetable_changed', title: 'جدول دراسي جديد', body, data: { run_id: id } };
    await notify(db, req.ctx.institutionId, [...students, ...teachers], payload);
    await notify(db, req.ctx.institutionId, await parentsOf(db, students), payload);
    await audit(db, req.ctx, 'timetable.run_applied', 'timetable_run', id, { scope: run.scope, sections: sectionIds.length, periods: periods.length });
    return { ok: true, sections: sectionIds.length, periods: periods.length };
  });
  res.json(out);
});

// ------------------------------------------------------------ ready-made school structures
// Creates stages, classes, subjects and weekly plans in one step (skips anything that already exists).
const PRESETS = {
  // Syrian-style: basic education 1-9 (two cycles), secondary 10-12 with scientific/literary tracks, baccalaureate = grade 12
  school_k12: {
    stages: [
      { name: 'رياض الأطفال', kind: 'kindergarten', classes: [['الروضة الأولى', 0], ['الروضة الثانية', 0]] },
      { name: 'الحلقة الأولى (أساسي)', kind: 'primary', classes: [['الصف الأول', 1], ['الصف الثاني', 2], ['الصف الثالث', 3], ['الصف الرابع', 4]] },
      { name: 'الحلقة الثانية (أساسي)', kind: 'basic', classes: [['الصف الخامس', 5], ['الصف السادس', 6], ['الصف السابع', 7], ['الصف الثامن', 8], ['الصف التاسع', 9]] },
      { name: 'الثانوي', kind: 'secondary', classes: [['الصف العاشر', 10], ['الحادي عشر العلمي', 11, 'scientific'], ['الحادي عشر الأدبي', 11, 'literary']] },
      { name: 'البكالوريا', kind: 'baccalaureate', classes: [['البكالوريا العلمي', 12, 'scientific'], ['البكالوريا الأدبي', 12, 'literary']] },
    ],
    plans: {
      kindergarten: [['لغة عربية', 8], ['رياضيات', 5], ['نشاط فني', 4], ['تربية رياضية', 4], ['لغة إنكليزية', 3], ['تربية دينية', 2]],
      primary: [['لغة عربية', 8, true], ['رياضيات', 6, true], ['علوم', 3], ['لغة إنكليزية', 4], ['تربية دينية', 2], ['تربية فنية', 2], ['تربية رياضية', 3, false, true], ['موسيقا', 2]],
      basic: [['لغة عربية', 6, true], ['رياضيات', 6, true], ['علوم', 4], ['لغة إنكليزية', 4], ['لغة فرنسية', 2], ['دراسات اجتماعية', 3], ['تربية دينية', 2], ['معلوماتية', 1], ['تربية رياضية', 2, false, true]],
      secondary: [['لغة عربية', 5, true], ['رياضيات', 6, true], ['فيزياء', 4], ['كيمياء', 3], ['علم الأحياء', 3], ['لغة إنكليزية', 4], ['لغة فرنسية', 2], ['تربية دينية', 2], ['تربية رياضية', 1]],
      'baccalaureate:scientific': [['رياضيات', 8, true], ['فيزياء', 6, true], ['كيمياء', 4], ['علم الأحياء', 4], ['لغة عربية', 3], ['لغة إنكليزية', 3], ['لغة فرنسية', 2]],
      'baccalaureate:literary': [['لغة عربية', 8, true], ['فلسفة', 5], ['تاريخ', 4], ['جغرافيا', 4], ['لغة إنكليزية', 4], ['لغة فرنسية', 3], ['تربية دينية', 2]],
    },
  },
};

schedulingRouter.post('/presets/:name', requirePerm('structure.manage', 'timetable.manage'), async (req, res) => {
  const preset = PRESETS[req.params.name];
  if (!preset) throw notFound('preset_not_found');
  const b = parse(z.object({ sections_per_class: z.number().int().min(1).max(10).default(1), stages: z.array(z.string()).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const year = (await db.query('SELECT current_academic_year_id AS id FROM institutions WHERE id = $1', [req.ctx.institutionId])).rows[0]?.id || null;
    const created = { stages: 0, classes: 0, sections: 0, subjects: 0, plans: 0 };
    const subjectId = async (name) => {
      const s = (await db.query('SELECT id FROM subjects WHERE name = $1', [name])).rows[0];
      if (s) return s.id;
      created.subjects++;
      return (await db.query('INSERT INTO subjects (institution_id, name) VALUES ($1,$2) RETURNING id', [req.ctx.institutionId, name])).rows[0].id;
    };
    let sort = 0;
    for (const st of preset.stages) {
      sort++;
      if (b.stages && !b.stages.includes(st.kind)) continue;
      let stage = (await db.query('SELECT id FROM stages WHERE name = $1', [st.name])).rows[0];
      if (!stage) { stage = (await db.query('INSERT INTO stages (institution_id, name, kind, sort) VALUES ($1,$2,$3,$4) RETURNING id', [req.ctx.institutionId, st.name, st.kind, sort])).rows[0]; created.stages++; }
      for (const [cname, level, track] of st.classes) {
        let cls = (await db.query('SELECT id FROM classes WHERE name = $1 AND department_id IS NULL', [cname])).rows[0];
        if (!cls) { cls = (await db.query('INSERT INTO classes (institution_id, stage_id, name, level, track) VALUES ($1,$2,$3,$4,$5) RETURNING id', [req.ctx.institutionId, stage.id, cname, level, track || null])).rows[0]; created.classes++; }
        for (let i = 0; i < b.sections_per_class; i++) {
          const sname = String.fromCharCode(65 + i);
          const ex = (await db.query('SELECT 1 FROM sections WHERE class_id = $1 AND name = $2', [cls.id, sname])).rows.length;
          if (!ex) { await db.query('INSERT INTO sections (institution_id, class_id, name, academic_year_id) VALUES ($1,$2,$3,$4)', [req.ctx.institutionId, cls.id, sname, year]); created.sections++; }
        }
        const plan = preset.plans[track && st.kind === 'baccalaureate' ? `${st.kind}:${track}` : st.kind] || [];
        for (const [subj, ppw, morning, dbl] of plan) {
          const sid = await subjectId(subj);
          const r = await db.query(
            `INSERT INTO class_subject_plans (institution_id, class_id, subject_id, periods_per_week, max_per_day, allow_double, prefer_morning)
             VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (class_id, subject_id) DO NOTHING`,
            [req.ctx.institutionId, cls.id, sid, ppw, ppw >= 6 ? 2 : 1, Boolean(dbl), Boolean(morning)]);
          created.plans += r.rowCount;
        }
      }
    }
    await audit(db, req.ctx, 'structure.preset_applied', 'institution', req.ctx.institutionId, { preset: req.params.name, ...created });
    return created;
  });
  res.status(201).json(out);
});
