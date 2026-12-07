// Teacher absences and substitute teachers: record an absence (covers are found automatically),
// day view of substitutions with ranked candidates, free periods, absences list.
import { refreshBadges } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { dayName, fmtDate, fmtDateLong, fmtNum, fmtTime, t, tv } from '../i18n.js';
import { can, lookups } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load,
  modal, pageHead, select, statCard, table, tabs, textarea, toast, toastError, today,
} from '../ui.js';
import { bellsFor } from './autoschedule.js';

const SUB_TONE = { open: 'warning', assigned: 'success', free_period: 'info', cancelled: '' };
export const subBadge = (status) => badge(tv('sub.status', status), SUB_TONE[status] ?? '');
const shiftDate = (s, n) => { const d = new Date(`${s}T12:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export async function render(el, ctx) {
  document.title = `${t('nav.substitutions')} · ${t('app.name')}`;
  const manage = can('timetable.manage');
  let tab = ctx.query.tab === 'absences' ? 'absences' : 'day';
  let date = /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date || '') ? ctx.query.date : today();
  const tabsBox = h('div');
  const body = h('div');
  const setUrl = () => history.replaceState(null, '', `#/substitutions?tab=${tab}${tab === 'day' ? `&date=${date}` : ''}`);
  const drawTabs = () => mount(tabsBox, tabs([
    { id: 'day', label: t('sub.tab_day'), icon: 'calendar' },
    { id: 'absences', label: t('sub.tab_absences'), icon: 'userX' },
  ], tab, (id) => { tab = id; setUrl(); drawTabs(); draw(); }));
  const draw = () => (tab === 'day' ? dayView(body, { manage, getDate: () => date, setDate: (d) => { date = d; setUrl(); } }) : absencesView(body, { manage, openDay: (d) => { date = d; tab = 'day'; setUrl(); drawTabs(); draw(); } }));
  const openDay = (d) => { date = d; tab = 'day'; setUrl(); drawTabs(); draw(); };

  mount(el,
    pageHead(t('nav.substitutions'), {
      sub: t('sub.sub'),
      actions: manage ? [
        h('button.btn', { type: 'button', onclick: () => autoAssignDialog(date, draw) }, icon('zap'), t('sub.auto_assign')),
        h('button.btn.btn-primary', { type: 'button', onclick: () => recordAbsence(openDay) }, icon('userX'), t('sub.record')),
      ] : null,
    }),
    card(tabsBox, body));
  drawTabs();
  await draw();
}

// ------------------------------------------------------------------ day view
async function dayView(el, { manage, getDate, setDate }) {
  const dateIn = input({ type: 'date', value: getDate() });
  let status = '';
  const listBox = h('div');
  const statsBox = h('div');
  const statusBox = h('div.chips');
  const move = (n) => { dateIn.value = shiftDate(dateIn.value || today(), n); change(); };
  const change = () => { setDate(dateIn.value || today()); reload(); };
  dateIn.onchange = change;
  let rows = [];
  const drawList = () => {
    const shown = status ? rows.filter((r) => r.status === status) : rows.filter((r) => r.status !== 'cancelled');
    const count = (s) => rows.filter((r) => r.status === s).length;
    mount(statusBox, ['', 'open', 'assigned', 'free_period', 'cancelled'].map((s) => h('button.chip-btn', {
      type: 'button', class: status === s ? 'on' : null, onclick: () => { status = s; drawList(); },
    }, s ? tv('sub.status', s) : t('common.all'), h('span.count', fmtNum(s ? count(s) : rows.length - count('cancelled'))))));
    mount(statsBox, h('div.cards.cards-sm',
      statCard({ label: t('sub.lessons'), value: rows.filter((r) => r.status !== 'cancelled').length, iconName: 'calendar' }),
      statCard({ label: tv('sub.status', 'assigned'), value: count('assigned'), iconName: 'check', tone: 'success' }),
      statCard({ label: tv('sub.status', 'open'), value: count('open'), iconName: 'alert', tone: count('open') ? 'warning' : 'success' }),
      statCard({ label: tv('sub.status', 'free_period'), value: count('free_period'), iconName: 'clock', tone: 'info' })));
    mount(listBox, table([
      { label: t('tt.period'), render: (r) => h('div', h('strong', fmtNum(r.period_no)), h('div.cell-sub', h('span.ltr', `${fmtTime(r.starts_at)}–${fmtTime(r.ends_at)}`))) },
      { label: t('struct.section'), render: (r) => cellTitle(r.section_name, r.subject_name) },
      { label: t('sub.absent_teacher'), render: (r) => r.original_teacher_name },
      { label: t('sub.substitute'), render: (r) => (r.status === 'assigned' ? h('strong', r.substitute_name) : r.status === 'free_period' ? h('span.muted', r.note || t('sub.free_note_none')) : h('span.muted', '—')) },
      { label: t('abs.status'), render: (r) => subBadge(r.status) },
      manage ? {
        label: '', class: 'actions', render: (r) => (r.status === 'cancelled' ? null : h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          h('button.btn.btn-sm', { type: 'button', class: r.status === 'open' ? 'btn-primary' : null, onclick: () => candidatesDialog(r, reload) }, icon('users'), r.status === 'assigned' ? t('sub.change') : t('sub.choose'))
          , r.status !== 'free_period' ? h('button.btn.btn-sm', { type: 'button', onclick: () => freeDialog(r, reload) }, icon('clock'), t('sub.free')) : null)),
      } : null,
    ].filter(Boolean), shown, { empty: emptyState(t('sub.none_day'), { iconName: 'calendar', text: t('sub.none_day_hint') }), rowClass: (r) => (r.status === 'open' ? 'row-warn' : '') }));
  };
  const reload = () => load(listBox, async () => {
    rows = await api('/substitutions', { query: { date: dateIn.value || today() } });
    drawList();
    refreshBadges();
  });
  mount(el,
    h('div.filters',
      h('button.btn.btn-icon', { type: 'button', 'aria-label': t('sub.prev_day'), onclick: () => move(-1) }, icon('back', 'flip-rtl')),
      field(t('tt.date'), dateIn),
      h('button.btn.btn-icon', { type: 'button', 'aria-label': t('sub.next_day'), onclick: () => move(1) }, icon('chevron', 'flip-rtl')),
      h('button.btn', { type: 'button', onclick: () => { dateIn.value = today(); change(); } }, t('sub.today')),
      h('span.spacer'), statusBox),
    h('div.card-body', statsBox),
    listBox);
  await reload();
}

