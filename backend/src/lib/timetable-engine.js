// Automatic timetable generator (pure function, no database).
//
// Hard rules (never broken):
//   - a class (section) has at most one lesson per slot
//   - a teacher teaches at most one lesson per slot (also across classes not being regenerated)
//   - teachers only on their work days, never in their unavailable slots, within their max per day / week
//   - a subject appears at most `max_per_day` times a day in a class
//   - lessons needing a special room (lab, hall) get a free room of that kind
// Soft goals (optimised): no holes in a class's day and classes start at period 1, subjects spread over the
// week (or as a double period when allowed), hard subjects in the morning, few idle gaps for teachers.
//
// Strategy: most-constrained-first greedy placement, a repair step that moves one blocking lesson to make
// room, then a time-boxed local search that moves/swaps lessons while the score improves.

/** Deterministic PRNG so the same input gives the same timetable. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {object} input
 * @param {number[]} input.days                      school days, e.g. [0,1,2,3,4]
 * @param {Array<{id:string, periods:number}>} input.sections   periods per day for each class
 * @param {Array<{section_id, subject_id, teacher_id?, count, max_per_day?, allow_double?, room_kind?, prefer_morning?}>} input.lessons
 * @param {Object<string,{work_days?:number[]|null, max_day?:number|null, max_week?:number|null, unavailable?:Array<{day:number, period:number|null}>}>} input.teachers
 * @param {Object<string,string[]>} [input.rooms]      room ids by kind, e.g. { lab: ['r1'] }
 * @param {Array<{section_id, day, period, subject_id, teacher_id?, room_id?}>} [input.fixed]   locked lessons kept as they are
 * @param {Array<{teacher_id?:string, room_id?:string, day:number, period:number}>} [input.busy] slots taken outside this run
 * @param {number} [input.seed]
 * @param {number} [input.timeLimitMs]
 */
