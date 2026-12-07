import { api } from '../api.js';
import { h, icon, mount, s } from '../dom.js';
import { fmtDate, fmtDateLong, fmtNum, fmtTime, t } from '../i18n.js';
import { can, isTeacher, state } from '../state.js';
import { myCoversCard, periodMarks } from './substitutions.js';
import { alertBox, card, cardHead, emptyState, load, pageHead, statCard, statusBadge, table, cellTitle, today } from '../ui.js';

/** Column chart of the 30-day attendance rate (SVG, no library). */
export function trendChart(points) {
  if (!points.length) return emptyState(t('overview.no_trend'), { iconName: 'chart' });
  const W = 640; const H = 180; const pad = { l: 30, r: 8, t: 10, b: 24 };
  const n = points.length;
  const bw = (W - pad.l - pad.r) / n;
  const y = (v) => pad.t + (H - pad.t - pad.b) * (1 - v / 100);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': t('overview.trend') },
    [0, 50, 100].map((v) => [s('line', { class: 'axis', x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v) }), s('text', { x: pad.l - 4, y: y(v) + 3, 'text-anchor': 'end' }, `${v}%`)]),
    points.map((p, i) => {
      const v = p.attendance_rate ?? 0;
      const x = pad.l + i * bw + bw * 0.18;
      return s('g', {},
        s('rect', { class: 'col', x, y: y(v), width: Math.max(2, bw * 0.64), height: Math.max(1, y(0) - y(v)), rx: 2 },
          s('title', {}, `${fmtDate(p.date)}: ${fmtNum(v)}%`)),
        (i % Math.ceil(n / 8) === 0 || i === n - 1) ? s('text', { x: x + bw * 0.32, y: H - 8, 'text-anchor': 'middle' }, fmtDate(p.date, { day: 'numeric', month: 'numeric' })) : null);
    }));
  // charts read left-to-right (time axis) in every language
  return h('div.chart', { dir: 'ltr' }, svg);
}

function attendanceToday(a) {
  const total = a.present + a.late + a.absent + a.excused;
  const seg = (v, color) => (total ? h('span', { style: { width: `${(v / total) * 100}%`, background: color }, title: fmtNum(v) }) : null);
  return h('div.stack',
    h('div.donut-wrap',
      h('div', h('div.big-num', a.rate == null ? '—' : `${fmtNum(a.rate)}%`), h('div.muted.small', t('overview.attendance_rate'))),
      h('div.grow', { style: { minWidth: '220px' } },
        h('div.stacked', seg(a.present, '#16a34a'), seg(a.late, '#f59e0b'), seg(a.excused, '#3b82f6'), seg(a.absent, '#ef4444')),
        h('div.legend.mt',
          h('span', h('i', { style: { background: '#16a34a' } }), `${t('att.present')}: ${fmtNum(a.present)}`),
          h('span', h('i', { style: { background: '#f59e0b' } }), `${t('att.late')}: ${fmtNum(a.late)}`),
          h('span', h('i', { style: { background: '#3b82f6' } }), `${t('att.excused')}: ${fmtNum(a.excused)}`),
          h('span', h('i', { style: { background: '#ef4444' } }), `${t('att.absent')}: ${fmtNum(a.absent)}`)))),
    h('div.small.muted', t('overview.sections_recorded', { n: fmtNum(a.sections_recorded) })));
}

export async function render(el) {
  document.title = `${t('nav.overview')} · ${t('app.name')}`;
  const me = state.me;
  mount(el, pageHead(t('overview.welcome', { name: me.full_name }), { sub: `${me.institution?.name || ''} · ${fmtDateLong(today())}` }));
  const body = h('div.stack');
  el.append(body);
  if (can('reports.view')) await load(body, adminOverview);
  else await load(body, teacherOverview);
}

