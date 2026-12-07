// Automatic timetable generation, as a guided flow:
// 1 week days + bell times, 2 weekly subject plans per class, 3 teacher constraints, 4 check + generate + apply.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { dayName, fmtDate, fmtDateTime, fmtNum, fmtTime, t, tv } from '../i18n.js';
import { can, invalidate } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, errorState, field, formError,
  formModal, input, load, loading, modal, pageHead, select, statCard, table, toast, toastError, today,
} from '../ui.js';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const STEPS = ['week', 'plans', 'teachers', 'generate'];
const STEP_ICON = { week: 'clock', plans: 'book', teachers: 'user', generate: 'zap' };
const ROOM_KINDS = ['lab', 'hall', 'classroom', 'other'];
const STAGE_KINDS = ['kindergarten', 'primary', 'basic', 'secondary', 'baccalaureate'];

const addMin = (hm, m) => {
  const [a, b] = String(hm).slice(0, 5).split(':').map(Number);
  const x = a * 60 + b + m;
  return `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`;
};
const minutes = (a, b) => {
  const [h1, m1] = String(a).split(':').map(Number); const [h2, m2] = String(b).split(':').map(Number);
  return h2 * 60 + m2 - (h1 * 60 + m1);
};
const isoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const shiftDate = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return isoDate(d); };
const dowOf = (s) => new Date(`${s}T12:00:00`).getDay();
/** The Sunday that starts the week of a date (the generator takes 7 days from week_start). */
const weekStartOf = (s) => shiftDate(s, -dowOf(s));

/** Bell times used by a class: its stage's own times, else the default ones, else 45-minute periods from 08:00. */
export function bellsFor(settings, stageId) {
  const bells = settings.bells || [];
  const own = stageId ? bells.filter((b) => b.stage_id === stageId) : [];
  if (own.length) return own;
  const def = bells.filter((b) => !b.stage_id);
  if (def.length) return def;
  return Array.from({ length: settings.periods_per_day || 6 }, (_, i) => ({ period_no: i + 1, starts_at: addMin('08:00', i * 50), ends_at: addMin('08:00', i * 50 + 45) }));
}

/** A check / generator warning as a plain sentence. */
export function warningText(w) {
  const vars = {
    teacher: w.teacher_name || t('as.unknown_teacher'), section: w.section_name || '', subject: w.subject_name || '',
    required: fmtNum(w.required), available: fmtNum(w.available), capacity: fmtNum(w.capacity), count: fmtNum(w.count),
    max_per_day: fmtNum(w.max_per_day), teacher_days: fmtNum(w.teacher_days), room_kind: tv('struct.kind', w.room_kind),
  };
  const key = `as.w.${w.code}`;
  const s = t(key, vars);
  return s === key ? w.code : s;
}
const WARN_TONE = { teacher_overloaded: 'danger', section_overloaded: 'danger', too_many_for_days: 'danger', teacher_days_too_few: 'warning', no_room_of_kind: 'warning', no_teacher: 'info', no_plan: 'warning' };

function warningList(warnings) {
  if (!warnings?.length) return null;
  return h('ul.warn-list', warnings.map((w) => h('li', { class: `tone-${WARN_TONE[w.code] || 'warning'}` }, icon(WARN_TONE[w.code] === 'info' ? 'info' : 'alert'), h('span', warningText(w)))));
}

function capacityBar(total, capacity) {
  const pct = capacity ? Math.min(100, (total / capacity) * 100) : 100;
  const over = total > capacity;
  const tone = over ? 'danger' : total === capacity ? '' : 'info';
  return h('div.cap',
    h('div.cap-text', h('strong', t('as.total_of', { total: fmtNum(total), capacity: fmtNum(capacity) })),
      h('span.spacer'),
      over ? badge(t('as.over_by', { n: fmtNum(total - capacity) }), 'danger') : total < capacity ? badge(t('as.free_slots', { n: fmtNum(capacity - total) }), 'info') : badge(t('as.full_week'), 'success')),
    h('div.bar-track.cap-track', h(`div.bar-fill${tone ? `.${tone}` : ''}`, { style: { width: `${pct}%` } })));
}