function candidatesDialog(sub, after) {
  const listBox = h('div.cand-list');
  const m = modal({
    title: t('sub.candidates_title'), size: 'lg',
    body: [
      h('div.sub-head',
        h('div', h('div.cell-title', `${sub.section_name} · ${sub.subject_name}`),
          h('div.cell-sub', `${fmtDateLong(sub.date)} · ${t('tt.period')} ${fmtNum(sub.period_no)} · `, h('span.ltr', `${fmtTime(sub.starts_at)}–${fmtTime(sub.ends_at)}`))),
        h('div.small.muted', t('sub.instead_of', { name: sub.original_teacher_name })),
        subBadge(sub.status)),
      h('div.small.muted', t('sub.ranking_hint')),
      listBox,
    ],
    actions: (close) => [
      h('button.btn', { type: 'button', onclick: () => { close(); freeDialog(sub, after); } }, icon('clock'), t('sub.free')),
      h('button.btn', { type: 'button', onclick: close }, t('common.close')),
    ],
  });
  load(listBox, async () => {
    const cands = await api(`/substitutions/${sub.id}/candidates`);
    if (!cands.length) return emptyState(t('sub.no_candidates'), { iconName: 'users', text: t('sub.no_candidates_hint') });
    return cands.map((c, i) => h('div.cand', { class: c.teacher_user_id === sub.substitute_teacher_id ? 'current' : null },
      h('div.cand-rank', fmtNum(i + 1)),
      h('div.grow',
        h('div.cell-title', c.full_name, i === 0 ? badge(t('sub.best'), 'success plain') : null),
        h('div.chips',
          c.same_subject ? badge(t('sub.same_subject'), 'primary') : null,
          c.knows_section ? badge(t('sub.knows_section'), 'violet') : null,
          badge(t('sub.lessons_today', { n: fmtNum(c.lessons_today) }), 'outline plain'),
          badge(t('sub.covers_week', { n: fmtNum(c.covers_this_week) }), c.covers_this_week ? 'warning plain' : 'outline plain'))),
      c.teacher_user_id === sub.substitute_teacher_id ? badge(t('sub.current'), 'success') : h('button.btn.btn-sm.btn-primary', {
        type: 'button',
        onclick: (e) => busy(e.currentTarget, async () => {
          try {
            await api(`/substitutions/${sub.id}/assign`, { method: 'POST', body: { teacher_user_id: c.teacher_user_id } });
            toast(t('sub.assigned_to', { name: c.full_name }), 'success');
            m.close(); after();
          } catch (er) { toastError(er); if (er.code === 'teacher_not_available') { m.close(); candidatesDialog(sub, after); } }
        }),
      }, icon('check'), t('sub.assign'))));
  });
}

