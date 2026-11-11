// Absence requests: review queue with tabs/filters, detail drawer (approve / reject / reopen), reports.
import { refreshBadges } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateLong, fmtDateTime, fmtNum, fmtRelative, fmtTime, t, tv } from '../i18n.js';
import { can, lookups } from '../state.js';
import {
  alertBox, badge, barList, busy, card, cardHead, cellTitle, drawer, emptyState, errorState, field, fileList, formError,
  input, load, loading, modal, pageHead, select, statCard, statusBadge, table, tabs, textarea, toast, today,
} from '../ui.js';

export const REASONS = ['illness', 'doctor_visit', 'family', 'travel', 'official_appointment', 'personal', 'other'];
const TABS = ['pending', 'needs_admin_review', 'approved', 'rejected', 'all'];
const EVENT_TONE = { submitted: 'info', approved: 'success', rejected: 'danger', reopened: 'warning', cancelled: '', draft_saved: '' };

// module state survives opening/closing the drawer (route update) so the list does not reload
const ui = { tab: 'pending', filters: { q: '', section_id: '', from: '', to: '', kind: '' }, rows: [], el: null, drawer: null, drawerId: null };

const kindBadge = (k) => (k === 'emergency' ? badge(t('abs.kind_emergency'), 'danger') : badge(t('abs.kind_advance'), 'info plain'));

function scopeText(r) {
  if (r.scope !== 'lecture') return t('abs.scope_full_day');
  return [t('abs.scope_lecture'), r.period_no ? t('abs.period_n', { n: r.period_no }) : null, r.subject_name, r.period_starts_at ? fmtTime(r.period_starts_at) : null].filter(Boolean).join(' · ');
}

export async function list(el, ctx) {
  document.title = `${t('nav.absence_requests')} · ${t('app.name')}`;
  ui.el = el;
  ctx.onLeave(() => { if (ui.drawer) { const d = ui.drawer; ui.drawer = null; ui.drawerId = null; d.close(); } });
  if (ctx.query.status && (TABS.includes(ctx.query.status))) ui.tab = ctx.query.status;
  const sections = await lookups.sections().catch(() => []);

  const f = ui.filters;
  const reload = () => fetchRows();
  const qIn = input({ type: 'search', value: f.q, placeholder: t('abs.search_student') });
  let tm; qIn.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => { f.q = qIn.value.trim(); reload(); }, 300); });
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { value: f.section_id, placeholder: t('common.all_sections') });
  secSel.onchange = () => { f.section_id = secSel.value; reload(); };
  const fromIn = input({ type: 'date', value: f.from }); fromIn.onchange = () => { f.from = fromIn.value; reload(); };
  const toIn = input({ type: 'date', value: f.to }); toIn.onchange = () => { f.to = toIn.value; reload(); };
  const kindSel = select([['advance', t('abs.kind_advance')], ['emergency', t('abs.kind_emergency')]], { value: f.kind, placeholder: t('abs.all_kinds') });
  kindSel.onchange = () => { f.kind = kindSel.value; reload(); };
  const clear = h('button.btn.btn-ghost', { type: 'button', onclick: () => { Object.assign(f, { q: '', section_id: '', from: '', to: '', kind: '' }); list(el, { ...ctx, query: {} }); } }, icon('x'), t('common.clear'));

  ui.tabsEl = h('div');
  ui.tableEl = h('div');
  mount(el,
    pageHead(t('nav.absence_requests'), {
      sub: t('abs.subtitle'),
      actions: [
        can('reports.view') ? h('a.btn', { href: '#/absence-reports' }, icon('chart'), t('nav.absence_reports')) : null,
        h('button.btn', { type: 'button', onclick: (e) => busy(e.currentTarget, reload) }, icon('refresh'), t('common.refresh')),
      ],
    }),
    card(
      h('div.filters',
        field(t('abs.student'), h('div.search', icon('search'), qIn), { full: false }),
        field(t('common.section'), secSel),
        field(t('common.from'), fromIn),
        field(t('common.to'), toIn),
        field(t('abs.kind'), kindSel),
        clear),
      ui.tabsEl,
      ui.tableEl));
  qIn.parentElement.parentElement.classList.add('wide');
  await fetchRows();
  update(ctx);
}