export function generateTimetable(input) {
  const started = Date.now();
  const rand = rng(input.seed ?? 42);
  const days = [...input.days].sort((a, b) => a - b);
  const sectionPeriods = new Map(input.sections.map((s) => [s.id, s.periods]));
  const maxPeriods = Math.max(1, ...input.sections.map((s) => s.periods));
  const teachers = input.teachers || {};
  const roomsByKind = input.rooms || {};
  const warnings = [];

  // ---------------------------------------------------------------- state
  const secOcc = new Map();      // sec|d|p -> unit index (or -1 for fixed)
  const teaOcc = new Map();      // t|d|p   -> unit index (or -1 for fixed/outside)
  const roomOcc = new Map();     // r|d|p
  const teaDay = new Map();      // t|d -> count
  const teaWeek = new Map();     // t -> count
  const subjDay = new Map();     // sec|subj|d -> count
  const k = (...a) => a.join('|');
  const inc = (m, key, by = 1) => m.set(key, (m.get(key) || 0) + by);

  const unavailable = new Map(); // t -> Set('d|p' or 'd|*')
  for (const [tid, t] of Object.entries(teachers)) {
    const set = new Set();
    for (const u of t.unavailable || []) set.add(u.period == null ? `${u.day}|*` : `${u.day}|${u.period}`);
    unavailable.set(tid, set);
  }

  for (const b of input.busy || []) {
    if (b.teacher_id) { teaOcc.set(k(b.teacher_id, b.day, b.period), -1); inc(teaDay, k(b.teacher_id, b.day)); inc(teaWeek, b.teacher_id); }
    if (b.room_id) roomOcc.set(k(b.room_id, b.day, b.period), -1);
  }

  // ---------------------------------------------------------------- lessons -> units
  const lessons = input.lessons.map((l, i) => ({
    ...l, idx: i, max_per_day: l.max_per_day || 2, teacher_id: l.teacher_id || null,
  }));
  const units = [];
  const fixedOut = [];
  for (const f of input.fixed || []) {
    secOcc.set(k(f.section_id, f.day, f.period), -1);
    if (f.teacher_id) { teaOcc.set(k(f.teacher_id, f.day, f.period), -1); inc(teaDay, k(f.teacher_id, f.day)); inc(teaWeek, f.teacher_id); }
    if (f.room_id) roomOcc.set(k(f.room_id, f.day, f.period), -1);
    inc(subjDay, k(f.section_id, f.subject_id, f.day));
    fixedOut.push({ ...f, locked: true });
    // a fixed lesson counts toward its lesson's weekly total
    const l = lessons.find((x) => x.section_id === f.section_id && x.subject_id === f.subject_id && (x.teacher_id || null) === (f.teacher_id || null) && x.count > 0);
    if (l) l.count -= 1;
  }
  for (const l of lessons) for (let n = 0; n < l.count; n++) units.push({ lesson: l, d: null, p: null, room: null });

  // ---------------------------------------------------------------- pre-checks (clear explanations)
  const secDemand = new Map();
  for (const u of units) inc(secDemand, u.lesson.section_id);
  for (const s of input.sections) {
    const capacity = days.length * s.periods - (input.fixed || []).filter((f) => f.section_id === s.id).length;
    if ((secDemand.get(s.id) || 0) > capacity) warnings.push({ code: 'section_overloaded', section_id: s.id, required: secDemand.get(s.id), capacity });
  }
  const teaDemand = new Map();
  for (const u of units) if (u.lesson.teacher_id) inc(teaDemand, u.lesson.teacher_id);
  for (const [tid, need] of teaDemand) {
    const t = teachers[tid] || {};
    const workDays = days.filter((d) => !t.work_days || t.work_days.includes(d));
    let slots = 0;
    for (const d of workDays) {
      if (unavailable.get(tid)?.has(`${d}|*`)) continue;
      let daySlots = 0;
      for (let p = 1; p <= maxPeriods; p++) if (!unavailable.get(tid)?.has(`${d}|${p}`) && !teaOcc.has(k(tid, d, p))) daySlots++;
      slots += Math.min(daySlots, t.max_day ?? daySlots);
    }
    const limit = Math.min(slots, (t.max_week ?? Infinity) - (teaWeek.get(tid) || 0));
    if (need > limit) warnings.push({ code: 'teacher_overloaded', teacher_id: tid, required: need, available: Math.max(0, limit) });
  }
  for (const l of lessons) {
    if (!l.teacher_id) warnings.push({ code: 'no_teacher', section_id: l.section_id, subject_id: l.subject_id });
    if (l.count > days.length * l.max_per_day) warnings.push({ code: 'too_many_for_days', section_id: l.section_id, subject_id: l.subject_id, count: l.count, max_per_day: l.max_per_day });
    if (l.teacher_id) {
      // the teacher's working days limit how many times a subject can fit in a week
      const t = teachers[l.teacher_id] || {};
      const teacherDays = days.filter((d) => (!t.work_days || t.work_days.includes(d)) && !unavailable.get(l.teacher_id)?.has(`${d}|*`)).length;
      if (teacherDays < days.length && l.count > teacherDays * l.max_per_day) {
        warnings.push({ code: 'teacher_days_too_few', section_id: l.section_id, subject_id: l.subject_id, teacher_id: l.teacher_id, count: l.count, teacher_days: teacherDays, max_per_day: l.max_per_day });
      }
    }
    if (l.room_kind && !(roomsByKind[l.room_kind] || []).length) warnings.push({ code: 'no_room_of_kind', section_id: l.section_id, subject_id: l.subject_id, room_kind: l.room_kind });
  }

  // ---------------------------------------------------------------- feasibility
  function freeRoom(l, d, p) {
    if (!l.room_kind) return null;
    const list = roomsByKind[l.room_kind] || [];
    for (const r of list) if (!roomOcc.has(k(r, d, p))) return r;
    return undefined; // needed but none free
  }
  function teacherOk(tid, d, p) {
    if (!tid) return true;
    const t = teachers[tid] || {};
    if (t.work_days && !t.work_days.includes(d)) return false;
    const un = unavailable.get(tid);
    if (un && (un.has(`${d}|*`) || un.has(`${d}|${p}`))) return false;
    if (teaOcc.has(k(tid, d, p))) return false;
    if (t.max_day != null && (teaDay.get(k(tid, d)) || 0) >= t.max_day) return false;
    if (t.max_week != null && (teaWeek.get(tid) || 0) >= t.max_week) return false;
    return true;
  }
  function feasible(l, d, p) {
    if (p > (sectionPeriods.get(l.section_id) || 0)) return false;
    if (secOcc.has(k(l.section_id, d, p))) return false;
    if ((subjDay.get(k(l.section_id, l.subject_id, d)) || 0) >= l.max_per_day) return false;
    if (!teacherOk(l.teacher_id, d, p)) return false;
    if (l.room_kind && freeRoom(l, d, p) === undefined) return false;
    return true;
  }

  // ---------------------------------------------------------------- placement bookkeeping
  function place(ui, d, p) {
    const u = units[ui]; const l = u.lesson;
    u.d = d; u.p = p; u.room = l.room_kind ? freeRoom(l, d, p) : null;
    secOcc.set(k(l.section_id, d, p), ui);
    if (l.teacher_id) { teaOcc.set(k(l.teacher_id, d, p), ui); inc(teaDay, k(l.teacher_id, d)); inc(teaWeek, l.teacher_id); }
    if (u.room) roomOcc.set(k(u.room, d, p), ui);
    inc(subjDay, k(l.section_id, l.subject_id, d));
  }
  function unplace(ui) {
    const u = units[ui]; const l = u.lesson;
    secOcc.delete(k(l.section_id, u.d, u.p));
    if (l.teacher_id) { teaOcc.delete(k(l.teacher_id, u.d, u.p)); inc(teaDay, k(l.teacher_id, u.d), -1); inc(teaWeek, l.teacher_id, -1); }
    if (u.room) roomOcc.delete(k(u.room, u.d, u.p));
    inc(subjDay, k(l.section_id, l.subject_id, u.d), -1);
    u.d = null; u.p = null; u.room = null;
  }

  // ---------------------------------------------------------------- soft penalties
  const lessonAt = (sec, d, p) => {
    const ui = secOcc.get(k(sec, d, p));
    if (ui === undefined) return undefined;
    return ui === -1 ? { fixed: true } : units[ui].lesson;
  };
  function sectionDayPenalty(sec, d) {
    const P = sectionPeriods.get(sec) || 0;
    let first = 0; let last = 0; let count = 0; let pen = 0;
    const perSubject = new Map();
    for (let p = 1; p <= P; p++) {
      const l = lessonAt(sec, d, p);
      if (!l) continue;
      count++; if (!first) first = p; last = p;
      if (!l.fixed) {
        if (!perSubject.has(l.subject_id)) perSubject.set(l.subject_id, []);
        perSubject.get(l.subject_id).push({ p, l });
        if (l.prefer_morning) pen += Math.max(0, p - Math.ceil(P / 2)) * 2;
      }
    }
    if (!count) return 0;
    pen += (first - 1) * 6;                 // students start at period 1
    pen += (last - first + 1 - count) * 8;  // holes in the class's day
    for (const list of perSubject.values()) {
      if (list.length < 2) continue;
      const l = list[0].l;
      const consecutive = list.every((x, i) => i === 0 || x.p === list[i - 1].p + 1);
      pen += l.allow_double && consecutive && list.length === 2 ? 0 : 4 * (list.length - 1) + (consecutive ? 0 : 1);
    }
    return pen;
  }
  function teacherDayPenalty(tid, d) {
    if (!tid) return 0;
    let first = 0; let last = 0; let count = 0;
    for (let p = 1; p <= maxPeriods; p++) {
      if (!teaOcc.has(k(tid, d, p))) continue;
      count++; if (!first) first = p; last = p;
    }
    return count ? (last - first + 1 - count) * 2 : 0;
  }
  function localPenalty(secs, teas) {
    let s = 0;
    for (const key of secs) { const [sec, d] = key.split('|'); s += sectionDayPenalty(sec, +d); }
    for (const key of teas) { const [t, d] = key.split('|'); s += teacherDayPenalty(t, +d); }
    return s;
  }
  function totalPenalty() {
    const secs = new Set(); const teas = new Set();
    for (const s of input.sections) for (const d of days) secs.add(k(s.id, d));
    for (const u of units) if (u.d != null && u.lesson.teacher_id) teas.add(k(u.lesson.teacher_id, u.d));
    return localPenalty(secs, teas);
  }
  /** score of putting lesson l at (d,p), lower is better */
  function slotCost(ui, d, p) {
    const l = units[ui].lesson;
    const secs = [k(l.section_id, d)]; const teas = l.teacher_id ? [k(l.teacher_id, d)] : [];
    const before = localPenalty(secs, teas);
    place(ui, d, p);
    const after = localPenalty(secs, teas);
    unplace(ui);
    return after - before + p * 0.05 + rand() * 0.01;
  }

  // ---------------------------------------------------------------- greedy, most constrained first
  const allSlots = (sec) => {
    const out = [];
    for (const d of days) for (let p = 1; p <= (sectionPeriods.get(sec) || 0); p++) out.push([d, p]);
    return out;
  };
  const slotCache = new Map(input.sections.map((s) => [s.id, allSlots(s.id)]));
  const pending = new Set(units.map((_, i) => i));
  const failed = [];

  function feasibleSlots(ui) {
    const l = units[ui].lesson;
    return slotCache.get(l.section_id).filter(([d, p]) => feasible(l, d, p));
  }

  /** Try to free a slot for unit ui by moving ONE blocking lesson elsewhere. */
  function repair(ui) {
    const l = units[ui].lesson;
    const options = slotCache.get(l.section_id).slice().sort(() => rand() - 0.5);
    for (const [d, p] of options) {
      const blockers = new Set();
      const sb = secOcc.get(k(l.section_id, d, p)); if (sb !== undefined) blockers.add(sb);
      if (l.teacher_id) { const tb = teaOcc.get(k(l.teacher_id, d, p)); if (tb !== undefined) blockers.add(tb); }
      if (blockers.size !== 1 || blockers.has(-1)) continue;
      const bi = [...blockers][0];
      const bd = units[bi].d; const bp = units[bi].p;
      unplace(bi);
      if (feasible(l, d, p)) {
        place(ui, d, p);
        const alt = feasibleSlots(bi).filter(([d2, p2]) => !(d2 === d && p2 === p));
        if (alt.length) {
          let best = alt[0]; let bestCost = Infinity;
          for (const [d2, p2] of alt) { const c = slotCost(bi, d2, p2); if (c < bestCost) { bestCost = c; best = [d2, p2]; } }
          place(bi, best[0], best[1]);
          return true;
        }
        unplace(ui);
      }
      place(bi, bd, bp);
    }
    return false;
  }

  while (pending.size) {
    // pick the pending unit with the fewest feasible slots (ties: lessons with many periods first)
    let pick = -1; let pickSlots = null;
    const seenLesson = new Map();
    for (const ui of pending) {
      const li = units[ui].lesson.idx;
      let slots = seenLesson.get(li);
      if (!slots) { slots = feasibleSlots(ui); seenLesson.set(li, slots); }
      if (pick === -1 || slots.length < pickSlots.length) { pick = ui; pickSlots = slots; if (!slots.length) break; }
    }
    pending.delete(pick);
    if (pickSlots.length) {
      let best = pickSlots[0]; let bestCost = Infinity;
      for (const [d, p] of pickSlots) { const c = slotCost(pick, d, p); if (c < bestCost) { bestCost = c; best = [d, p]; } }
      place(pick, best[0], best[1]);
    } else if (!repair(pick)) {
      failed.push(pick);
    }
  }
  // second chance for failed units after everything else is placed
  for (let i = failed.length - 1; i >= 0; i--) {
    const ui = failed[i];
    const slots = feasibleSlots(ui);
    if (slots.length) { place(ui, slots[0][0], slots[0][1]); failed.splice(i, 1); } else if (repair(ui)) failed.splice(i, 1);
  }

  // ---------------------------------------------------------------- local search (improve soft goals)
  const timeLimit = input.timeLimitMs ?? 1500;
  let score = totalPenalty();
  const placed = () => units.map((u, i) => i).filter((i) => units[i].d != null);
  let iterations = 0;
  const idxs = placed();
  // targeted step: fill a hole (or a late start) in a class's day, moving the teacher's other lesson if needed
  function badSectionDays() {
    const out = [];
    for (const s of input.sections) {
      for (const d of days) {
        const P = sectionPeriods.get(s.id) || 0;
        let first = 0; let last = 0; let count = 0;
        for (let p = 1; p <= P; p++) if (secOcc.has(k(s.id, d, p))) { count++; if (!first) first = p; last = p; }
        if (count && (first > 1 || last - first + 1 > count)) out.push([s.id, d]);
      }
    }
    return out;
  }
  function tryFillHole(sec, d) {
    const P = sectionPeriods.get(sec) || 0;
    let last = 0;
    for (let p = 1; p <= P; p++) if (secOcc.has(k(sec, d, p))) last = p;
    let h = 0;
    for (let p = 1; p < last; p++) if (!secOcc.has(k(sec, d, p))) { h = p; break; }
    if (!h) return false;
    // candidates: the class's lessons placed later that day, then on other days
    const cands = idxs.filter((i) => units[i].lesson.section_id === sec && units[i].d != null && !(units[i].d === d && units[i].p < h))
      .sort((a, b) => (units[b].d === d) - (units[a].d === d) || units[b].p - units[a].p);
    // score over every day of the classes and teacher involved (exact, cheap enough)
    const scope = (secIds, tid) => {
      const s = new Set(); const t = new Set();
      for (const x of secIds) for (const dd of days) s.add(k(x, dd));
      if (tid) for (const dd of days) t.add(k(tid, dd));
      return [s, t];
    };
    for (const ui of cands) {
      const u = units[ui]; const l = u.lesson; const od = u.d; const op = u.p;
      const [s1, t1] = scope([sec], l.teacher_id);
      const before = localPenalty(s1, t1);
      unplace(ui);
      if (feasible(l, d, h)) {
        place(ui, d, h);
        if (localPenalty(s1, t1) < before) return true;
        unplace(ui); place(ui, od, op);
        continue;
      }
      // teacher busy in another class at (d,h): move that lesson to a free slot of its own class
      const bi = l.teacher_id ? teaOcc.get(k(l.teacher_id, d, h)) : undefined;
      if (bi !== undefined && bi !== -1) {
        const b = units[bi]; const bl = b.lesson; const bd = b.d; const bp = b.p;
        place(ui, od, op);
        const [s2, t2] = scope([sec, bl.section_id], l.teacher_id);
        const before2 = localPenalty(s2, t2);
        unplace(ui); unplace(bi);
        const alts = slotCache.get(bl.section_id).filter(([d2, p2]) => !secOcc.has(k(bl.section_id, d2, p2)) && !(d2 === bd && p2 === bp));
        for (const [d2, p2] of alts) {
          if (!feasible(bl, d2, p2)) continue;
          place(bi, d2, p2);
          if (feasible(l, d, h)) {
            place(ui, d, h);
            if (localPenalty(s2, t2) < before2) return true;
            unplace(ui);
          }
          unplace(bi);
        }
        place(bi, bd, bp);
      }
      place(ui, od, op);
    }
    return false;
  }

  let bad = badSectionDays();
  const triedAt = new Map(); // sec|d -> iteration of the last failed fill (skip for a while)
  while (Date.now() - started < timeLimit && idxs.length) {
    iterations++;
    if (bad.length && iterations % 3 === 0) {
      const [sec, d] = bad[Math.floor(rand() * bad.length)];
      const key = k(sec, d);
      if (!(iterations - (triedAt.get(key) ?? -1e9) < 3000)) {
        if (tryFillHole(sec, d)) { bad = badSectionDays(); triedAt.clear(); } else triedAt.set(key, iterations);
      }
      if (iterations % 300 === 0) bad = badSectionDays();
      continue;
    }
    if (iterations % 300 === 0) bad = badSectionDays();
    const ui = idxs[Math.floor(rand() * idxs.length)];
    const u = units[ui]; const l = u.lesson;
    const od = u.d; const op = u.p;
    const secs = new Set([k(l.section_id, od)]); const teas = new Set(l.teacher_id ? [k(l.teacher_id, od)] : []);
    const [nd, np] = slotCache.get(l.section_id)[Math.floor(rand() * slotCache.get(l.section_id).length)];
    if (nd === od && np === op) continue;
    secs.add(k(l.section_id, nd)); if (l.teacher_id) teas.add(k(l.teacher_id, nd));
    const other = secOcc.get(k(l.section_id, nd, np));
    if (other === -1) continue;
    if (other !== undefined) {
      // swap two lessons of the same class
      const o = units[other]; const ol = o.lesson;
      if (ol.teacher_id) { teas.add(k(ol.teacher_id, od)); teas.add(k(ol.teacher_id, nd)); }
      const before = localPenalty(secs, teas);
      unplace(ui); unplace(other);
      if (feasible(l, nd, np)) {
        place(ui, nd, np);
        if (feasible(ol, od, op)) {
          place(other, od, op);
          const after = localPenalty(secs, teas);
          if (after <= before || rand() < 0.002) { score += after - before; continue; }
          unplace(other);
        }
        unplace(ui);
      }
      place(ui, od, op); place(other, nd, np);
    } else {
      const before = localPenalty(secs, teas);
      unplace(ui);
      if (feasible(l, nd, np)) {
        place(ui, nd, np);
        const after = localPenalty(secs, teas);
        if (after <= before || rand() < 0.002) { score += after - before; continue; }
        unplace(ui);
      }
      place(ui, od, op);
    }
  }

  // ---------------------------------------------------------------- result
  const placements = [...fixedOut];
  for (const u of units) {
    if (u.d == null) continue;
    placements.push({ section_id: u.lesson.section_id, day: u.d, period: u.p, subject_id: u.lesson.subject_id, teacher_id: u.lesson.teacher_id, room_id: u.room, locked: false });
  }
  const unplacedMap = new Map();
  for (const ui of failed) {
    const l = units[ui].lesson;
    const key = l.idx;
    if (!unplacedMap.has(key)) {
      const reasons = [];
      const t = teachers[l.teacher_id] || {};
      if (l.teacher_id && warnings.some((w) => w.code === 'teacher_overloaded' && w.teacher_id === l.teacher_id)) reasons.push('teacher_overloaded');
      if (l.teacher_id && t.work_days) reasons.push('teacher_limited_days');
      if (warnings.some((w) => w.code === 'teacher_days_too_few' && w.section_id === l.section_id && w.subject_id === l.subject_id)) reasons.push('teacher_days_too_few');
      if (warnings.some((w) => w.code === 'section_overloaded' && w.section_id === l.section_id)) reasons.push('section_full');
      if (l.count > days.length * l.max_per_day) reasons.push('too_many_for_days');
      if (l.room_kind && !(roomsByKind[l.room_kind] || []).length) reasons.push('no_room_of_kind');
      if (!reasons.length) reasons.push('no_free_common_slot');
      unplacedMap.set(key, { section_id: l.section_id, subject_id: l.subject_id, teacher_id: l.teacher_id, missing: 0, reasons });
    }
    unplacedMap.get(key).missing++;
  }
  const required = units.length + fixedOut.length;
  return {
    placements,
    unplaced: [...unplacedMap.values()],
    warnings,
    stats: {
      required, placed: placements.length, unplaced: required - placements.length,
      penalty: Math.round(totalPenalty() * 100) / 100, iterations, ms: Date.now() - started,
    },
  };
}

/**
 * Run the generator several times with different seeds (sharing the time budget) and keep the best result:
 * most lessons placed first, then the lowest penalty.
 */
export function generateBest(input, attempts = 3) {
  const total = input.timeLimitMs ?? 1500;
  let best = null;
  for (let i = 0; i < attempts; i++) {
    const r = generateTimetable({ ...input, seed: (input.seed ?? 42) + i * 7919, timeLimitMs: Math.max(150, Math.floor(total / attempts)) });
    if (!best || r.stats.placed > best.stats.placed || (r.stats.placed === best.stats.placed && r.stats.penalty < best.stats.penalty)) best = r;
  }
  best.stats.attempts = attempts;
  return best;
}
