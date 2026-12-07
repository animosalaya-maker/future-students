// Platform owner: "لوحتي" (everything that concerns the owner) and every registered teacher across all institutions.
import { api } from '../api.js';
import { h, mount } from '../dom.js';
import { dayName, fmtDate, fmtDateTime, fmtNum, fmtRelative, t, tv } from '../i18n.js';
import {
  alertBox, badge, barList, card, cardHead, cellTitle, emptyState, load, pageHead, roleBadges, searchInput, select,
  statCard, statusBadge, table, downloadText, toastError, busy,
} from '../ui.js';

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const money = (v) => fmtNum(v, { maximumFractionDigits: 2 });

// ------------------------------------------------------------------ لوحتي
export async function overview(el) {
  document.title = `${t('owner.title')} · ${t('app.name')}`;
  mount(el, pageHead(t('owner.title'), { sub: t('owner.sub') }));
  const body = h('div.stack');
  el.append(body);
  await load(body, async () => {
    const o = await api('/platform/overview');
    const s = o.totals;
    const out = [];
    if (o.pending_applications.length) {
      out.push(alertBox('warning', h('strong', t('owner.pending_apps', { n: o.pending_applications.length })), ' ',
        h('a', { href: '#/platform/applications' }, t('owner.review_now'))));
    }
    out.push(h('div.cards',
      statCard({ label: t('plat.schools'), value: s.schools, iconName: 'school', href: '#/platform/institutions' }),
      statCard({ label: t('plat.universities'), value: s.universities, iconName: 'building', tone: 'info', href: '#/platform/institutions' }),
      statCard({ label: t('owner.teachers'), value: s.teachers, iconName: 'user', tone: 'violet', href: '#/platform/teachers' }),
      statCard({ label: t('overview.students'), value: s.students, iconName: 'users' }),
      statCard({ label: t('overview.parents'), value: s.parents, iconName: 'users', tone: 'info' }),
      statCard({ label: t('owner.active_today'), value: s.active_today, iconName: 'activity', tone: 'success', sub: t('owner.active_7d', { n: fmtNum(s.active_7d) }) }),
      statCard({ label: t('owner.revenue_month'), value: s.revenue_this_month, iconName: 'creditCard', tone: 'success', sub: t('owner.revenue_total', { v: money(s.revenue_total) }), href: '#/platform/subscriptions' }),
      statCard({ label: t('owner.active_subs'), value: s.active_subscriptions, iconName: 'package', sub: s.subscriptions_ending_30d ? t('owner.ending_soon', { n: s.subscriptions_ending_30d }) : null, tone: s.subscriptions_ending_30d ? 'warning' : '' }),
      statCard({ label: t('owner.pending_inst'), value: s.pending_applications, iconName: 'inbox', tone: s.pending_applications ? 'warning' : '', href: '#/platform/applications' }),
      statCard({ label: t('owner.pending_users'), value: s.pending_users, iconName: 'clock' }),
      statCard({ label: t('plat.open_errors'), value: s.open_errors, iconName: 'bug', tone: s.open_errors ? 'danger' : '', href: '#/platform/errors' })));

    out.push(h('div.grid-2',
      card(cardHead(t('owner.revenue_12m')), barList(o.months.map((m) => ({ label: m.month, value: m.revenue, tone: 'success' })))),
      card(cardHead(t('owner.growth_12m')), barList(o.months.map((m) => ({ label: m.month, value: m.new_users }))),
        h('div.small.muted', t('owner.growth_hint')))));

    out.push(card(cardHead(t('owner.institutions_ranked'), h('a.btn.btn-sm', { href: '#/platform/institutions' }, t('common.view_all'))), table([
      { label: t('plat.institution'), render: (i) => cellTitle(i.name, `${i.code} · ${tv('inst_type', i.type)}${i.city ? ` · ${i.city}` : ''}`) },
      { label: t('plat.subscription'), render: (i) => h('div.chips', statusBadge(i.subscription_status),
        i.approval_status === 'pending' ? badge(t('owner.awaiting'), 'warning') : null,
        i.is_active ? null : badge(t('plat.suspended'), 'danger'),
        i.subscription_ends_on ? h('span.small.muted', t('owner.ends', { d: fmtDate(i.subscription_ends_on) })) : null) },
      { label: t('overview.students'), num: true, render: (i) => fmtNum(i.students) },
      { label: t('owner.teachers'), num: true, render: (i) => h('a', { href: `#/platform/teachers?institution_id=${i.id}` }, fmtNum(i.teachers)) },
      { label: t('plat.active_7d'), num: true, render: (i) => fmtNum(i.active_7d) },
      { label: t('owner.paid'), num: true, render: (i) => money(i.paid_total) },
    ], o.institutions, { empty: emptyState(t('plat.no_institutions'), { iconName: 'building' }) })));

    out.push(card(cardHead(t('owner.recent')), table([
      { label: t('owner.when'), render: (a) => h('span', { title: fmtDateTime(a.created_at) }, fmtRelative(a.created_at)) },
      { label: t('audit.actor'), render: (a) => a.actor_name || '—' },
      { label: t('plat.institution'), render: (a) => a.institution_name || '—' },
      { label: t('audit.action'), render: (a) => h('code', a.action) },
    ], o.recent_activity, { empty: emptyState() })));
    return out;
  });
}