async function fetchRows() {
  const f = ui.filters;
  mount(ui.tableEl, loading());
  try {
    // one request for every status: tab counts are computed from the same filtered result
    ui.rows = await api('/absence-requests', { query: { q: f.q, section_id: f.section_id, from: f.from, to: f.to, kind: f.kind } });
    drawList();
  } catch (e) {
    mount(ui.tableEl, errorState(e, fetchRows));
  }
}

function drawList() {
  const counts = Object.fromEntries(TABS.map((s) => [s, s === 'all' ? ui.rows.length : ui.rows.filter((r) => r.status === s).length]));
  mount(ui.tabsEl, tabs(TABS.map((s) => ({ id: s, label: s === 'all' ? t('common.all') : tv('status', s), count: counts[s], hot: s === 'pending' || s === 'needs_admin_review' })), ui.tab, (id) => { ui.tab = id; drawList(); }));
  const rows = ui.tab === 'all' ? ui.rows : ui.rows.filter((r) => r.status === ui.tab);
  mount(ui.tableEl, table([
    { label: t('abs.student'), render: (r) => cellTitle(r.student_name, r.section_name || r.department_name) },
    { label: t('abs.date'), render: (r) => cellTitle(fmtDate(r.absence_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), r.scope === 'lecture' ? scopeText(r) : null) },
    { label: t('abs.reason'), render: (r) => tv('reason', r.reason) },
    { label: t('abs.kind'), render: (r) => kindBadge(r.kind) },
    { label: t('abs.submitted_by'), render: (r) => cellTitle(r.submitted_by_name, r.submitted_at ? fmtRelative(r.submitted_at) : null) },
    { label: t('abs.status'), render: (r) => statusBadge(r.status) },
    { label: '', class: 'actions', render: (r) => h('button.btn.btn-sm', { type: 'button', onclick: () => openRequest(r.id) }, t('common.details'), icon('chevron', 'flip-rtl')) },
  ], rows, {
    onRow: (r) => openRequest(r.id),
    rowClass: (r) => (r.id === ui.drawerId ? 'selected' : ''),
    empty: emptyState(ui.tab === 'pending' ? t('abs.empty_pending') : t('abs.empty'), { iconName: ui.tab === 'pending' ? 'check' : 'inbox', text: ui.tab === 'pending' ? t('abs.empty_pending_hint') : null }),
  }));
}

function openRequest(id) {
  location.hash = `#/absence-requests/${id}`;
}

/** Route update: #/absence-requests/:id opens the drawer, #/absence-requests closes it. */
export function update(ctx) {
  const id = ctx.params?.id;
  if (!id) { if (ui.drawer) { const d = ui.drawer; ui.drawer = null; ui.drawerId = null; d.close(); } return; }
  if (ui.drawerId === id && ui.drawer) return;
  if (ui.drawer) { const d = ui.drawer; ui.drawer = null; d.close(); }
  ui.drawerId = id;
  ui.drawer = drawer({
    title: t('abs.request'),
    onClose: () => {
      if (ui.drawer) { ui.drawer = null; ui.drawerId = null; location.hash = '#/absence-requests'; }
      if (ui.rows.length) drawList();
    },
  });
  if (ui.rows.length) drawList();
  loadDetail(id);
}

