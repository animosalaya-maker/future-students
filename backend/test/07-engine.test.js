// Timetable engine on its own (no database): realistic school, hard rules, quality, explanations.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { generateBest, generateTimetable } from '../src/lib/timetable-engine.js';

const DAYS = [0, 1, 2, 3, 4];
// 12 classes, 6 periods x 5 days = 30 per class; the weekly plan fills all 30
const PLAN = [['math', 6, 2, true], ['arabic', 6, 2, true], ['english', 4, 1], ['science', 4, 1], ['social', 3, 1], ['religion', 2, 1], ['art', 1, 1], ['sport', 2, 2, false, true], ['french', 2, 1]];

function school({ french = {}, english = {}, science = {} } = {}) {
  const sections = Array.from({ length: 12 }, (_, i) => ({ id: `S${i + 1}`, periods: 6 }));
  const teachers = {}; const lessons = [];
  for (const [subj, n, maxDay, morning, dbl] of PLAN) {
    const group = subj === 'math' || subj === 'arabic' ? 3 : subj === 'art' || subj === 'religion' ? 12 : 4;
    sections.forEach((s, i) => {
      const tid = `${subj}-T${Math.floor(i / group) + 1}`;
      teachers[tid] ||= {};
      lessons.push({ section_id: s.id, subject_id: subj, teacher_id: tid, count: n, max_per_day: maxDay, prefer_morning: Boolean(morning), allow_double: Boolean(dbl) });
    });
  }
  Object.assign(teachers['french-T1'], french);
  Object.assign(teachers['english-T1'], english);
  Object.assign(teachers['science-T2'], science);
  return { days: DAYS, sections, lessons, teachers };
}

function check(input, r) {
  const seen = new Set(); const errors = [];
  for (const p of r.placements) {
    for (const key of [`s|${p.section_id}|${p.day}|${p.period}`, p.teacher_id && `t|${p.teacher_id}|${p.day}|${p.period}`].filter(Boolean)) {
      if (seen.has(key)) errors.push(`clash ${key}`); seen.add(key);
    }
    const t = input.teachers[p.teacher_id] || {};
    if (t.work_days && !t.work_days.includes(p.day)) errors.push(`work day ${p.teacher_id} ${p.day}`);
    if ((t.unavailable || []).some((u) => u.day === p.day && (u.period == null || u.period === p.period))) errors.push(`unavailable ${p.teacher_id}`);
  }
  for (const [tid, t] of Object.entries(input.teachers)) {
    const mine = r.placements.filter((p) => p.teacher_id === tid);
    if (t.max_week != null && mine.length > t.max_week) errors.push(`max week ${tid}`);
    for (const d of DAYS) if (t.max_day != null && mine.filter((p) => p.day === d).length > t.max_day) errors.push(`max day ${tid}`);
  }
  for (const l of input.lessons) {
    for (const d of DAYS) {
      const n = r.placements.filter((p) => p.section_id === l.section_id && p.subject_id === l.subject_id && p.day === d).length;
      if (n > l.max_per_day) errors.push(`max per day ${l.section_id} ${l.subject_id}`);
    }
  }
  let holes = 0;
  for (const s of input.sections) for (const d of DAYS) {
    const ps = r.placements.filter((p) => p.section_id === s.id && p.day === d).map((p) => p.period).sort((a, b) => a - b);
    if (ps.length) holes += ps[ps.length - 1] - ps[0] + 1 - ps.length + (ps[0] - 1);
  }
  return { errors, holes };
}

describe('timetable engine', () => {
  it('fills a full 12-class school (360 periods) with no clashes and no holes', () => {
    const input = school();
    const r = generateBest({ ...input, timeLimitMs: 3000 });
    assert.equal(r.stats.placed, 360, JSON.stringify(r.unplaced));
    const { errors, holes } = check(input, r);
    assert.deepEqual(errors, []);
    assert.equal(holes, 0);
  });

  it('teacher constraints: once a week, limited hours, unavailable slots — and explains what cannot fit', () => {
    const input = school({
      french: { work_days: [2], max_day: 6 },                  // comes only on Tuesday
      english: { max_week: 12, max_day: 4 },                    // max 12 periods a week
      science: { unavailable: [{ day: 0, period: null }, { day: 4, period: 6 }] },
    });
    const r = generateBest({ ...input, timeLimitMs: 3000 });
    const { errors } = check(input, r);
    assert.deepEqual(errors, []);
    assert.ok(r.placements.filter((p) => p.teacher_id === 'french-T1').every((p) => p.day === 2));
    assert.equal(r.placements.filter((p) => p.teacher_id === 'english-T1').length, 12);
    assert.deepEqual(r.warnings.filter((w) => w.code === 'teacher_overloaded').map((w) => [w.teacher_id, w.required, w.available]).sort(),
      [['english-T1', 16, 12], ['french-T1', 8, 6]]);
    const missing = Object.fromEntries(['french-T1', 'english-T1'].map((t) => [t, r.unplaced.filter((u) => u.teacher_id === t).reduce((a, u) => a + u.missing, 0)]));
    assert.deepEqual(missing, { 'french-T1': 4, 'english-T1': 4 }); // French: 1 a day, teacher comes 1 day -> 1 of 2 per class
    assert.ok(r.warnings.some((w) => w.code === 'teacher_days_too_few' && w.teacher_id === 'french-T1'));
    assert.equal(r.stats.placed + r.stats.unplaced, 360);
  });

  it('same input + seed gives the same timetable', () => {
    const a = generateTimetable({ ...school(), seed: 5, timeLimitMs: 0 });
    const b = generateTimetable({ ...school(), seed: 5, timeLimitMs: 0 });
    assert.deepEqual(a.placements, b.placements);
  });

  it('keeps locked lessons and respects lessons of other classes (busy teachers)', () => {
    const input = school();
    const fixed = [{ section_id: 'S1', day: 0, period: 6, subject_id: 'sport', teacher_id: 'sport-T1' }];
    const busy = [{ teacher_id: 'math-T1', day: 1, period: 1 }, { teacher_id: 'math-T1', day: 1, period: 2 }];
    const r = generateBest({ ...input, fixed, busy, timeLimitMs: 1500 });
    assert.ok(r.placements.some((p) => p.locked && p.section_id === 'S1' && p.day === 0 && p.period === 6));
    assert.ok(!r.placements.some((p) => p.teacher_id === 'math-T1' && p.day === 1 && p.period <= 2));
    assert.equal(r.placements.filter((p) => p.section_id === 'S1' && p.subject_id === 'sport').length, 2);
  });

  it('labs: a subject that needs a lab never double-books the only lab', () => {
    const input = school();
    for (const l of input.lessons) if (l.subject_id === 'science') l.room_kind = 'lab';
    const r = generateBest({ ...input, rooms: { lab: ['LAB1', 'LAB2'] }, timeLimitMs: 2000 });
    const seen = new Set();
    for (const p of r.placements.filter((x) => x.subject_id === 'science')) {
      assert.ok(p.room_id, 'science has a lab');
      const key = `${p.room_id}|${p.day}|${p.period}`;
      assert.ok(!seen.has(key), `lab clash ${key}`); seen.add(key);
    }
    const noLab = generateTimetable({ ...input, rooms: {}, timeLimitMs: 0 });
    assert.ok(noLab.warnings.some((w) => w.code === 'no_room_of_kind'));
  });
});