// ------------------------------------------------------------------ all teachers
export async function teachers(el, ctx) {
  document.title = `${t('owner.all_teachers')} · ${t('app.name')}`;
  const f = { q: ctx.query?.q || '', institution_id: ctx.query?.institution_id || '', institution_type: '', status: '', sort: 'name', offset: 0, limit: 50 };
  const insts = await api('/platform/institutions').catch(() => []);
  const exportBtn = h('button.btn', t('owner.export'));
  exportBtn.addEventListener('click', () => busy(exportBtn, async () => {
    try {
      const csv = await api('/platform/teachers.csv', { query: clean({ ...f, offset: undefined, limit: undefined }) });
      downloadText(`teachers-${new Date().toISOString().slice(0, 10)}.csv`, String(csv).replace(/^﻿/, ''));
    } catch (e) { toastError(e); }
  }));
  const summaryBox = h('div');
  const listBox = card();
  const filters = h('div.filters',
    searchInput({ value: f.q, placeholder: t('owner.search_ph'), onInput: (v) => { f.q = v; f.offset = 0; draw(); } }),
    pick(select([['', t('owner.all_institutions')], ...insts.map((i) => [i.id, i.name])], { value: f.institution_id }), (v) => { f.institution_id = v; }),
    pick(select([['', t('owner.all_types')], ['school', tv('inst_type', 'school')], ['university', tv('inst_type', 'university')]]), (v) => { f.institution_type = v; }),
    pick(select([['', t('owner.all_statuses')], ...['active', 'pending', 'suspended'].map((s) => [s, tv('status', s)])]), (v) => { f.status = v; }),
    pick(select([['name', t('owner.sort_name')], ['last_active', t('owner.sort_active')], ['load', t('owner.sort_load')], ['created', t('owner.sort_new')]]), (v) => { f.sort = v; }));
  mount(el, pageHead(t('owner.all_teachers'), { sub: t('owner.all_teachers_sub'), actions: [exportBtn] }), summaryBox, h('div.card', filters, listBox));
  listBox.classList.remove('card');

  function pick(sel, set) { sel.addEventListener('change', () => { set(sel.value); f.offset = 0; draw(); }); return sel; }

  async function draw() {
    await load(listBox, async () => {
      const r = await api('/platform/teachers', { query: clean(f) });
      const s = r.summary;
      mount(summaryBox, h('div.cards',
        statCard({ label: t('owner.teachers'), value: s.total, iconName: 'user', tone: 'violet' }),
        statCard({ label: t('owner.professors'), value: s.professors, iconName: 'building', tone: 'info' }),
        statCard({ label: t('status.active'), value: s.active, iconName: 'check', tone: 'success' }),
        statCard({ label: t('owner.pending_users'), value: s.pending, iconName: 'clock', tone: s.pending ? 'warning' : '' }),
        statCard({ label: t('plat.active_7d'), value: s.active_7d, iconName: 'activity' })));
      const pager = h('div.pager',
        h('span.muted', t('owner.showing', { from: r.total ? f.offset + 1 : 0, to: f.offset + r.rows.length, total: r.total })),
        h('button.btn.btn-sm', { disabled: f.offset === 0, onclick: () => { f.offset = Math.max(0, f.offset - f.limit); draw(); } }, t('owner.prev')),
        h('button.btn.btn-sm', { disabled: f.offset + r.rows.length >= r.total, onclick: () => { f.offset += f.limit; draw(); } }, t('owner.next')));
      return [table([
        { label: t('users.full_name'), render: (x) => cellTitle(x.full_name, [x.specialization, x.employee_no].filter(Boolean).join(' · ') || null) },
        { label: t('plat.institution'), render: (x) => cellTitle(x.institution_name, `${tv('inst_type', x.institution_type)}${x.institution_city ? ` · ${x.institution_city}` : ''}`) },
        { label: t('owner.contact'), render: (x) => h('div', { dir: 'ltr' }, h('div.small', x.email || '—'), h('div.small.muted', x.phone || '')) },
        { label: t('owner.subjects'), render: (x) => h('div.chips', (x.subjects || []).slice(0, 4).map((n) => badge(n)), x.subjects?.length > 4 ? badge(`+${x.subjects.length - 4}`) : null) },
        { label: t('owner.weekly'), num: true, render: (x) => fmtNum(x.weekly_periods) },
        { label: t('owner.hw_30d'), num: true, render: (x) => fmtNum(x.homework_30d) },
        { label: t('owner.abs_covers'), render: (x) => h('span.small', `${fmtNum(x.absences_90d)} / ${fmtNum(x.covers_90d)}`) },
        { label: t('owner.last_active'), render: (x) => (x.last_active_at ? h('span', { title: fmtDateTime(x.last_active_at) }, fmtRelative(x.last_active_at)) : h('span.muted', t('owner.never'))) },
        { label: t('users.status'), render: (x) => h('div.chips', roleBadges(x.roles), statusBadge(x.status)) },
      ], r.rows, { empty: emptyState(t('owner.no_teachers'), { iconName: 'user' }), onRow: (x) => ctx.go(`platform/teachers/${x.id}`) }), pager];
    });
  }
  await draw();
}