async function loadDetail(id, notice) {
  const d = ui.drawer;
  if (!d) return;
  d.setBody(loading());
  d.setFoot(null);
  let r;
  try {
    r = await api(`/absence-requests/${id}`);
  } catch (e) {
    d.setBody(errorState(e, () => loadDetail(id)));
    return;
  }
  if (ui.drawer !== d) return;
  // keep the list row in sync
  const i = ui.rows.findIndex((x) => x.id === r.id);
  if (i >= 0) { ui.rows[i] = { ...ui.rows[i], ...r }; drawList(); }

  d.setHead(r.student_name, h('div.row', statusBadge(r.status), kindBadge(r.kind), r.scope === 'lecture' ? badge(t('abs.scope_lecture'), 'violet plain') : null));
  const decided = ['approved', 'rejected'].includes(r.status) || r.decided_by_name;
  d.setBody(
    notice || null,
    r.status === 'needs_admin_review' ? alertBox('warning', t('abs.needs_admin_hint')) : null,
    h('div',
      h('div.section-title', t('abs.request_info')),
      h('dl.dl',
        h('dt', t('abs.student')), h('dd', r.student_name),
        h('dt', r.department_name ? t('common.department') : t('common.class_section')), h('dd', r.section_name || '—', r.department_name ? ` · ${r.department_name}` : ''),
        h('dt', t('abs.date')), h('dd', h('strong', fmtDateLong(r.absence_date))),
        h('dt', t('abs.scope')), h('dd', scopeText(r), r.professor_name ? ` · ${r.professor_name}` : ''),
        h('dt', t('abs.kind')), h('dd', kindBadge(r.kind), r.kind === 'emergency' ? h('div.small.muted', t('abs.emergency_hint')) : null),
        h('dt', t('abs.reason')), h('dd', h('strong', tv('reason', r.reason))),
        h('dt', t('abs.submitted_by')), h('dd', r.submitted_by_name),
        h('dt', t('abs.submitted_at')), h('dd', fmtDateTime(r.submitted_at || r.created_at)),
        h('dt', t('abs.status')), h('dd', statusBadge(r.status)))),
    h('div', h('div.section-title', t('abs.details')), r.details ? h('div.quote', r.details) : h('div.muted.small', t('abs.no_details'))),
    h('div', h('div.section-title', `${t('abs.attachments')} (${r.attachments.length})`), fileList(r.attachments),
      r.attachments.length ? h('div.small.muted', { style: { marginTop: '.35rem' } }, icon('lock'), ' ', t('abs.attachments_hint')) : null),
    decided ? h('div', h('div.section-title', t('abs.decision')), h('dl.dl',
      h('dt', t('abs.decided_by')), h('dd', r.decided_by_name || '—'),
      h('dt', t('abs.decided_at')), h('dd', fmtDateTime(r.decided_at)),
      r.decision_note ? [h('dt', t('abs.decision_note')), h('dd', h('div.quote', r.decision_note))] : null)) : null,
    h('div', h('div.section-title', t('abs.history')),
      r.events.length ? h('ol.timeline', r.events.map((e) => h('li',
        h('span.tl-dot', { class: EVENT_TONE[e.action] || null }),
        h('div.tl-title', tv('abs_event', e.action), e.to_status ? h('span.small.muted', ` → ${tv('status', e.to_status)}`) : null),
        h('div.tl-meta', `${e.actor_name} · ${fmtDateTime(e.created_at)}`),
        e.note ? h('div.tl-note.quote', e.note) : null))) : h('div.muted.small', t('common.empty'))));

  const actions = [];
  if (r.can_review) {
    actions.push(h('button.btn.btn-success', { type: 'button', onclick: () => decide(r, 'approve') }, icon('check'), t('abs.approve')));
    actions.push(h('button.btn.btn-danger', { type: 'button', onclick: () => decide(r, 'reject') }, icon('x'), t('abs.reject')));
  }
  if (r.can_reopen) actions.push(h('button.btn.btn-warning', { type: 'button', onclick: () => decide(r, 'reopen') }, icon('refresh'), t('abs.reopen')));
  if (!actions.length && ['pending', 'needs_admin_review'].includes(r.status)) {
    actions.push(h('span.small.muted', r.status === 'needs_admin_review' ? t('abs.admin_only') : t('abs.not_reviewer')));
  }
  d.setFoot(actions.length ? [...actions, h('span.spacer'), h('button.btn.btn-ghost', { type: 'button', onclick: d.close }, t('common.close'))] : null);
}