// ------------------------------------------------------------------ page
export async function render(el, ctx) {
  document.title = `${t('nav.autoschedule')} · ${t('app.name')}`;
  let step = STEPS.includes(ctx.query.step) ? ctx.query.step : 'week';
  const stepper = h('div.stepper');
  const banner = h('div');
  const body = h('div.stack');
  let data = null;

  const loadData = async () => {
    const [settings, stages, classes, subjects, sections, rooms, plans] = await Promise.all([
      api('/scheduling/settings'), api('/structure/stages').catch(() => []), api('/structure/classes'), api('/structure/subjects'),
      api('/structure/sections'), api('/structure/rooms').catch(() => []), api('/scheduling/plans'),
    ]);
    settings.school_days = [...(settings.school_days || [])].sort((a, b) => a - b);
    // the same object is shared with the step views, so refresh in place
    data = Object.assign(data || {}, { settings, stages, classes, subjects, sections, rooms, plans });
    return data;
  };
  const refresh = async () => { await loadData(); drawBanner(); };

  const goStep = (s) => {
    step = s;
    history.replaceState(null, '', `#/autoschedule?step=${s}`);
    drawStepper();
    drawStep();
  };
  const drawStepper = () => mount(stepper, STEPS.map((s, i) => h('button.step', {
    type: 'button', class: [s === step ? 'active' : '', STEPS.indexOf(step) > i ? 'done' : ''].filter(Boolean).join(' ') || null,
    'aria-current': s === step ? 'step' : null, onclick: () => goStep(s),
  }, h('span.step-no', STEPS.indexOf(step) > i ? icon('check') : String(i + 1)), h('span.step-text', h('span.step-title', t(`as.step_${s}`)), h('span.step-sub', t(`as.step_${s}_sub`))))));
  const drawBanner = () => {
    const empty = !data.classes.length || !data.plans.length;
    mount(banner, empty && can('structure.manage') ? h('div.card.card-pad.quick-start',
      h('div.qs-icon', icon('zap')),
      h('div.grow', h('h3', t('as.qs_title')), h('div.small.muted', t('as.qs_text'))),
      h('button.btn.btn-primary', { type: 'button', onclick: () => quickStart(data, async () => { await refresh(); drawStep(); }) }, icon('zap'), t('as.qs_button'))) : null);
  };
  const nav = () => {
    const i = STEPS.indexOf(step);
    return h('div.row.step-nav',
      i > 0 ? h('button.btn', { type: 'button', onclick: () => goStep(STEPS[i - 1]) }, icon('back', 'flip-rtl'), t('as.prev')) : null,
      h('span.spacer'),
      i < STEPS.length - 1 ? h('button.btn.btn-primary', { type: 'button', onclick: () => goStep(STEPS[i + 1]) }, t('as.next'), icon('chevron', 'flip-rtl')) : null);
  };
  const drawStep = () => load(body, async () => {
    const box = h('div.stack');
    if (step === 'week') stepWeek(box, data, refresh);
    else if (step === 'plans') await stepPlans(box, data, refresh);
    else if (step === 'teachers') await stepTeachers(box, data);
    else await stepGenerate(box, data);
    return [box, nav()];
  });

  mount(el,
    pageHead(t('nav.autoschedule'), {
      sub: t('as.sub'),
      actions: [
        h('a.btn', { href: '#/timetable' }, icon('calendar'), t('nav.timetable')),
        can('structure.manage') ? h('button.btn', { type: 'button', onclick: () => quickStart(data, async () => { await refresh(); drawStep(); }) }, icon('zap'), t('as.qs_button')) : null,
      ],
    }),
    banner, stepper, body);
  await load(body, async () => { await loadData(); });
  if (!data) return;
  drawBanner();
  drawStepper();
  await drawStep();
}

// ------------------------------------------------------------------ quick start (K-12 preset)
function quickStart(data, after) {
  const n = input({ type: 'number', min: 1, max: 10, value: 1, required: true });
  const kinds = STAGE_KINDS.map((k) => ({ k, cb: checkbox(tv('struct.kind', k), { checked: true }) }));
  formModal({
    title: t('as.qs_title'), submitLabel: t('as.qs_apply'),
    body: [
      alertBox('info', t('as.qs_explain')),
      field(t('as.qs_sections'), n, { hint: t('as.qs_sections_hint'), required: true }),
      h('div.field', h('div.label', t('as.qs_stages')), h('div.switch-list', kinds.map((x) => x.cb))),
    ],
    onSubmit: async () => {
      const stages = kinds.filter((x) => x.cb.querySelector('input').checked).map((x) => x.k);
      if (!stages.length) throw { code: 'required_fields' };
      const r = await api('/scheduling/presets/school_k12', { method: 'POST', body: { sections_per_class: Number(n.value) || 1, stages: stages.length === kinds.length ? undefined : stages } });
      invalidate();
      modal({
        title: t('as.qs_done'), size: 'sm',
        body: [alertBox('success', t('as.qs_result', { stages: fmtNum(r.stages), classes: fmtNum(r.classes), sections: fmtNum(r.sections), subjects: fmtNum(r.subjects), plans: fmtNum(r.plans) })),
          h('div.small.muted', t('as.qs_next'))],
      });
      await after();
    },
  });
  void data;
}

