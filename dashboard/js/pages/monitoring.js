// Teacher monitoring: activity table + plan completion (vs the subject plan), detail page.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateTime, fmtNum, fmtRelative, t } from '../i18n.js';
import { alertBox, badge, card, cardHead, cellTitle, emptyState, load, pageHead, progress, searchInput, select, table } from '../ui.js';

const pct = (given, planned) => (planned ? Math.min(100, Math.round((given / planned) * 100)) : null);

export async function list(el, ctx) {
  document.title = `${t('nav.monitoring')} · ${t('app.name')}`;
  let days = Number(ctx.query.days) || 30;
  let q = '';
  let rows = [];
  const box = h('div');
  const daysSel = select([7, 30, 90].map((d) => [d, t('mon.last_days', { n: d })]), { value: String(days) });
  const drawTable = () => {
    const shown = rows.filter((r) => !q || r.full_name.toLowerCase().includes(q.toLowerCase()));
    mount(box, table([
      { label: t('mon.teacher'), render: (r) => cellTitle(r.full_name, r.status !== 'active' ? t(`status.${r.status}`) : null) },
      { label: t('mon.assignments'), render: (r) => h('div.chips', (r.teaching || []).slice(0, 3).map((x) => badge(`${x.subject} · ${x.section}`, 'outline plain')), (r.teaching || []).length > 3 ? badge(`+${r.teaching.length - 3}`, 'plain') : null, !(r.teaching || []).length ? h('span.muted.small', t('mon.no_teaching')) : null) },
      { label: t('mon.homework'), num: true, render: (r) => cellTitle(fmtNum(r.assignments_total), t('mon.recent_n', { n: fmtNum(r.assignments_recent) })) },
      { label: t('mon.last_homework'), render: (r) => (r.last_assignment_at ? h('span', { title: fmtDateTime(r.last_assignment_at) }, fmtRelative(r.last_assignment_at)) : h('span.muted', t('common.never'))) },
      { label: t('mon.exams'), num: true, render: (r) => fmtNum(r.exams_total) },
      { label: t('mon.grades'), num: true, render: (r) => fmtNum(r.grades_entered) },
      { label: t('mon.attendance'), num: true, render: (r) => cellTitle(fmtNum(r.attendance_sessions_recent), t('mon.records_n', { n: fmtNum(r.attendance_records) })) },
      { label: t('mon.ungraded'), num: true, render: (r) => (r.ungraded_submissions ? badge(fmtNum(r.ungraded_submissions), 'warning') : h('span.muted', '0')) },
      { label: t('mon.plan'), render: (r) => h('div', { title: t('mon.plan_tooltip', { given: r.assignments_total + r.exams_total, planned: r.planned_assignments + r.planned_exams }) }, progress(r.plan_completion), r.plan_completion == null ? h('div.cell-sub', t('mon.no_plan')) : h('div.cell-sub', `${fmtNum(r.assignments_total + r.exams_total)} / ${fmtNum(r.planned_assignments + r.planned_exams)}`)) },
      { label: t('mon.last_active'), render: (r) => (r.last_active_at ? h('span', { title: fmtDateTime(r.last_active_at) }, fmtRelative(r.last_active_at)) : h('span.muted', t('common.never'))) },
    ], shown, { onRow: (r) => { location.hash = `#/monitoring/${r.id}`; }, empty: emptyState(t('mon.empty'), { iconName: 'users' }) }));
  };
  const reload = () => load(box, async () => { rows = await api('/monitoring/teachers', { query: { days } }); drawTable(); });
  daysSel.onchange = () => { days = Number(daysSel.value); reload(); };
  mount(el,
    pageHead(t('nav.monitoring'), { sub: t('mon.sub') }),
    alertBox('info', h('strong', t('mon.plan_explain_title')), h('div', t('mon.plan_explain'))),
    card(h('div.filters', h('div.field.wide', h('label', t('common.search')), searchInput({ onInput: (v) => { q = v; drawTable(); } })), h('div.field', h('label', t('mon.period')), daysSel)), box));
  el.children[2].classList.add('mt');
  await reload();
}