function decide(r, action) {
  const needNote = action !== 'approve';
  const err = h('div');
  const note = textarea({ rows: 4, maxlength: 2000, placeholder: action === 'reject' ? t('abs.reject_placeholder') : action === 'reopen' ? t('abs.reopen_placeholder') : t('abs.note_placeholder'), autofocus: true });
  const titles = { approve: t('abs.approve_title'), reject: t('abs.reject_title'), reopen: t('abs.reopen_title') };
  const okBtn = h(`button.btn.${action === 'approve' ? 'btn-success' : action === 'reject' ? 'btn-danger' : 'btn-primary'}`, { type: 'button' },
    action === 'approve' ? t('abs.approve') : action === 'reject' ? t('abs.reject') : t('abs.reopen'));
  const m = modal({
    title: titles[action],
    body: [
      h('div.quote', h('strong', r.student_name), ` · ${fmtDateLong(r.absence_date)} · ${tv('reason', r.reason)}`),
      action === 'approve' ? alertBox('info', t('abs.approve_effect')) : null,
      action === 'reopen' ? alertBox('warning', t('abs.reopen_effect')) : null,
      err,
      field(needNote ? t('abs.reason_required') : t('abs.note_optional'), note, { required: needNote, hint: action === 'reject' ? t('abs.reject_hint') : null }),
    ],
    actions: (close) => [h('button.btn', { type: 'button', onclick: close }, t('common.cancel')), okBtn],
  });
  okBtn.onclick = () => {
    const text = note.value.trim();
    if (needNote && text.length < (action === 'reopen' ? 3 : 1)) {
      note.classList.add('invalid');
      mount(err, formError({ code: action === 'reject' ? 'rejection_note_required' : 'note_required' }));
      note.focus();
      return;
    }
    busy(okBtn, async () => {
      try {
        const body = action === 'reopen' ? { note: text } : { note: text || undefined, version: r.version };
        await api(`/absence-requests/${r.id}/${action}`, { method: 'POST', body });
        m.close();
        toast(t(`abs.done_${action}`), 'success');
        window.dispatchEvent(new Event('edu:changed'));
        refreshBadges();
        await loadDetail(r.id);
      } catch (e) {
        if (e.code === 'already_decided' || e.code === 'stale_version') {
          m.close();
          await loadDetail(r.id, alertBox('danger', h('strong', t(`err.${e.code}`)), h('div.small', t('abs.reloaded_hint'))));
        } else {
          mount(err, formError(e));
        }
      }
    });
  };
}

// ------------------------------------------------------------------ reports
export async function reports(el, ctx) {
  document.title = `${t('nav.absence_reports')} · ${t('app.name')}`;
  const f = { from: ctx.query.from || today(-30), to: ctx.query.to || today(30), section_id: ctx.query.section_id || '' };
  const sections = await lookups.sections().catch(() => []);
  const fromIn = input({ type: 'date', value: f.from });
  const toIn = input({ type: 'date', value: f.to });
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { value: f.section_id, placeholder: t('common.all_sections') });
  const body = h('div.stack');
  const run = () => { f.from = fromIn.value; f.to = toIn.value; f.section_id = secSel.value; load(body, () => drawReport(f)); };
  for (const x of [fromIn, toIn, secSel]) x.onchange = run;
  const preset = (days) => h('button.btn.btn-sm', { type: 'button', onclick: () => { fromIn.value = today(-days); toIn.value = today(); run(); } }, t('abs.last_n_days', { n: days }));
  mount(el,
    pageHead(t('nav.absence_reports'), { sub: t('abs.reports_sub'), actions: can('absence.review') ? h('a.btn', { href: '#/absence-requests' }, icon('userX'), t('nav.absence_requests')) : null }),
    card(h('div.filters', { style: { borderRadius: 'var(--radius)', borderBottom: 'none' } },
      field(t('common.from'), fromIn), field(t('common.to'), toIn), field(t('common.section'), secSel),
      h('div.row', preset(7), preset(30), preset(90), h('button.btn.btn-sm', { type: 'button', onclick: () => { fromIn.value = ''; toIn.value = ''; run(); } }, t('abs.all_time'))))),
    body);
  body.classList.add('mt');
  run();
}