function freeDialog(sub, after) {
  const note = textarea({ rows: 2, placeholder: t('sub.free_note_ph') });
  formModal({
    title: t('sub.free_title'), size: 'sm', submitLabel: t('sub.free'),
    body: [h('div.small', `${sub.section_name} · ${sub.subject_name} · ${t('tt.period')} ${fmtNum(sub.period_no)}`), alertBox('info', t('sub.free_hint')), field(t('sub.free_note'), note)],
    onSubmit: async () => {
      await api(`/substitutions/${sub.id}/free`, { method: 'POST', body: { note: note.value.trim() || undefined } });
      toast(t('sub.freed'), 'success');
      after();
    },
  });
}

function autoAssignDialog(date, after) {
  const from = input({ type: 'date', value: date || today(), required: true });
  const to = input({ type: 'date', value: shiftDate(date || today(), 6), required: true });
  formModal({
    title: t('sub.auto_assign'), size: 'sm', submitLabel: t('sub.auto_assign_go'),
    body: [alertBox('info', t('sub.auto_assign_hint')), h('div.form-grid', field(t('common.from'), from, { required: true }), field(t('common.to'), to, { required: true }))],
    onSubmit: async () => {
      const r = await api('/substitutions/auto-assign', { method: 'POST', body: { from: from.value, to: to.value } });
      toast(t('sub.auto_result', { open: fmtNum(r.open), assigned: fmtNum(r.assigned), still: fmtNum(r.still_open) }), r.still_open ? 'info' : 'success', 7000);
      after();
    },
  });
}