// ------------------------------------------------------------------ step 1: week days + bells
function stepWeek(el, data, refresh) {
  const s = data.settings;
  const dayBoxes = DAYS.map((d) => ({ d, cb: h('input', { type: 'checkbox', checked: s.school_days.includes(d) }) }));
  const notifyParents = checkbox(t('as.notify_parents'), { checked: s.substitution_notify_parents });
  const maxSubs = input({ type: 'number', min: 0, max: 10, value: s.max_substitutions_per_teacher_day ?? 2 });
  const saveWeek = h('button.btn.btn-primary', {
    type: 'button',
    onclick: (e) => busy(e.currentTarget, async () => {
      const days = dayBoxes.filter((x) => x.cb.checked).map((x) => x.d);
      if (!days.length) { toast(t('as.no_days'), 'error'); return; }
      try {
        await api('/scheduling/settings', { method: 'PUT', body: { school_days: days, substitution_notify_parents: notifyParents.querySelector('input').checked, max_substitutions_per_teacher_day: Number(maxSubs.value) || 0 } });
        toast(t('common.saved'), 'success');
        await refresh();
      } catch (er) { toastError(er); }
    }),
  }, icon('check'), t('common.save'));

  // bell times: default or per stage
  let scope = '';
  const scopeSel = select([['', t('as.bells_default')], ...data.stages.map((st) => [st.id, `${st.name} · ${tv('struct.kind', st.kind)}`])], { value: '' });
  const bellsBox = h('div.stack');
  let rows = [];
  const drawBells = () => {
    const own = (data.settings.bells || []).filter((b) => (scope ? b.stage_id === scope : !b.stage_id));
    const usesDefault = scope && !own.length;
    rows = (own.length ? own : bellsFor(data.settings, null)).map((b) => ({ start: fmtTime(b.starts_at), end: fmtTime(b.ends_at) }));
    const tableBox = h('div');
    const drawRows = () => mount(tableBox, h('div.table-wrap', h('table.table.bells',
      h('thead', h('tr', h('th', t('tt.period')), h('th', t('tt.starts')), h('th', t('tt.ends')), h('th', t('as.length')), h('th', t('as.break_before')), h('th'))),
      h('tbody', rows.map((r, i) => {
        const st = input({ type: 'time', value: r.start, class: 'input-sm', 'aria-label': `${t('tt.starts')} ${i + 1}` });
        const en = input({ type: 'time', value: r.end, class: 'input-sm', 'aria-label': `${t('tt.ends')} ${i + 1}` });
        st.onchange = () => { r.start = st.value; drawRows(); };
        en.onchange = () => { r.end = en.value; drawRows(); };
        const len = r.start && r.end ? minutes(r.start, r.end) : null;
        const brk = i > 0 && r.start && rows[i - 1].end ? minutes(rows[i - 1].end, r.start) : null;
        return h('tr',
          h('td', h('strong', fmtNum(i + 1))), h('td', st), h('td', en),
          h('td', len == null ? '—' : h('span', { class: len <= 0 ? 'text-danger' : null }, t('as.minutes', { n: fmtNum(len) }))),
          h('td', brk == null ? '—' : h('span', { class: brk < 0 ? 'text-danger' : 'muted' }, brk < 0 ? t('as.overlap') : t('as.minutes', { n: fmtNum(brk) }))),
          h('td.actions', h('button.btn.btn-sm', { type: 'button', title: t('common.delete'), disabled: rows.length <= 1, onclick: () => { rows.splice(i, 1); drawRows(); } }, icon('trash'))));
      })))));
    drawRows();

    const first = input({ type: 'time', value: rows[0]?.start || '08:00', class: 'input-sm' });
    const len = input({ type: 'number', min: 20, max: 120, value: rows[0] ? Math.max(20, minutes(rows[0].start, rows[0].end)) : 45, class: 'input-sm' });
    const brk = input({ type: 'number', min: 0, max: 60, value: 5, class: 'input-sm' });
    const count = input({ type: 'number', min: 1, max: 14, value: rows.length || 6, class: 'input-sm' });
    const bigAfter = input({ type: 'number', min: 0, max: 13, value: 3, class: 'input-sm' });
    const bigLen = input({ type: 'number', min: 0, max: 90, value: 20, class: 'input-sm' });
    const fill = () => {
      const out = []; let cur = first.value || '08:00';
      for (let i = 0; i < Math.min(14, Number(count.value) || 1); i++) {
        const end = addMin(cur, Number(len.value) || 45);
        out.push({ start: cur, end });
        cur = addMin(end, (Number(brk.value) || 0) + (Number(bigAfter.value) === i + 1 ? Number(bigLen.value) || 0 : 0));
      }
      rows = out; drawRows();
    };
    mount(bellsBox,
      usesDefault ? alertBox('info', t('as.stage_uses_default')) : null,
      h('div.bell-gen',
        h('div.small.muted.grow-full', t('as.bell_gen_hint')),
        field(t('as.first_start'), first), field(t('as.period_len'), len), field(t('as.break_len'), brk), field(t('as.count'), count),
        field(t('as.big_break_after'), bigAfter), field(t('as.big_break_len'), bigLen),
        h('button.btn', { type: 'button', onclick: fill, style: { alignSelf: 'flex-end' } }, icon('refresh'), t('as.fill'))),
      tableBox,
      h('div.row',
        h('button.btn', { type: 'button', disabled: rows.length >= 14, onclick: () => { const last = rows[rows.length - 1]; const st = last ? addMin(last.end, 5) : '08:00'; rows.push({ start: st, end: addMin(st, 45) }); drawRows(); } }, icon('plus'), t('as.add_period')),
        h('span.spacer'),
        h('button.btn.btn-primary', {
          type: 'button',
          onclick: (e) => busy(e.currentTarget, async () => {
            try {
              await api('/scheduling/bells', { method: 'PUT', body: { stage_id: scope || null, periods: rows.map((r, i) => ({ period_no: i + 1, starts_at: r.start, ends_at: r.end })) } });
              toast(t('as.bells_saved'), 'success');
              await refresh();
              drawBells();
            } catch (er) { toastError(er); }
          }),
        }, icon('check'), scope ? t('as.save_stage_bells') : t('as.save_bells'))));
  };
  scopeSel.onchange = () => { scope = scopeSel.value; drawBells(); };
  drawBells();

  mount(el,
    card(cardHead(t('as.school_days')),
      h('div.card-body.stack',
        h('div.day-toggles', dayBoxes.map(({ d, cb }) => h('label.day-chip', cb, h('span', dayName(d))))),
        h('div.form-grid', field(t('as.max_subs_day'), maxSubs, { hint: t('as.max_subs_hint') }), h('div.field', { style: { justifyContent: 'flex-end' } }, notifyParents)),
        h('div.row', h('span.small.muted.grow', t('as.week_hint', { days: fmtNum(s.school_days.length), periods: fmtNum(bellsFor(s, null).length), total: fmtNum(s.school_days.length * bellsFor(s, null).length) })), saveWeek))),
    card(cardHead(t('as.bells'), field(null, scopeSel)),
      h('div.card-body.stack', h('div.small.muted', t('as.bells_hint')), bellsBox)));
}