async function drawReport(f) {
  const r = await api('/absence-requests/reports/summary', { query: f });
  const tt = r.totals;
  const decided = tt.approved + tt.rejected;
  const rate = decided ? Math.round((tt.approved / decided) * 100) : null;
  return [
    h('div.cards',
      statCard({ label: t('abs.total_requests'), value: tt.total, iconName: 'file' }),
      statCard({ label: tv('status', 'approved'), value: tt.approved, iconName: 'check', tone: 'success', sub: rate != null ? t('abs.approval_rate', { n: rate }) : null }),
      statCard({ label: tv('status', 'rejected'), value: tt.rejected, iconName: 'x', tone: 'danger' }),
      statCard({ label: t('abs.open_requests'), value: tt.pending, iconName: 'clock', tone: 'warning', href: can('absence.review') ? '#/absence-requests' : null }),
      statCard({ label: tv('status', 'cancelled'), value: tt.cancelled, iconName: 'ban' }),
      statCard({ label: t('abs.kind_emergency'), value: tt.emergency, iconName: 'zap', tone: 'violet' })),
    h('div.grid.grid-2',
      card(cardHead(t('abs.by_reason')), h('div.card-body', r.by_reason.length
        ? barList(REASONS.map((k) => ({ label: tv('reason', k), value: r.by_reason.find((x) => x.reason === k)?.count || 0, tone: k === 'illness' || k === 'doctor_visit' ? 'info' : k === 'other' ? 'violet' : '' })).filter((x) => x.value))
        : emptyState(t('common.empty'), { iconName: 'chart' }))),
      card(cardHead(t('abs.top_absent')), table([
        { label: t('abs.student'), render: (s) => cellTitle(s.full_name, s.section_name) },
        { label: t('abs.unexcused'), num: true, render: (s) => h('span', { style: { color: s.unexcused ? 'var(--danger)' : null, fontWeight: 700 } }, fmtNum(s.unexcused)) },
        { label: t('abs.excused'), num: true, render: (s) => fmtNum(s.excused) },
        { label: t('att.late'), num: true, render: (s) => fmtNum(s.late) },
        { label: t('abs.total_absences'), num: true, render: (s) => h('strong', fmtNum(s.total_absences)) },
      ], r.top_absent_students, { empty: emptyState(t('abs.no_absences'), { iconName: 'users' }) }))),
    card(cardHead(t('abs.decisions_log'), h('span.small.muted', t('abs.decisions_hint'))), table([
      { label: t('common.when'), render: (d) => h('span.nowrap', fmtDateTime(d.created_at)) },
      { label: t('abs.action'), render: (d) => badge(tv('abs_event', d.action), EVENT_TONE[d.action]) },
      { label: t('abs.by'), render: (d) => d.actor_name },
      { label: t('abs.student'), render: (d) => d.student_name },
      { label: t('abs.date'), render: (d) => fmtDate(d.absence_date) },
      { label: t('abs.decision_note'), render: (d) => (d.note ? h('span', { title: d.note }, d.note.length > 80 ? `${d.note.slice(0, 80)}…` : d.note) : h('span.muted', '—')) },
    ], r.decisions, {
      onRow: can('absence.review') ? (d) => { location.hash = `#/absence-requests/${d.absence_request_id}`; } : null,
      empty: emptyState(t('abs.no_decisions'), { iconName: 'list' }),
    })),
  ];
}