async function adminOverview() {
  const o = await api('/reports/overview');
  const uni = state.me.institution?.type === 'university';
  return [
    o.pending_absence_requests && can('absence.review') ? h('a.card.card-pad.row', { href: '#/absence-requests', style: { borderColor: '#f2c98c', background: 'var(--warning-50)', color: 'inherit', textDecoration: 'none' } },
      icon('userX'), h('strong.grow', t('overview.pending_absence_banner', { n: fmtNum(o.pending_absence_requests) })), h('span.btn.btn-sm', t('overview.review_now'), icon('chevron', 'flip-rtl'))) : null,
    h('div.cards',
      statCard({ label: t('overview.students'), value: o.students, iconName: 'users', href: can('users.view', 'users.manage') ? '#/users?role=student' : null }),
      statCard({ label: uni ? t('overview.professors') : t('overview.teachers'), value: o.teachers, iconName: 'user', tone: 'info', href: can('monitoring.view') ? '#/monitoring' : null }),
      statCard({ label: t('overview.parents'), value: o.parents, iconName: 'users', tone: 'violet' }),
      statCard({ label: t('overview.sections'), value: o.sections, iconName: 'layers' }),
      statCard({ label: t('overview.subjects'), value: o.subjects, iconName: 'book', tone: 'info' }),
      statCard({ label: t('overview.pending_absence'), value: o.pending_absence_requests, iconName: 'userX', tone: o.pending_absence_requests ? 'warning' : 'success', href: can('absence.review') ? '#/absence-requests' : '#/absence-reports' }),
      statCard({ label: t('overview.pending_accounts'), value: o.pending_accounts, iconName: 'user', tone: o.pending_accounts ? 'warning' : '', href: can('users.manage') ? '#/users?status=pending' : null }),
      statCard({ label: t('overview.assignments_7d'), value: o.assignments_7d, iconName: 'book', tone: 'success', href: can('assignments.view_all') ? '#/homework' : null }),
      statCard({ label: t('overview.upcoming_exams'), value: o.upcoming_exams, iconName: 'file', tone: 'violet', href: can('exams.view_all') ? '#/exams' : null }),
      statCard({ label: t('overview.open_reports'), value: o.open_message_reports, iconName: 'flag', tone: o.open_message_reports ? 'danger' : '', href: can('messages.moderate') ? '#/moderation' : null })),
    h('div.grid.grid-2',
      card(cardHead(t('overview.attendance_today'), h('span.muted.small', fmtDate(o.today))), h('div.card-body', attendanceToday(o.attendance_today))),
      card(cardHead(t('overview.trend')), h('div.card-body', trendChart(o.attendance_trend)))),
  ];
}

async function teacherOverview() {
  const [my, pending, hw, covers] = await Promise.all([
    api('/timetables/my', { query: { date: today() } }),
    can('absence.review') ? api('/absence-requests', { query: { status: 'pending' } }) : [],
    can('assignments.create') ? api('/assignments', { query: { mine: 'true' } }) : [],
    isTeacher() ? myCoversCard() : null,
  ]);
  const ungraded = hw.reduce((a, x) => a + Math.max(0, x.submissions_count), 0);
  return [
    pending.length ? alertBox('warning', h('a', { href: '#/absence-requests' }, t('overview.pending_absence_banner', { n: fmtNum(pending.length) }))) : null,
    h('div.cards',
      statCard({ label: t('overview.periods_today'), value: my.periods.length, iconName: 'calendar', href: '#/timetable' }),
      statCard({ label: t('overview.pending_absence'), value: pending.length, iconName: 'userX', tone: pending.length ? 'warning' : 'success', href: '#/absence-requests' }),
      statCard({ label: t('overview.my_homework'), value: hw.length, iconName: 'book', tone: 'info', href: '#/homework' }),
      statCard({ label: t('overview.submissions'), value: ungraded, iconName: 'inbox', tone: 'violet', href: '#/homework' })),
    h('div.grid.grid-2',
      card(cardHead(t('overview.my_schedule_today')), table([
        { label: t('tt.period'), render: (p) => p.period_no },
        { label: t('tt.time'), render: (p) => h('span.ltr', `${fmtTime(p.starts_at)}–${fmtTime(p.ends_at)}`) },
        { label: t('tt.subject'), render: (p) => h('div', cellTitle(p.subject_name, p.section_name), periodMarks(p)) },
        { label: t('tt.room'), render: (p) => p.room_name || '—' },
        { label: '', class: 'actions', render: (p) => (p.teacher_absent ? null : h('a.btn.btn-sm', { href: `#/attendance?section=${p.section_id}&period=${p.id}` }, icon('checkSquare'), t('nav.attendance'))) },
      ], my.periods, { rowClass: (p) => (p.is_substitution ? 'row-cover' : p.teacher_absent ? 'row-muted' : ''), empty: emptyState(t('overview.no_periods'), { iconName: 'calendar' }) })),
      card(cardHead(t('overview.recent_homework'), h('a.btn.btn-sm', { href: '#/homework' }, t('common.view_all'))), table([
        { label: t('hw.title'), render: (a) => cellTitle(a.title, `${a.subject_name} · ${a.section_name}`) },
        { label: t('hw.due'), render: (a) => fmtDate(a.due_at) },
        { label: t('hw.submissions'), num: true, render: (a) => `${a.submissions_count}/${a.students_count}` },
      ], hw.slice(0, 6), { onRow: (a) => { location.hash = `#/homework/${a.id}`; }, empty: emptyState(t('hw.empty'), { iconName: 'book' }) }))),
    covers,
    pending.length ? card(cardHead(t('overview.pending_requests')), table([
      { label: t('abs.student'), render: (r) => cellTitle(r.student_name, r.section_name) },
      { label: t('abs.date'), render: (r) => fmtDate(r.absence_date) },
      { label: t('abs.status'), render: (r) => statusBadge(r.status) },
    ], pending.slice(0, 8), { onRow: (r) => { location.hash = `#/absence-requests/${r.id}`; } })) : null,
  ];
}