// ------------------------------------------------------------------ step 2: subject plans per class
async function stepPlans(el, data, refresh) {
  if (!data.classes.length) {
    mount(el, card(emptyState(t('as.no_classes'), { iconName: 'layers', text: t('as.no_classes_hint'), action: h('a.btn', { href: '#/structure/classes' }, t('nav.structure')) })));
    return;
  }
  const assignments = await api('/teacher-assignments').catch(() => []);
  const days = data.settings.school_days.length;
  const capOf = (c) => days * bellsFor(data.settings, c.stage_id).length;
  const totalOf = (classId) => data.plans.filter((p) => p.class_id === classId).reduce((a, p) => a + p.periods_per_week, 0);
  let classId = data.classes[0].id;
  const classSel = select([]);
  const fillClassSel = () => {
    mount(classSel, data.classes.map((c) => h('option', { value: c.id }, `${c.name} (${fmtNum(totalOf(c.id))}/${fmtNum(capOf(c))})`)));
    classSel.value = classId;
  };
  fillClassSel();
  const box = h('div');
  const draw = () => {
    const cls = data.classes.find((c) => c.id === classId);
    const capacity = capOf(cls);
    let rows = data.plans.filter((p) => p.class_id === classId).map((p) => ({
      subject_id: p.subject_id, subject_name: p.subject_name, periods_per_week: p.periods_per_week, max_per_day: p.max_per_day,
      allow_double: p.allow_double, room_kind: p.room_kind || '', prefer_morning: p.prefer_morning,
    }));
    const sectionIds = new Set(data.sections.filter((s) => s.class_id === classId).map((s) => s.id));
    const teachersOf = (subjectId) => [...new Set(assignments.filter((a) => sectionIds.has(a.section_id) && a.subject_id === subjectId).map((a) => a.teacher_name))];
    const capBox = h('div');
    const tbody = h('tbody');
    const addSel = select([]);
    const redrawCap = () => mount(capBox, capacityBar(rows.reduce((a, r) => a + (Number(r.periods_per_week) || 0), 0), capacity));
    const drawRows = () => {
      mount(tbody, rows.length ? rows.map((r, i) => {
        const ppw = input({ type: 'number', min: 1, max: 30, value: r.periods_per_week, class: 'input-sm num-in', 'aria-label': `${r.subject_name} · ${t('as.ppw')}` });
        const mpd = input({ type: 'number', min: 1, max: 8, value: r.max_per_day, class: 'input-sm num-in', 'aria-label': `${r.subject_name} · ${t('as.max_day')}` });
        ppw.oninput = () => {
          r.periods_per_week = Number(ppw.value) || 0;
          // keep the plan feasible: enough lessons per day to fit the week
          const need = Math.min(8, Math.ceil(r.periods_per_week / Math.max(1, days)));
          if (need > r.max_per_day) { r.max_per_day = need; mpd.value = need; }
          redrawCap();
        };
        mpd.oninput = () => { r.max_per_day = Number(mpd.value) || 1; };
        const dbl = h('input', { type: 'checkbox', checked: r.allow_double, 'aria-label': t('as.double'), onchange: (e) => { r.allow_double = e.target.checked; } });
        const morning = h('input', { type: 'checkbox', checked: r.prefer_morning, 'aria-label': t('as.morning'), onchange: (e) => { r.prefer_morning = e.target.checked; } });
        const room = select(ROOM_KINDS.map((k) => [k, tv('struct.kind', k)]), { value: r.room_kind || '', placeholder: t('as.any_room'), class: 'input-sm' });
        room.onchange = () => { r.room_kind = room.value; };
        const tn = teachersOf(r.subject_id);
        return h('tr',
          h('td', cellTitle(r.subject_name, tn.length ? tn.join('، ') : null), tn.length ? null : h('div.cell-sub.text-warning', t('as.no_teacher_yet'))),
          h('td', ppw), h('td', mpd), h('td.center', dbl), h('td', room), h('td.center', morning),
          h('td.actions', h('button.btn.btn-sm', { type: 'button', title: t('common.delete'), onclick: () => { rows.splice(i, 1); drawRows(); } }, icon('trash'))));
      }) : h('tr', h('td', { colspan: 7 }, emptyState(t('as.plan_empty'), { iconName: 'book' }))));
      const used = new Set(rows.map((r) => r.subject_id));
      mount(addSel, h('option', { value: '' }, t('as.add_subject')), data.subjects.filter((s) => !used.has(s.id)).map((s) => h('option', { value: s.id }, s.name)));
      redrawCap();
    };
    addSel.onchange = () => {
      const s = data.subjects.find((x) => x.id === addSel.value);
      if (s) rows.push({ subject_id: s.id, subject_name: s.name, periods_per_week: 2, max_per_day: 1, allow_double: false, room_kind: '', prefer_morning: false });
      drawRows();
    };
    const others = data.classes.filter((c) => c.id !== classId && data.plans.some((p) => p.class_id === c.id));
    const copySel = select(others.map((c) => [c.id, c.name]), { placeholder: t('as.copy_from'), class: 'input-sm' });
    copySel.onchange = () => {
      if (!copySel.value) return;
      rows = data.plans.filter((p) => p.class_id === copySel.value).map((p) => ({ subject_id: p.subject_id, subject_name: p.subject_name, periods_per_week: p.periods_per_week, max_per_day: p.max_per_day, allow_double: p.allow_double, room_kind: p.room_kind || '', prefer_morning: p.prefer_morning }));
      copySel.value = '';
      drawRows();
    };
    const save = h('button.btn.btn-primary', {
      type: 'button',
      onclick: (e) => busy(e.currentTarget, async () => {
        try {
          const r = await api(`/scheduling/plans/${classId}`, {
            method: 'PUT',
            body: { subjects: rows.filter((x) => Number(x.periods_per_week) > 0).map((x) => ({ subject_id: x.subject_id, periods_per_week: Number(x.periods_per_week), max_per_day: Number(x.max_per_day) || 1, allow_double: x.allow_double, room_kind: x.room_kind || null, prefer_morning: x.prefer_morning })) },
          });
          toast(t('as.plan_saved', { total: fmtNum(r.total_periods), capacity: fmtNum(r.week_capacity) }), r.total_periods > r.week_capacity ? 'error' : 'success');
          data.plans = await api('/scheduling/plans');
          fillClassSel();
        } catch (er) { toastError(er); }
      }),
    }, icon('check'), t('as.save_plan'));
    mount(box,
      h('div.card-body.stack',
        capBox,
        h('div.table-wrap', h('table.table.plan-table',
          h('thead', h('tr', h('th', t('tt.subject')), h('th', t('as.ppw')), h('th', t('as.max_day')), h('th.center', t('as.double')), h('th', t('as.room_kind')), h('th.center', t('as.morning')), h('th'))),
          tbody)),
        h('div.row', addSel, others.length ? copySel : null, h('span.spacer'), save),
        h('div.small.muted', icon('info'), ' ', t('as.plan_hint'))));
    drawRows();
  };
  classSel.onchange = () => { classId = classSel.value; draw(); };
  mount(el, card(cardHead(t('as.plans'), field(null, classSel)), box));
  draw();
  void refresh;
}