export async function detail(el, ctx) {
  const id = ctx.params.id;
  await load(el, async () => {
    const d = await api(`/monitoring/teachers/${id}`);
    document.title = `${d.full_name} · ${t('nav.monitoring')}`;
    const totPlanned = d.plan.reduce((a, p) => a + (p.planned_assignments || 0) + (p.planned_exams || 0), 0);
    const totGiven = d.plan.reduce((a, p) => a + p.assignments_given + p.exams_given, 0);
    return [
      pageHead(d.full_name, {
        back: { href: '#/monitoring', label: t('nav.monitoring') },
        sub: [d.specialization, d.employee_no ? `#${d.employee_no}` : null].filter(Boolean).join(' · ') || null,
        actions: h('a.btn', { href: `#/users/${d.id}` }, icon('user'), t('mon.profile')),
      }),
      h('div.cards',
        h('div.card.stat', h('div.stat-icon', icon('clock')), h('div', h('div.stat-value', { style: { fontSize: '1.1rem' } }, d.last_active_at ? fmtRelative(d.last_active_at) : t('common.never')), h('div.stat-label', t('mon.last_active')))),
        h('div.card.stat', h('div.stat-icon', icon('enter')), h('div', h('div.stat-value', { style: { fontSize: '1.1rem' } }, d.last_login_at ? fmtRelative(d.last_login_at) : t('common.never')), h('div.stat-label', t('mon.last_login')))),
        h('div.card.stat.tone-info', h('div.stat-icon', icon('chart')), h('div', h('div.stat-value', totPlanned ? `${pct(totGiven, totPlanned)}%` : '—'), h('div.stat-label', t('mon.plan')))),
        h('div.card.stat.tone-violet', h('div.stat-icon', icon('book')), h('div', h('div.stat-value', fmtNum(d.recent_assignments.length)), h('div.stat-label', t('mon.recent_homework'))))),
      card(cardHead(t('mon.plan_vs_actual'), h('span.small.muted', t('mon.plan_vs_hint'))), table([
        { label: t('common.section'), key: 'section_name' },
        { label: t('common.subject'), key: 'subject_name' },
        { label: t('mon.hw_given_planned'), render: (p) => h('div', { style: { minWidth: '150px' } }, progress(pct(p.assignments_given, p.planned_assignments)), h('div.cell-sub', `${fmtNum(p.assignments_given)} / ${p.planned_assignments ?? '—'}`)) },
        { label: t('mon.exams_given_planned'), render: (p) => h('div', { style: { minWidth: '150px' } }, progress(pct(p.exams_given, p.planned_exams)), h('div.cell-sub', `${fmtNum(p.exams_given)} / ${p.planned_exams ?? '—'}`)) },
        { label: t('mon.last_attendance'), render: (p) => (p.last_attendance_date ? fmtDate(p.last_attendance_date) : h('span.muted', t('common.never'))) },
      ], d.plan, { empty: emptyState(t('mon.no_teaching'), { iconName: 'clipboard' }) })),
      h('div.grid.grid-2',
        card(cardHead(t('mon.recent_homework')), table([
          { label: t('hw.title'), render: (a) => cellTitle(h('a', { href: `#/homework/${a.id}` }, a.title), `${a.subject_name} · ${a.section_name}`) },
          { label: t('hw.published'), render: (a) => fmtDate(a.published_at) },
          { label: t('hw.submissions'), num: true, render: (a) => fmtNum(a.submissions) },
          { label: '', render: (a) => (a.is_deleted ? badge(t('mon.deleted'), 'danger plain') : null) },
        ], d.recent_assignments, { empty: emptyState(t('hw.empty'), { iconName: 'book' }) })),
        card(cardHead(t('mon.activity')), d.activity.length ? h('ol.timeline.card-body', d.activity.map((a) => h('li',
          h('span.tl-dot.info'),
          h('div.tl-title', h('span.code', a.action)),
          h('div.tl-meta', fmtDateTime(a.created_at)),
          a.details && Object.keys(a.details).length ? h('div.small.muted', summarize(a.details)) : null))) : emptyState(t('mon.no_activity'), { iconName: 'activity' }))),
    ].map((n, i) => { if (i > 0 && n?.classList) n.classList.add('mt'); return n; });
  });
}

function summarize(details) {
  return Object.entries(details).filter(([, v]) => v != null && typeof v !== 'object').slice(0, 4).map(([k, v]) => `${k}: ${String(v).slice(0, 60)}`).join(' · ');
}