/** "This teacher won't come": dates, all day or some periods, reason, auto-assign. */
export async function recordAbsence(openDay, preset = {}) {
  const [teachers, settings] = await Promise.all([lookups.teachers().catch(() => []), api('/scheduling/settings').catch(() => ({ bells: [], periods_per_day: 7 }))]);
  const teacher = select(teachers.map((u) => [u.id, u.full_name]), { value: preset.teacher_user_id || '', placeholder: t('common.choose') });
  const from = input({ type: 'date', value: preset.date || today(), required: true });
  const to = input({ type: 'date', value: preset.date || today(), required: true });
  from.onchange = () => { if (!to.value || to.value < from.value) to.value = from.value; };
  const allDay = checkbox(t('sub.all_day'), { checked: true });
  const n = bellsFor(settings, null).length;
  const periodChecks = Array.from({ length: n }, (_, i) => h('input', { type: 'checkbox', value: i + 1 }));
  const periodsBox = h('div.chips', { hidden: true }, periodChecks.map((cb, i) => h('label.check.period-chip', cb, h('span', fmtNum(i + 1)))));
  allDay.querySelector('input').onchange = (e) => { periodsBox.hidden = e.target.checked; };
  const reason = input({ placeholder: t('sub.reason_ph') });
  const auto = checkbox(t('sub.auto_assign_toggle'), { checked: true });
  formModal({
    title: t('sub.record'), submitLabel: t('sub.record_go'),
    body: [
      h('div.form-grid',
        field(t('struct.teacher'), teacher, { required: true, full: true }),
        field(t('common.from'), from, { required: true }),
        field(t('common.to'), to, { required: true }),
        h('div.field.full', allDay, periodsBox, h('div.hint', t('sub.periods_hint'))),
        field(t('sub.reason'), reason, { full: true }),
        h('div.full', auto, h('div.hint', t('sub.auto_assign_toggle_hint')))),
    ],
    onSubmit: async () => {
      if (!teacher.value) throw { code: 'required_fields' };
      const whole = allDay.querySelector('input').checked;
      const periods = periodChecks.filter((c) => c.checked).map((c) => Number(c.value));
      if (!whole && !periods.length) throw { code: 'sub_pick_periods' };
      const r = await api('/teacher-absences', {
        method: 'POST',
        body: { teacher_user_id: teacher.value, starts_on: from.value, ends_on: to.value, period_nos: whole ? null : periods, reason: reason.value.trim() || undefined, auto_assign: auto.querySelector('input').checked },
      });
      const name = teacher.selectedOptions[0]?.textContent || '';
      modal({
        title: t('sub.recorded'), size: 'sm',
        body: [
          h('div.cards.cards-sm',
            statCard({ label: t('sub.lessons'), value: r.lessons, iconName: 'calendar' }),
            statCard({ label: tv('sub.status', 'assigned'), value: r.assigned, iconName: 'check', tone: 'success' }),
            statCard({ label: tv('sub.status', 'open'), value: r.open, iconName: 'alert', tone: r.open ? 'warning' : 'success' })),
          r.lessons ? (r.open ? alertBox('warning', t('sub.result_open', { name, n: fmtNum(r.open) })) : alertBox('success', t('sub.result_ok', { name, n: fmtNum(r.assigned) })))
            : alertBox('info', t('sub.result_none', { name })),
        ],
        actions: (close) => [h('button.btn', { type: 'button', onclick: close }, t('common.close')),
          h('button.btn.btn-primary', { type: 'button', onclick: () => { close(); openDay(r.absence.starts_on); } }, icon('calendar'), t('sub.view_day'))],
      });
      refreshBadges();
    },
  });
}