function clean(o) {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null));
}

// ------------------------------------------------------------------ one teacher
export async function teacher(el, ctx) {
  await load(el, async () => {
    const d = await api(`/platform/teachers/${ctx.params.id}`);
    document.title = `${d.full_name} · ${t('owner.all_teachers')}`;
    const w = d.work;
    const head = pageHead(d.full_name, {
      back: '#/platform/teachers',
      sub: `${d.institution_name} · ${tv('inst_type', d.institution_type)}${d.specialization ? ` · ${d.specialization}` : ''}`,
    });
    const info = card(cardHead(t('owner.profile')), h('dl.dl',
      kv(t('users.email'), h('span', { dir: 'ltr' }, d.email || '—')), kv(t('users.phone'), h('span', { dir: 'ltr' }, d.phone || '—')),
      kv(t('users.status'), h('div.chips', roleBadges(d.roles), statusBadge(d.status))),
      kv(t('owner.employee_no'), d.employee_no || '—'),
      kv(t('owner.registered'), fmtDate(d.created_at)), kv(t('owner.last_login'), d.last_login_at ? fmtDateTime(d.last_login_at) : t('owner.never')),
      kv(t('owner.last_active'), d.last_active_at ? fmtRelative(d.last_active_at) : t('owner.never')),
      kv(t('owner.max_week'), d.max_periods_per_week ?? '—'),
      kv(t('owner.work_days'), d.work_days ? d.work_days.map((x) => dayName(x)).join('، ') : t('owner.all_days'))));
    const stats = h('div.cards',
      statCard({ label: t('owner.weekly'), value: d.weekly_periods, iconName: 'calendar' }),
      statCard({ label: t('owner.sections'), value: d.sections_count, iconName: 'users' }),
      statCard({ label: t('owner.hw_total'), value: w.homework_total, iconName: 'book', sub: w.last_homework_at ? t('owner.last_hw', { d: fmtDate(w.last_homework_at) }) : null }),
      statCard({ label: t('owner.exams'), value: w.exams_total, iconName: 'file' }),
      statCard({ label: t('owner.grades'), value: w.grades_entered, iconName: 'award' }),
      statCard({ label: t('owner.attendance'), value: w.attendance_records, iconName: 'check' }),
      statCard({ label: t('owner.ungraded'), value: w.ungraded_submissions, iconName: 'clock', tone: w.ungraded_submissions ? 'warning' : '' }),
      statCard({ label: t('owner.covers'), value: d.covers_90d, iconName: 'repeat', tone: 'info' }));
    const teaching = card(cardHead(t('owner.teaching')), table([
      { label: t('owner.section'), render: (x) => x.section_name },
      { label: t('owner.subject'), render: (x) => x.subject_name },
      { label: t('owner.ppw'), num: true, render: (x) => x.periods_per_week ?? '—' },
      { label: t('owner.hw_plan'), render: (x) => `${fmtNum(x.homework_given)} / ${x.planned_assignments ?? '—'}` },
      { label: t('owner.exam_plan'), render: (x) => `${fmtNum(x.exams_given)} / ${x.planned_exams ?? '—'}` },
    ], d.teaching, { empty: emptyState(t('owner.no_teaching')) }));
    const grid = card(cardHead(t('owner.timetable')), weekGrid(d.timetable, d.unavailable));
    const absences = card(cardHead(t('owner.absences')), table([
      { label: t('owner.dates'), render: (a) => `${fmtDate(a.starts_on)} → ${fmtDate(a.ends_on)}` },
      { label: t('owner.reason'), render: (a) => a.reason || '—' },
      { label: t('owner.source'), render: (a) => badge(t(`owner.src_${a.source}`)) },
      { label: t('owner.covered'), render: (a) => `${fmtNum(a.covered)} / ${fmtNum(a.lessons)}` },
      { label: t('users.status'), render: (a) => statusBadge(a.status) },
    ], d.absences, { empty: emptyState(t('owner.no_absences')) }));
    const covers = card(cardHead(t('owner.covers_list')), table([
      { label: t('owner.date'), render: (c) => fmtDate(c.date) },
      { label: t('owner.period'), num: true, render: (c) => c.period_no },
      { label: t('owner.section'), render: (c) => c.section_name },
      { label: t('owner.subject'), render: (c) => c.subject_name },
      { label: t('owner.instead_of'), render: (c) => c.original_teacher_name },
    ], d.covers, { empty: emptyState(t('owner.no_covers')) }));
    const leaves = card(cardHead(t('owner.leaves')), table([
      { label: t('owner.dates'), render: (l) => `${fmtDate(l.starts_on)} → ${fmtDate(l.ends_on)}` },
      { label: t('owner.kind'), render: (l) => tv('leave.kind_t', l.kind) },
      { label: t('owner.days'), num: true, render: (l) => l.days },
      { label: t('users.status'), render: (l) => statusBadge(l.status) },
    ], d.leaves, { empty: emptyState(t('owner.no_leaves')) }));
    const activity = card(cardHead(t('owner.activity')), table([
      { label: t('owner.when'), render: (a) => h('span', { title: fmtDateTime(a.created_at) }, fmtRelative(a.created_at)) },
      { label: t('audit.action'), render: (a) => h('code', a.action) },
    ], d.activity, { empty: emptyState() }));
    return [head, h('div.stack', stats, h('div.grid-2', info, teaching), grid, h('div.grid-2', absences, covers), h('div.grid-2', leaves, activity))];
  });
}