// ------------------------------------------------------------------ step 3: teacher constraints
async function stepTeachers(el, data) {
  const listBox = h('div');
  const reload = () => load(listBox, async () => {
    const rows = await api('/scheduling/teachers');
    return table([
      { label: t('struct.teacher'), render: (r) => h('strong', r.full_name) },
      {
        label: t('as.load'), render: (r) => {
          const max = r.max_periods_per_week;
          const over = max != null && r.planned_load > max;
          return h('div', h('span', { class: over ? 'text-danger' : null }, max != null ? `${fmtNum(r.planned_load)} / ${fmtNum(max)}` : fmtNum(r.planned_load)),
            h('div.cell-sub', t('as.scheduled_n', { n: fmtNum(r.scheduled_load) })),
            over ? badge(t('as.over_limit'), 'danger') : null);
        },
      },
      { label: t('as.max_day'), num: true, render: (r) => (r.max_periods_per_day ?? h('span.muted', '—')) },
      { label: t('as.work_days'), render: (r) => (r.work_days ? h('div.chips', r.work_days.map((d) => badge(dayName(d, 'short'), 'outline plain'))) : h('span.muted', t('as.all_days'))) },
      { label: t('as.unavailable'), render: (r) => (r.unavailable.length ? badge(t('as.n_blocked', { n: fmtNum(r.unavailable.length) }), 'warning') : h('span.muted', '—')) },
      { label: '', class: 'actions', render: (r) => h('button.btn.btn-sm', { type: 'button', onclick: () => editTeacher(data, r, reload) }, icon('edit'), t('as.constraints')) },
    ], rows, { onRow: (r) => editTeacher(data, r, reload), empty: emptyState(t('as.no_teachers'), { iconName: 'user' }) });
  });
  mount(el, card(cardHead(t('as.teachers'), h('a.btn.btn-sm', { href: '#/structure/assignments' }, icon('clipboard'), t('struct.teacher_assignments'))),
    h('div.card-body.small.muted', icon('info'), ' ', t('as.teachers_hint')), listBox));
  await reload();
}

function editTeacher(data, r, after) {
  const school = data.settings.school_days;
  const periods = bellsFor(data.settings, null).length;
  const maxWeek = input({ type: 'number', min: 0, max: 60, value: r.max_periods_per_week ?? '', placeholder: t('as.no_limit') });
  const maxDay = input({ type: 'number', min: 0, max: 14, value: r.max_periods_per_day ?? '', placeholder: t('as.no_limit') });
  const work = new Set(r.work_days || school);
  const blocked = new Map(r.unavailable.map((u) => [`${u.day_of_week}|${u.period_no ?? '*'}`, u.note || '']));
  const note = input({ placeholder: t('as.note_ph'), value: r.unavailable.find((u) => u.note)?.note || '' });
  const workBox = h('div.day-toggles');
  const gridBox = h('div.tt-wrap');
  const drawWork = () => mount(workBox, school.map((d) => h('label.day-chip', h('input', { type: 'checkbox', checked: work.has(d), onchange: (e) => { if (e.target.checked) work.add(d); else work.delete(d); drawGrid(); } }), h('span', dayName(d)))));
  const drawGrid = () => {
    const grid = h('div.ugrid', { style: { gridTemplateColumns: `52px repeat(${school.length}, minmax(74px, 1fr))` } }, h('div'));
    for (const d of school) {
      const whole = blocked.has(`${d}|*`);
      grid.append(h('button.ug-h', {
        type: 'button', class: [whole ? 'off' : '', work.has(d) ? '' : 'nowork'].filter(Boolean).join(' ') || null, disabled: !work.has(d),
        title: t('as.toggle_day'), 'aria-pressed': whole ? 'true' : 'false',
        onclick: () => { if (whole) blocked.delete(`${d}|*`); else blocked.set(`${d}|*`, ''); drawGrid(); },
      }, dayName(d, 'short'), whole ? h('span.small', ` · ${t('as.whole_day')}`) : null));
    }
    for (let p = 1; p <= periods; p++) {
      grid.append(h('div.ug-p', fmtNum(p)));
      for (const d of school) {
        const nowork = !work.has(d);
        const whole = blocked.has(`${d}|*`);
        const off = blocked.has(`${d}|${p}`);
        grid.append(h('button.ug-cell', {
          type: 'button', disabled: nowork || whole,
          class: nowork ? 'nowork' : whole || off ? 'off' : null, 'aria-pressed': off ? 'true' : 'false',
          'aria-label': `${dayName(d)} · ${t('tt.period')} ${p}`,
          onclick: () => { if (off) blocked.delete(`${d}|${p}`); else blocked.set(`${d}|${p}`, ''); drawGrid(); },
        }, nowork ? t('as.no_work') : whole || off ? t('as.blocked') : t('as.free')));
      }
    }
    mount(gridBox, grid);
  };
  drawWork(); drawGrid();
  formModal({
    title: `${t('as.constraints')} · ${r.full_name}`, size: 'lg',
    body: [
      h('div.form-grid', field(t('as.max_week'), maxWeek, { hint: t('as.planned_n', { n: fmtNum(r.planned_load) }) }), field(t('as.max_day'), maxDay)),
      h('div.field', h('div.label', t('as.work_days')), workBox),
      h('div.field', h('div.label', t('as.unavailable_grid')), h('div.small.muted', t('as.grid_hint')), gridBox,
        h('div.legend', h('span', h('i.lg-free'), t('as.free')), h('span', h('i.lg-off'), t('as.blocked')), h('span', h('i.lg-nowork'), t('as.no_work')))),
      field(t('as.note'), note),
    ],
    onSubmit: async () => {
      const wd = school.filter((d) => work.has(d));
      const unavailable = [...blocked.keys()].map((k) => {
        const [d, p] = k.split('|');
        return { day_of_week: Number(d), period_no: p === '*' ? null : Number(p), note: note.value.trim() || undefined };
      }).filter((u) => wd.includes(u.day_of_week));
      await api(`/scheduling/teachers/${r.id}`, {
        method: 'PUT',
        body: {
          max_periods_per_week: maxWeek.value === '' ? null : Number(maxWeek.value),
          max_periods_per_day: maxDay.value === '' ? null : Number(maxDay.value),
          work_days: wd.length === school.length ? null : wd,
          unavailable,
        },
      });
      toast(t('common.saved'), 'success');
      after();
    },
  });
}

