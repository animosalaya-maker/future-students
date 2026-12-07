import { go, refreshBadges } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtRelative, fmtDateTime, t } from '../i18n.js';
import { can } from '../state.js';
import { busy, card, emptyState, load, pageHead, toastError } from '../ui.js';

/** Where a notification leads inside the dashboard. */
export function targetOf(n) {
  const d = n.data || {};
  if (d.absence_request_id) return can('absence.review') ? `absence-requests/${d.absence_request_id}` : null;
  if (d.assignment_id) return `homework/${d.assignment_id}`;
  if (d.exam_id) return `exams/${d.exam_id}`;
  if (n.type === 'exam_needs_grading') return 'exams';
  if (n.type === 'message' || n.type === 'admin_message') return d.from ? `messages/${d.from}` : 'messages';
  if (n.type === 'message_reported') return 'moderation';
  if (n.type === 'registration_pending') {
    if (can('users.manage')) return d.user_id ? `signup-requests?user=${encodeURIComponent(d.user_id)}` : 'signup-requests';
    return can('users.view') ? 'users?status=pending' : null;
  }
  if (n.type === 'institution_application') {
    if (!can('platform.manage')) return null;
    return d.institution_id ? `platform/applications?id=${encodeURIComponent(d.institution_id)}` : 'platform/applications';
  }
  if (n.type === 'institution_approved') return can('institution.settings') ? 'settings' : 'overview';
  if (n.type === 'announcement') return 'announcements';
  if (n.type === 'substitution_assigned' || n.type === 'substitution_cancelled') {
    // a teacher's own cover duty → their day; the school office → the substitutions day view
    if (can('timetable.manage')) return d.date ? `substitutions?date=${encodeURIComponent(d.date)}` : 'substitutions';
    return d.date ? `timetable?date=${encodeURIComponent(d.date)}` : 'overview';
  }
  if (n.type === 'substitution_class') return can('timetable.manage') ? 'substitutions' : d.section_id ? `timetable?section=${encodeURIComponent(d.section_id)}` : 'timetable';
  if (n.type.startsWith('fee_')) {
    if (!can('fees.view', 'fees.manage')) return null;
    return d.student_id ? `fees/student/${encodeURIComponent(d.student_id)}` : 'fees';
  }
  if (n.type.startsWith('bus_')) return can('transport.manage') ? 'transport?tab=trips' : null;
  if (n.type === 'library_reservation_ready') return 'library?tab=mine';
  if (n.type === 'admission_submitted') return can('admissions.manage') ? `admissions${d.application_id ? `?id=${encodeURIComponent(d.application_id)}` : ''}` : null;
  if (n.type === 'admission_enrolled') return d.student_id && can('users.view', 'users.manage') ? `users/${encodeURIComponent(d.student_id)}` : null;
  if (n.type === 'leave_request_submitted') return can('staff.manage') ? 'staff?tab=leaves' : null;
  if (n.type === 'leave_request_decided') return 'leave';
  if (n.type === 'booking_requested') return can('bookings.manage') ? 'bookings?tab=requests' : 'bookings';
  if (n.type === 'booking_decided') return 'bookings?tab=mine';
  if (n.type === 'timetable_changed') return d.section_id ? `timetable?section=${encodeURIComponent(d.section_id)}` : 'timetable';
  return null;
}

export function item(n, after) {
  return h('button.notif', {
    type: 'button', class: n.read_at ? null : 'unread',
    onclick: async () => {
      if (!n.read_at) { await api(`/notifications/${n.id}/read`, { method: 'POST' }).catch(() => {}); n.read_at = new Date().toISOString(); }
      after?.();
      const to = targetOf(n);
      if (to) go(to);
    },
  },
  h('span.notif-dot'),
  h('div.grow',
    h('div.notif-title', n.title),
    n.body ? h('div.notif-body', n.body) : null,
    h('div.notif-time', { title: fmtDateTime(n.created_at) }, fmtRelative(n.created_at))));
}

export async function page(el) {
  document.title = `${t('nav.notifications')} · ${t('app.name')}`;
  let unreadOnly = false;
  let rows = [];
  const box = card();
  const more = h('div.table-foot');
  const listEl = h('div');
  const draw = () => {
    mount(listEl, rows.length ? rows.map((n) => item(n, () => { draw(); refreshBadges(); })) : emptyState(t('notif.empty'), { iconName: 'bell' }));
  };
  const fetchPage = async (before) => {
    const r = await api('/notifications', { query: { unread: unreadOnly ? 'true' : undefined, before } });
    rows = before ? rows.concat(r) : r;
    draw();
    mount(more, r.length === 50 ? h('button.btn', { type: 'button', onclick: (e) => busy(e.currentTarget, () => fetchPage(rows[rows.length - 1].created_at).catch(toastError)) }, t('common.load_more')) : null);
    more.hidden = r.length !== 50;
  };
  const toggle = h('label.check', h('input', { type: 'checkbox', onchange: (e) => { unreadOnly = e.target.checked; load(listEl, () => fetchPage()); } }), h('span', t('notif.unread_only')));
  mount(el,
    pageHead(t('nav.notifications'), {
      actions: [toggle, h('button.btn', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { await api('/notifications/read-all', { method: 'POST' }); rows.forEach((n) => { n.read_at = n.read_at || 'x'; }); draw(); refreshBadges(); }) }, icon('check'), t('notif.mark_all'))],
    }),
    box);
  mount(box, h('div.notif-list', { style: { maxHeight: 'none' } }, listEl), more);
  await load(listEl, () => fetchPage());
}