const kv = (k, v) => [h('dt', k), h('dd', v)];

/** Read-only week grid: days × periods with the teacher's lessons and blocked slots. */
function weekGrid(periods, unavailable) {
  if (!periods.length && !unavailable.length) return emptyState(t('owner.no_timetable'), { iconName: 'calendar' });
  const days = DAYS.filter((d) => periods.some((p) => p.day_of_week === d) || unavailable.some((u) => u.day_of_week === d));
  const maxP = Math.max(1, ...periods.map((p) => p.period_no), ...unavailable.map((u) => u.period_no || 0));
  const blocked = (d, n) => unavailable.some((u) => u.day_of_week === d && (u.period_no == null || u.period_no === n));
  return h('div.table-wrap', h('table.table.tt-grid',
    h('thead', h('tr', h('th', '#'), days.map((d) => h('th', dayName(d))))),
    h('tbody', Array.from({ length: maxP }, (_, i) => i + 1).map((n) => h('tr', h('th', n), days.map((d) => {
      const p = periods.find((x) => x.day_of_week === d && x.period_no === n);
      if (p) return h('td', h('div', h('strong', p.subject_name), h('div.small', p.section_name), h('div.small.muted', `${String(p.starts_at).slice(0, 5)}${p.room_name ? ` · ${p.room_name}` : ''}`)));
      if (blocked(d, n)) return h('td.muted', h('span.small', t('owner.blocked')));
      return h('td', '');
    }))))));
}