// ------------------------------------------------------------------ step 4: check + generate
async function stepGenerate(el, data) {
  if (!data.sections.length) { mount(el, card(emptyState(t('tt.no_sections'), { iconName: 'layers' }))); return; }
  let all = true;
  const chosen = new Set();
  let scope = 'weekly';
  const weekIn = input({ type: 'date', value: weekStartOf(today(7)), min: weekStartOf(today()) });
  const weekText = h('span.small.muted');
  const quality = select([['1500', t('as.q_fast')], ['4000', t('as.q_normal')], ['10000', t('as.q_thorough')]], { value: '4000' });
  const pickBox = h('div');
  const scopeBox = h('div.row');
  const checkBox = h('div');
  const runBox = h('div');
  const histBox = h('div');
  let lastParams = null;

  const byClass = data.classes.map((c) => ({ c, secs: data.sections.filter((s) => s.class_id === c.id) })).filter((x) => x.secs.length);
  const drawPick = () => mount(pickBox,
    h('div.segmented', { role: 'group' },
      h('button', { type: 'button', class: all ? 'on' : null, onclick: () => { all = true; drawPick(); } }, t('as.all_classes')),
      h('button', { type: 'button', class: all ? null : 'on', onclick: () => { all = false; drawPick(); } }, t('as.some_classes'))),
    all ? null : h('div.pick-classes', byClass.map(({ c, secs }) => {
      const allOn = secs.every((s) => chosen.has(s.id));
      return h('div.pick-class',
        h('label.check', h('input', { type: 'checkbox', checked: allOn, onchange: (e) => { for (const s of secs) { if (e.target.checked) chosen.add(s.id); else chosen.delete(s.id); } drawPick(); } }), h('strong', c.name)),
        h('div.chips', secs.map((s) => h('label.check.small', h('input', { type: 'checkbox', checked: chosen.has(s.id), onchange: (e) => { if (e.target.checked) chosen.add(s.id); else chosen.delete(s.id); drawPick(); } }), h('span', s.name)))));
    })));
  const drawScope = () => {
    weekIn.value = weekStartOf(weekIn.value || today());
    weekText.textContent = t('as.week_range', { from: fmtDate(weekIn.value), to: fmtDate(shiftDate(weekIn.value, 6)) });
    mount(scopeBox,
      h('div.segmented', { role: 'group' },
        h('button', { type: 'button', class: scope === 'weekly' ? 'on' : null, onclick: () => { scope = 'weekly'; drawScope(); } }, t('as.scope_weekly')),
        h('button', { type: 'button', class: scope === 'week' ? 'on' : null, onclick: () => { scope = 'week'; drawScope(); } }, t('as.scope_week'))),
      scope === 'week' ? [weekIn, weekText] : h('span.small.muted', t('as.scope_weekly_hint')));
  };
  weekIn.onchange = drawScope;
  drawPick(); drawScope();

  const sectionIds = () => (all ? undefined : [...chosen]);
  const ensurePick = () => { if (!all && !chosen.size) { toast(t('as.pick_classes'), 'error'); return false; } return true; };

  const runCheck = async () => {
    if (!ensurePick()) return;
    mount(checkBox, card(loading(t('as.checking'))));
    try {
      const r = await api('/scheduling/check', { method: 'POST', body: { section_ids: sectionIds() } });
      const blocking = r.warnings.filter((w) => w.code !== 'no_teacher');
      mount(checkBox, card(cardHead(t('as.check_result'), badge(t('as.would_place', { placed: fmtNum(r.would_place), required: fmtNum(r.required) }), r.would_place >= r.required ? 'success' : 'warning')),
        h('div.card-body.stack',
          blocking.length ? alertBox('warning', t('as.check_problems', { n: fmtNum(blocking.length) })) : alertBox('success', t('as.check_ok')),
          warningList(r.warnings),
          h('div.section-title', t('as.sections_load')),
          h('div.sec-load', r.sections.map((s) => h('div.sec-load-row', h('div.sl-name', s.name), capacityBar(s.required, s.capacity)))))));
    } catch (e) { mount(checkBox, card(errorState(e))); }
  };

  const runGenerate = async (params) => {
    if (!params && !ensurePick()) return;
    const body = params || { section_ids: sectionIds(), scope, week_start: scope === 'week' ? weekIn.value : undefined, time_limit_ms: Number(quality.value) };
    lastParams = body;
    const fillBar = h('div.bar-fill.gen-fill');
    mount(runBox, card(h('div.card-body.gen-progress',
      h('div.row', h('div.spinner.sm'), h('strong', t('as.generating')), h('span.spacer'), h('span.small.muted', t('as.generating_hint', { s: fmtNum(Math.round(body.time_limit_ms / 1000)) }))),
      h('div.bar-track', fillBar))));
    runBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    fillBar.style.transition = `width ${body.time_limit_ms}ms linear`;
    requestAnimationFrame(() => requestAnimationFrame(() => { fillBar.style.width = '92%'; }));
    try {
      const run = await api('/scheduling/generate', { method: 'POST', body });
      showRun(run);
      drawHistory();
    } catch (e) { mount(runBox, card(h('div.card-body', formError(e)))); }
  };

  const showRun = (run) => {
    mount(runBox, runView(data, run, {
      regenerate: () => runGenerate(lastParams || { section_ids: run.section_ids, scope: run.scope, week_start: run.week_start || undefined, time_limit_ms: 4000 }),
      changed: () => drawHistory(),
    }));
    runBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const drawHistory = () => load(histBox, async () => {
    const runs = await api('/scheduling/runs');
    return table([
      { label: t('as.run_at'), render: (r) => cellTitle(fmtDateTime(r.created_at), r.created_by_name) },
      { label: t('as.scope'), render: (r) => (r.scope === 'week' ? t('as.week_of', { d: fmtDate(r.week_start) }) : t('as.scope_weekly')) },
      { label: t('as.sections'), num: true, render: (r) => fmtNum(r.sections) },
      { label: t('as.placed'), num: true, render: (r) => t('as.n_of', { a: fmtNum(r.stats?.placed), b: fmtNum(r.stats?.required) }) },
      { label: t('as.unplaced'), num: true, render: (r) => (r.unplaced_count ? h('span.text-danger', fmtNum(r.unplaced_count)) : '0') },
      { label: t('abs.status'), render: (r) => badge(tv('as.run_status', r.status), { draft: 'warning', applied: 'success', discarded: '' }[r.status] ?? '') },
    ], runs, {
      onRow: async (r) => { mount(runBox, card(loading())); try { showRun(await api(`/scheduling/runs/${r.id}`)); } catch (e) { mount(runBox, card(errorState(e))); } },
      empty: emptyState(t('as.no_runs'), { iconName: 'zap' }),
    });
  });

  mount(el,
    card(cardHead(t('as.gen_setup')),
      h('div.card-body.stack',
        h('div.field', h('div.label', t('as.which_classes')), pickBox),
        h('div.field', h('div.label', t('as.scope')), scopeBox),
        h('div.row', field(t('as.quality'), quality, { hint: t('as.quality_hint') })),
        h('div.row',
          h('button.btn', { type: 'button', onclick: (e) => busy(e.currentTarget, runCheck) }, icon('checkSquare'), t('as.check')),
          h('span.spacer'),
          h('button.btn.btn-primary.btn-lg', { type: 'button', onclick: (e) => busy(e.currentTarget, () => runGenerate()) }, icon('zap'), t('as.generate'))))),
    checkBox, runBox,
    card(cardHead(t('as.history')), histBox));
  await drawHistory();
}

function runView(data, run, { regenerate, changed }) {
  const st = run.stats || {};
  const box = h('div.stack');
  const sectionsInRun = [...new Map(run.periods.map((p) => [p.section_id, p.section_name])).entries()];
  const teachersInRun = [...new Map(run.periods.filter((p) => p.teacher_user_id).map((p) => [p.teacher_user_id, p.teacher_name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  let mode = 'class';
  let target = sectionsInRun[0]?.[0] || '';
  const targetSel = select([]);
  const gridBox = h('div');
  const modeBox = h('div');
  const drawGrid = () => {
    const opts = mode === 'class' ? sectionsInRun : teachersInRun;
    if (!opts.some(([id]) => id === target)) target = opts[0]?.[0] || '';
    mount(targetSel, opts.map(([id, name]) => h('option', { value: id }, name)));
    targetSel.value = target;
    mount(modeBox, h('div.segmented', { role: 'group' },
      h('button', { type: 'button', class: mode === 'class' ? 'on' : null, onclick: () => { mode = 'class'; drawGrid(); } }, icon('layers'), ' ', t('as.by_class')),
      h('button', { type: 'button', class: mode === 'teacher' ? 'on' : null, onclick: () => { mode = 'teacher'; drawGrid(); } }, icon('user'), ' ', t('as.by_teacher'))));
    const rows = run.periods.filter((p) => (mode === 'class' ? p.section_id === target : p.teacher_user_id === target));
    const days = data.settings.school_days.length ? [...new Set([...data.settings.school_days, ...rows.map((p) => p.day_of_week)])].sort((a, b) => a - b) : [0, 1, 2, 3, 4];
    const maxNo = Math.max(1, ...rows.map((p) => p.period_no), ...(mode === 'class' ? [] : [bellsFor(data.settings, null).length]));
    const grid = h('div.tt.tt-draft', { style: { gridTemplateColumns: `56px repeat(${days.length}, minmax(112px, 1fr))` } }, h('div'), days.map((d) => h('div.tt-h', dayName(d))));
    for (let n = 1; n <= maxNo; n++) {
      grid.append(h('div.tt-p', fmtNum(n)));
      for (const d of days) {
        const p = rows.find((x) => x.day_of_week === d && x.period_no === n);
        grid.append(p ? h('div.tt-cell.filled', { class: p.locked ? 'locked' : null, style: `--subj-hue: ${hue(p.subject_name)}` },
          h('span.subj', p.subject_name, p.locked ? h('span.lock-ic', { title: t('tt.locked') }, icon('lock')) : null),
          h('span', mode === 'class' ? (p.teacher_name || h('span.muted', t('tt.no_teacher'))) : p.section_name),
          p.room_name ? h('span.small.muted', p.room_name) : null,
          h('span.time', `${fmtTime(p.starts_at)} – ${fmtTime(p.ends_at)}`)) : h('div.tt-cell.empty-cell'));
      }
    }
    mount(gridBox, rows.length ? h('div.tt-wrap', grid) : emptyState(t('as.grid_empty'), { iconName: 'calendar' }));
  };
  targetSel.onchange = () => { target = targetSel.value; drawGrid(); };

  const actions = h('div.row');
  const msg = h('div');
  const drawActions = () => mount(actions,
    badge(tv('as.run_status', run.status), { draft: 'warning', applied: 'success', discarded: '' }[run.status] ?? ''),
    h('span.small.muted', run.scope === 'week' ? t('as.week_of', { d: fmtDate(run.week_start) }) : t('as.scope_weekly')),
    h('span.spacer'),
    h('button.btn', { type: 'button', onclick: regenerate }, icon('refresh'), t('as.regenerate')),
    run.status === 'draft' ? h('button.btn.btn-danger', { type: 'button', onclick: (e) => busy(e.currentTarget, discard) }, icon('x'), t('as.discard')) : null,
    run.status === 'draft' ? h('button.btn.btn-success', { type: 'button', onclick: (e) => busy(e.currentTarget, apply) }, icon('check'), t('as.apply')) : null);
  const apply = async () => {
    const text = run.scope === 'week' ? t('as.apply_week_confirm', { d: fmtDate(run.week_start) }) : t('as.apply_confirm', { n: fmtNum(sectionsInRun.length) });
    if (!(await confirmDialog(text, { okLabel: t('as.apply') }))) return;
    try {
      const r = await api(`/scheduling/runs/${run.id}/apply`, { method: 'POST' });
      run.status = 'applied';
      toast(t('as.applied', { periods: fmtNum(r.periods), sections: fmtNum(r.sections) }), 'success');
      mount(msg, alertBox('success', t('as.applied', { periods: fmtNum(r.periods), sections: fmtNum(r.sections) }), ' ', h('a', { href: `#/timetable?section=${sectionsInRun[0]?.[0] || ''}` }, t('as.open_timetable'))));
      drawActions(); changed();
    } catch (e) {
      if (e.code === 'stale_run') mount(msg, alertBox('warning', t('err.stale_run'), ' ', h('button.btn.btn-sm', { type: 'button', onclick: regenerate }, icon('refresh'), t('as.regenerate'))));
      else toastError(e);
      if (e.code === 'run_not_draft') { try { Object.assign(run, await api(`/scheduling/runs/${run.id}`)); drawActions(); } catch { /* ignore */ } }
    }
  };
  const discard = async () => {
    try { await api(`/scheduling/runs/${run.id}/discard`, { method: 'POST' }); run.status = 'discarded'; toast(t('as.discarded'), 'info'); drawActions(); changed(); } catch (e) { toastError(e); }
  };
  drawActions();
  drawGrid();

  const unplaced = run.unplaced || [];
  mount(box,
    card(cardHead(t('as.draft_title'), actions),
      h('div.card-body.stack',
        msg,
        h('div.cards',
          statCard({ label: t('as.required'), value: st.required, iconName: 'list' }),
          statCard({ label: t('as.placed'), value: st.placed, iconName: 'check', tone: 'success' }),
          statCard({ label: t('as.unplaced'), value: st.unplaced, iconName: 'alert', tone: st.unplaced ? 'danger' : 'success' }),
          statCard({ label: t('as.penalty'), value: st.penalty, iconName: 'activity', tone: 'info', sub: t('as.penalty_hint') })),
        st.unplaced ? alertBox('warning', t('as.unplaced_hint', { n: fmtNum(st.unplaced) })) : alertBox('success', t('as.all_placed')))),
    unplaced.length ? card(cardHead(t('as.unplaced_list')), table([
      { label: t('struct.section'), render: (u) => u.section_name },
      { label: t('tt.subject'), render: (u) => cellTitle(u.subject_name, u.teacher_name || t('tt.no_teacher')) },
      { label: t('as.missing'), num: true, render: (u) => h('strong.text-danger', fmtNum(u.missing)) },
      { label: t('as.reasons'), render: (u) => h('div.stack-sm', (u.reasons || []).map((c) => h('span.small', '• ', t(`as.r.${c}`)))) },
    ], unplaced)) : null,
    run.warnings?.length ? card(cardHead(t('as.warnings')), h('div.card-body', warningList(run.warnings))) : null,
    card(cardHead(t('as.draft_grid'), modeBox, field(null, targetSel)), h('div.card-body', gridBox)));
  return box;
}

/** Stable pastel hue per subject name so a subject keeps its colour across the grid. */
export function hue(name) {
  let x = 0;
  for (const ch of String(name || '')) x = (x * 31 + ch.charCodeAt(0)) % 360;
  return String(x);
}