// ------------------------------------------------------------------ absences list
async function absencesView(el, { manage, openDay }) {
  const teachers = await lookups.teachers().catch(() => []);
  const f = { from: shiftDate(today(), -30), to: '', teacher_id: '', status: 'active' };
  const fromIn = input({ type: 'date', value: f.from }); fromIn.onchange = () => { f.from = fromIn.value; reload(); };
  const toIn = input({ type: 'date', value: f.to }); toIn.onchange = () => { f.to = toIn.value; reload(); };
  const tSel = select(teachers.map((u) => [u.id, u.full_name]), { placeholder: t('struct.all_teachers') }); tSel.onchange = () => { f.teacher_id = tSel.value; reload(); };
  const sSel = select([['active', tv('sub.abs_status', 'active')], ['cancelled', tv('sub.abs_status', 'cancelled')]], { value: f.status, placeholder: t('common.all') }); sSel.onchange = () => { f.status = sSel.value; reload(); };
  const listBox = h('div');
  const cancel = async (a) => {
    if (!(await confirmDialog(t('sub.cancel_confirm', { name: a.teacher_name }), { danger: true, okLabel: t('sub.cancel_absence') }))) return;
    try { const r = await api(`/teacher-absences/${a.id}/cancel`, { method: 'POST' }); toast(t('sub.cancelled_n', { n: fmtNum(r.cancelled) }), 'success'); reload(); refreshBadges(); } catch (e) { toastError(e); }
  };
  const reload = () => load(listBox, async () => {
    const rows = await api('/teacher-absences', { query: f });
    return table([
      { label: t('struct.teacher'), render: (a) => cellTitle(a.teacher_name, a.reason) },
      { label: t('sub.dates'), render: (a) => (a.starts_on === a.ends_on ? fmtDate(a.starts_on) : `${fmtDate(a.starts_on)} → ${fmtDate(a.ends_on)}`) },
      { label: t('sub.periods'), render: (a) => (a.period_nos?.length ? a.period_nos.map((p) => fmtNum(p)).join('، ') : t('sub.all_day')) },
      { label: t('sub.lessons'), num: true, render: (a) => fmtNum(a.lessons) },
      { label: tv('sub.status', 'assigned'), num: true, render: (a) => h('span', { class: 'text-success' }, fmtNum(a.covered)) },
      { label: tv('sub.status', 'open'), num: true, render: (a) => (a.open ? h('strong.text-danger', fmtNum(a.open)) : '0') },
      { label: t('abs.status'), render: (a) => badge(tv('sub.abs_status', a.status), a.status === 'active' ? 'info' : '') },
      { label: t('sub.by'), render: (a) => cellTitle(a.created_by_name, tv('sub.source', a.source)) },
      {
        label: '', class: 'actions', render: (a) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          h('button.btn.btn-sm', { type: 'button', onclick: () => openDay(a.starts_on) }, icon('calendar'), t('sub.view_day')),
          manage && a.status === 'active' ? h('button.btn.btn-sm', { type: 'button', onclick: () => cancel(a) }, icon('x'), t('sub.cancel_absence')) : null),
      },
    ], rows, { empty: emptyState(t('sub.no_absences'), { iconName: 'userX' }) });
  });
  mount(el,
    h('div.filters', field(t('common.from'), fromIn), field(t('common.to'), toIn), field(t('struct.teacher'), tSel), field(t('abs.status'), sSel)),
    listBox);
  await reload();
}

// ------------------------------------------------------------------ teacher: my covers
/** Card listing the current teacher's upcoming cover lessons (/api/substitutions/mine). */
export async function myCoversCard() {
  const rows = await api('/substitutions/mine').catch(() => []);
  return card(cardHead(t('sub.my_covers'), rows.length ? badge(fmtNum(rows.length), 'violet') : null), table([
    { label: t('tt.date'), render: (r) => h('div', h('strong', fmtDate(r.date, { weekday: 'short', day: 'numeric', month: 'short' }))) },
    { label: t('tt.period'), render: (r) => h('div', fmtNum(r.period_no), h('div.cell-sub', h('span.ltr', `${fmtTime(r.starts_at)}–${fmtTime(r.ends_at)}`))) },
    { label: t('tt.subject'), render: (r) => cellTitle(r.subject_name, r.section_name) },
    { label: t('sub.instead'), render: (r) => r.original_teacher_name },
  ], rows, { empty: emptyState(t('sub.no_covers'), { iconName: 'calendar' }) }));
}

/** Small marker for a /timetables/my period: a cover lesson, or the teacher's own lesson taken by someone else. */
export function periodMarks(p) {
  if (p.is_substitution) return badge(t('sub.cover_for', { name: p.original_teacher_name || '' }), 'violet');
  if (p.substitution) {
    if (p.substitution.status === 'assigned') return badge(p.teacher_absent ? t('sub.covered_by', { name: p.substitution.substitute_name || '' }) : t('sub.substitute_is', { name: p.substitution.substitute_name || '' }), 'warning');
    if (p.substitution.status === 'free_period') return badge(t('sub.free_period_mark'), 'info');
    if (p.substitution.status === 'open') return badge(t('sub.teacher_absent_mark'), 'danger');
  }
  return null;
}
void dayName;
