// Entry point: boot, hash router, layout (sidebar + topbar), notifications bell.
import { api, ApiError, reportClientError, session, setAuthLostHandler } from './api.js';
import { h, icon, mount } from './dom.js';
import { fmtRelative, getLang, initLang, LANGS, setLang, t, tv } from './i18n.js';
import { can, hasRole, inInstitution, invalidate, isSuper, isTeacher, loadMe, state, supportMode } from './state.js';
import { avatar, emptyState, errorState, loading, toast, toastError, today } from './ui.js';

import * as absence from './pages/absence.js';
import * as admissions from './pages/admissions.js';
import * as account from './pages/account.js';
import * as attendance from './pages/attendance.js';
import * as audit from './pages/audit.js';
import * as bookings from './pages/bookings.js';
import * as autoschedule from './pages/autoschedule.js';
import * as comm from './pages/communication.js';
import * as exams from './pages/exams.js';
import * as fees from './pages/fees.js';
import * as grades from './pages/grades.js';
import * as homework from './pages/homework.js';
import * as library from './pages/library.js';
import * as login from './pages/login.js';
import * as monitoring from './pages/monitoring.js';
import * as notifications from './pages/notifications.js';
import * as overview from './pages/overview.js';
import * as platform from './pages/platform.js';
import * as owner from './pages/owner.js';
import * as settings from './pages/settings.js';
import * as signups from './pages/signups.js';
import * as staff from './pages/staff.js';
import * as structure from './pages/structure.js';
import * as substitutions from './pages/substitutions.js';
import * as timetable from './pages/timetable.js';
import * as transport from './pages/transport.js';
import * as users from './pages/users.js';

const app = document.getElementById('app');

// ------------------------------------------------------------------ access rules
const inst = () => inInstitution();
const platformOnly = () => can('platform.manage');
const RULES = {
  platform: platformOnly,
  overview: inst,
  users: () => inst() && can('users.view', 'users.manage'),
  usersManage: () => inst() && can('users.manage'),
  parentLinks: () => inst() && can('enrollment.manage'),
  structure: () => inst() && can('structure.manage', 'enrollment.manage'),
  timetable: () => inst() && (can('timetable.manage') || isTeacher() || can('attendance.view_all')),
  autoschedule: () => inst() && can('timetable.manage'),
  substitutions: () => inst() && can('timetable.manage', 'monitoring.view'),
  homework: () => inst() && can('assignments.create', 'assignments.view_all'),
  exams: () => inst() && can('exams.create', 'exams.view_all'),
  grades: () => inst() && can('grades.enter', 'grades.view_all'),
  attendance: () => inst() && can('attendance.record', 'attendance.view_all'),
  absence: () => inst() && can('absence.review'),
  absenceReports: () => inst() && can('reports.view'),
  monitoring: () => inst() && can('monitoring.view'),
  audit: () => inst() && can('audit.view'),
  announcements: inst,
  messages: () => inst() && (can('messages.send') || hasRole('student')),
  moderation: () => inst() && can('messages.moderate'),
  settings: () => inst() && can('institution.settings'),
  fees: () => inst() && can('fees.view', 'fees.manage'),
  transport: () => inst() && can('transport.manage'),
  library: () => inst() && !hasRole('parent') && (can('library.manage') || isTeacher() || hasRole('staff', 'student', 'supervisor', 'vice_principal', 'school_principal', 'university_president')),
  admissions: () => inst() && can('admissions.manage'),
  staff: () => inst() && can('staff.manage'),
  leave: () => inst() && can('leave.request'),
  bookings: () => inst() && can('bookings.create', 'bookings.manage'),
  any: () => true,
};

// [pattern, page, rule, options]
const ROUTES = [
  ['login', login.render, null, { public: true, bare: true }],
  ['change-password', account.changePassword, 'any', { bare: true }],
  ['account', account.render, 'any'],
  ['platform', platform.stats, 'platform'],
  ['platform/owner', owner.overview, 'platform'],
  ['platform/teachers', owner.teachers, 'platform'],
  ['platform/teachers/:id', owner.teacher, 'platform'],
  ['platform/institutions', platform.institutions, 'platform'],
  ['platform/applications', signups.applications, 'platform'],
  ['platform/plans', platform.plans, 'platform'],
  ['platform/subscriptions', platform.subscriptions, 'platform'],
  ['platform/languages', platform.languages, 'platform'],
  ['platform/usage', platform.usage, 'platform'],
  ['platform/errors', platform.errors, 'platform'],
  ['platform/audit', platform.audit, 'platform'],
  ['overview', overview.render, 'overview'],
  ['users', users.list, 'users'],
  ['users/import', users.importPage, 'usersManage'],
  ['signup-requests', signups.signupRequests, 'usersManage'],
  ['users/:id', users.detail, 'users'],
  ['parent-links', users.parentLinks, 'parentLinks'],
  ['structure', structure.render, 'structure'],
  ['structure/:tab', structure.render, 'structure'],
  ['timetable', timetable.render, 'timetable'],
  ['autoschedule', autoschedule.render, 'autoschedule'],
  ['substitutions', substitutions.render, 'substitutions'],
  ['homework', homework.list, 'homework'],
  ['homework/:id', homework.detail, 'homework'],
  ['exams', exams.list, 'exams'],
  ['exams/new', exams.builder, 'exams'],
  ['exams/:id', exams.detail, 'exams'],
  ['grades', grades.render, 'grades'],
  ['attendance', attendance.render, 'attendance'],
  ['absence-requests', absence.list, 'absence', { update: absence.update }],
  ['absence-requests/:id', absence.list, 'absence', { update: absence.update }],
  ['absence-reports', absence.reports, 'absenceReports'],
  ['monitoring', monitoring.list, 'monitoring'],
  ['monitoring/:id', monitoring.detail, 'monitoring'],
  ['announcements', comm.announcements, 'announcements'],
  ['messages', comm.messages, 'messages'],
  ['messages/:userId', comm.messages, 'messages'],
  ['moderation', comm.moderation, 'moderation'],
  ['notifications', notifications.page, 'any'],
  ['audit', audit.render, 'audit'],
  ['settings', settings.render, 'settings'],
  ['fees', fees.render, 'fees'],
  ['fees/student/:id', fees.student, 'fees'],
  ['transport', transport.render, 'transport'],
  ['library', library.render, 'library'],
  ['admissions', admissions.render, 'admissions'],
  ['staff', staff.render, 'staff'],
  ['leave', staff.mine, 'leave'],
  ['bookings', bookings.render, 'bookings'],
];

const NAV = [
  {
    group: 'nav.g_platform', when: () => isSuper() && !supportMode(), items: [
      ['#/platform/owner', 'nav.owner', 'home', 'platform'],
      ['#/platform/teachers', 'nav.all_teachers', 'user', 'platform'],
      ['#/platform', 'nav.platform_stats', 'chart', 'platform'],
      ['#/platform/applications', 'nav.applications', 'inbox', 'platform', 'pendingInstitutions'],
      ['#/platform/institutions', 'nav.institutions', 'building', 'platform'],
      ['#/platform/plans', 'nav.plans', 'package', 'platform'],
      ['#/platform/subscriptions', 'nav.subscriptions', 'creditCard', 'platform'],
      ['#/platform/usage', 'nav.usage', 'activity', 'platform'],
      ['#/platform/languages', 'nav.languages', 'globe', 'platform'],
      ['#/platform/errors', 'nav.errors', 'bug', 'platform'],
      ['#/platform/audit', 'nav.platform_audit', 'shield', 'platform'],
    ],
  },
  { group: 'nav.g_main', items: [['#/overview', 'nav.overview', 'home', 'overview']] },
  {
    group: 'nav.g_people', items: [
      ['#/signup-requests', 'nav.signup_requests', 'inbox', 'usersManage', 'pendingUsers'],
      ['#/users', 'nav.users', 'users', 'users'],
      ['#/parent-links', 'nav.parent_links', 'link', 'parentLinks'],
    ],
  },
  {
    group: 'nav.g_academic', items: [
      ['#/structure', 'nav.structure', 'layers', 'structure'],
      ['#/timetable', 'nav.timetable', 'calendar', 'timetable'],
      ['#/autoschedule', 'nav.autoschedule', 'zap', 'autoschedule'],
      ['#/substitutions', 'nav.substitutions', 'repeat', 'substitutions', 'openSubstitutions'],
      ['#/homework', 'nav.homework', 'book', 'homework'],
      ['#/exams', 'nav.exams', 'file', 'exams'],
      ['#/grades', 'nav.grades', 'award', 'grades'],
      ['#/attendance', 'nav.attendance', 'checkSquare', 'attendance'],
    ],
  },
  {
    group: 'nav.g_absence', items: [
      ['#/absence-requests', 'nav.absence_requests', 'userX', 'absence', 'pendingAbsence'],
      ['#/absence-reports', 'nav.absence_reports', 'chart', 'absenceReports'],
    ],
  },
  {
    group: 'nav.g_supervision', items: [
      ['#/monitoring', 'nav.monitoring', 'eye', 'monitoring'],
      ['#/audit', 'nav.audit', 'shield', 'audit'],
    ],
  },
  {
    group: 'nav.g_comm', items: [
      ['#/announcements', 'nav.announcements', 'megaphone', 'announcements'],
      ['#/messages', 'nav.messages', 'message', 'messages', 'unreadMessages'],
      ['#/moderation', 'nav.moderation', 'flag', 'moderation', 'openReports'],
      ['#/notifications', 'nav.notifications', 'bell', 'any'],
    ],
  },
  {
    group: 'nav.g_services', items: [
      ['#/fees', 'nav.fees', 'creditCard', 'fees'],
      ['#/admissions', 'nav.admissions', 'inbox', 'admissions', 'newAdmissions'],
      ['#/transport', 'nav.transport', 'bus', 'transport'],
      ['#/library', 'nav.library', 'book', 'library'],
      ['#/bookings', 'nav.bookings', 'door', 'bookings', 'pendingBookings'],
      ['#/staff', 'nav.staff', 'users', 'staff', 'pendingLeaves'],
      ['#/leave', 'nav.my_leave', 'calendar', 'leave'],
    ],
  },
  { group: 'nav.g_admin', items: [['#/settings', 'nav.settings', 'settings', 'settings']] },
];

// ------------------------------------------------------------------ routing
export function go(path) {
  const target = `#/${path.replace(/^#?\/?/, '')}`;
  if (location.hash === target) route(); else location.hash = target;
}

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [p, qs] = raw.split('?');
  return { path: decodeURIComponent(p || '').replace(/\/+$/, ''), query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

function match(path) {
  const segs = path ? path.split('/') : [];
  // static patterns win over :param patterns (users/import before users/:id)
  const sorted = [...ROUTES].sort((a, b) => (a[0].includes(':') ? 1 : 0) - (b[0].includes(':') ? 1 : 0));
  for (const [pattern, page, rule, opts = {}] of sorted) {
    const ps = pattern.split('/');
    if (ps.length !== segs.length) continue;
    const params = {};
    if (ps.every((p, i) => (p.startsWith(':') ? ((params[p.slice(1)] = segs[i]), true) : p === segs[i]))) {
      return { pattern, page, rule, opts, params };
    }
  }
  return null;
}

function homePath() {
  if (isSuper() && !supportMode()) return 'platform/owner';
  return 'overview';
}

let current = null; // { pattern, page, cleanups[] }
let layout = null;

async function route() {
  const { path, query } = parseHash();
  if (!session.loggedIn) {
    if (path !== 'login') { go('login'); return; }
  } else if (!state.me) {
    mount(app, h('div.boot', h('div.spinner')));
    try {
      await loadMe();
      initLang(state.me.locale);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // auth-lost handler redirects
      mount(app, errorState(e, () => route()));
      return;
    }
  }
  if (session.loggedIn && state.me) {
    if (path === 'login') { go(homePath()); return; }
    if (state.me.must_change_password && path !== 'change-password') { go('change-password'); return; }
    if (path === '') { go(homePath()); return; }
  }

  const m = match(path);
  const prev = current;
  if (prev && m && prev.page === m.page && m.opts.update && layout) {
    m.opts.update({ params: m.params, query });
    current = { ...prev, pattern: m.pattern };
    return;
  }
  if (prev) for (const fn of prev.cleanups) { try { fn(); } catch { /* ignore */ } }
  const cleanups = [];
  current = { pattern: m?.pattern, page: m?.page, cleanups };
  const ctx = { params: m?.params || {}, query, onLeave: (fn) => cleanups.push(fn), go };

  if (m?.opts.bare) {
    layout = null;
    const el = h('div');
    mount(app, el);
    m.page(el, ctx);
    return;
  }
  ensureLayout();
  setActiveNav(path);
  closeSidebar();
  const content = layout.content;
  content.replaceChildren();
  window.scrollTo(0, 0);
  if (!m) { mount(content, emptyState(t('common.not_found'), { iconName: 'alert', action: h('a.btn', { href: '#/' }, t('common.go_home')) })); return; }
  if (m.rule && !RULES[m.rule]()) {
    if (isSuper() && !supportMode() && m.rule !== 'platform') { go('platform'); return; }
    mount(content, emptyState(t('common.no_access'), { iconName: 'lock', text: t('common.no_access_hint') }));
    return;
  }
  try {
    await m.page(content, ctx);
  } catch (e) {
    console.error(e);
    mount(content, errorState(e, () => route()));
  }
}

// ------------------------------------------------------------------ layout
const badgeCounts = { newAdmissions: 0, pendingBookings: 0, pendingLeaves: 0, openSubstitutions: 0, pendingAbsence: 0, pendingUsers: 0, pendingInstitutions: 0, unreadMessages: 0, openReports: 0 };
/** The bell is shown inside an institution and to the platform admin (institution applications). */
const hasBell = () => Boolean(state.me?.institution) || (isSuper() && !supportMode());

function ensureLayout() {
  if (layout && app.contains(layout.root)) return;
  const me = state.me;
  const nav = h('nav.nav', { 'aria-label': t('nav.main') });
  for (const g of NAV) {
    if (g.when && !g.when()) continue;
    const items = g.items.filter(([, , , rule]) => RULES[rule]());
    if (!items.length) continue;
    nav.append(h('div.nav-group', t(g.group)));
    for (const [href, label, ic, , counter] of items) {
      nav.append(h('a', { href, dataset: { href, counter: counter || '' } }, icon(ic), h('span', t(label)), counter ? h('span.count', { hidden: true }) : null));
    }
  }
  const instName = me.institution?.name || t('app.platform_name');
  const sidebar = h('aside.sidebar',
    h('div.brand', h('div.brand-logo', icon('school')), h('div', h('div.brand-name', t('app.name')), h('div.brand-sub', instName))),
    nav,
    h('div.sidebar-foot', t('app.footer')));
  const scrim = h('div.scrim', { hidden: true, onclick: closeSidebar });

  const bellDot = h('span.dot', { hidden: true });
  const bellWrap = h('div.dropdown');
  const bell = h('button.icon-btn', { type: 'button', 'aria-label': t('nav.notifications'), onclick: () => toggleBell(bellWrap) }, icon('bell'), bellDot);
  bellWrap.append(bell);

  const userWrap = h('div.dropdown');
  const primaryRole = me.roles.find((r) => r !== 'super_admin') || me.roles[0];
  userWrap.append(h('button.user-chip', { type: 'button', onclick: () => toggleUserMenu(userWrap), 'aria-haspopup': 'menu' },
    avatar(me.full_name), h('div.utext', h('div.uname', me.full_name), h('div.urole', tv('role', supportMode() ? 'super_admin' : primaryRole)))));

  const topbar = h('header.topbar',
    h('button.icon-btn.menu-btn', { type: 'button', 'aria-label': t('nav.menu'), onclick: openSidebar }, icon('menu')),
    h('div.inst-name', instName),
    h('div.spacer'),
    langSwitch(),
    hasBell() ? bellWrap : null,
    userWrap);

  const banner = supportMode() ? h('div.banner-support', icon('alert'),
    h('span', t('support.banner', { name: me.institution?.name || session.institution?.name || '' })),
    h('span.spacer'),
    h('button.btn.btn-sm', { type: 'button', onclick: exitInstitution }, icon('logout'), t('support.exit'))) : null;

  const content = h('main.content', { id: 'content', tabindex: -1 });
  const root = h('div.layout', sidebar, scrim, h('div.main', banner, topbar, content));
  mount(app, root);
  layout = { root, content, nav, sidebar, scrim, bellDot };
  refreshBadges();
}

function langSwitch() {
  return h('div.lang-switch', Object.entries(LANGS).map(([code, d]) => h('button', {
    type: 'button', class: code === getLang() ? 'on' : null, title: d.name, 'aria-label': d.name, onclick: () => changeLang(code),
  }, d.short)));
}

export async function changeLang(code) {
  setLang(code);
  if (state.me) api('/me', { method: 'PATCH', body: { locale: code } }).then(() => { state.me.locale = code; }).catch(() => {});
  rebuild();
}

export function rebuild() {
  layout = null;
  current = null;
  route();
}

function setActiveNav(path) {
  if (!layout) return;
  const href = `#/${path}`;
  let best = null;
  for (const a of layout.nav.querySelectorAll('a')) {
    const base = a.dataset.href;
    if (href === base || href.startsWith(`${base}/`)) { if (!best || base.length > best.dataset.href.length) best = a; }
    a.classList.remove('active');
  }
  best?.classList.add('active');
}

function openSidebar() { layout?.sidebar.classList.add('open'); if (layout) layout.scrim.hidden = false; }
function closeSidebar() { layout?.sidebar.classList.remove('open'); if (layout) layout.scrim.hidden = true; }

let openPanel = null;
function closePanel() { openPanel?.remove(); openPanel = null; }
document.addEventListener('mousedown', (e) => { if (openPanel && !e.target.closest('.dropdown')) closePanel(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closePanel(); });

function toggleUserMenu(wrap) {
  if (openPanel && wrap.contains(openPanel)) { closePanel(); return; }
  closePanel();
  const item = (ic, label, fn) => h('button.menu-item', { type: 'button', role: 'menuitem', onclick: () => { closePanel(); fn(); } }, icon(ic), label);
  openPanel = h('div.dropdown-panel.menu', { role: 'menu' },
    item('user', t('account.title'), () => go('account')),
    item('key', t('account.change_password'), () => go('change-password')),
    supportMode() ? item('logout', t('support.exit'), exitInstitution) : null,
    h('div.menu-sep'),
    item('logout', t('auth.logout'), logout));
  wrap.append(openPanel);
}

async function toggleBell(wrap) {
  if (openPanel && wrap.contains(openPanel)) { closePanel(); return; }
  closePanel();
  const list = h('div.notif-list', loading());
  openPanel = h('div.dropdown-panel',
    h('div.card-head', h('h3', t('nav.notifications')),
      h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: async () => { await api('/notifications/read-all', { method: 'POST' }).catch(toastError); closePanel(); refreshBadges(); } }, t('notif.mark_all'))),
    list,
    h('div.table-foot', h('a', { href: '#/notifications', onclick: closePanel }, t('notif.view_all'))));
  wrap.append(openPanel);
  try {
    const rows = (await api('/notifications')).slice(0, 12);
    mount(list, rows.length ? rows.map((n) => notifications.item(n, () => { closePanel(); refreshBadges(); })) : emptyState(t('notif.empty'), { iconName: 'bell' }));
  } catch (e) { mount(list, errorState(e)); }
}

/** Unread notifications + sidebar counters (pending absence requests, pending accounts, ...). */
export async function refreshBadges() {
  if (!layout || !hasBell()) return;
  const jobs = [
    api('/notifications/unread-count').then((r) => { state.unread = r.count; }),
  ];
  if (RULES.absence()) jobs.push(api('/absence-requests', { query: { status: isTeacher() && !can('absence.reopen') ? 'pending' : 'pending,needs_admin_review' } }).then((r) => { badgeCounts.pendingAbsence = r.filter((x) => x.status === 'pending' || can('absence.reopen')).length; }));
  if (isSuper() && !supportMode() && RULES.platform()) jobs.push(api('/platform/institutions', { query: { approval_status: 'pending' } }).then((r) => { badgeCounts.pendingInstitutions = r.length; }));
  if (RULES.substitutions()) jobs.push(api('/substitutions', { query: { date: today(), status: 'open' } }).then((r) => { badgeCounts.openSubstitutions = r.length; }));
  if (RULES.admissions()) jobs.push(api('/admissions/summary').then((r) => { badgeCounts.newAdmissions = r.find((x) => x.status === 'submitted')?.n || 0; }));
  if (RULES.bookings() && can('bookings.manage')) jobs.push(api('/bookings', { query: { status: 'pending' } }).then((r) => { badgeCounts.pendingBookings = r.length; }));
  if (RULES.staff()) jobs.push(api('/staff/leaves', { query: { status: 'pending' } }).then((r) => { badgeCounts.pendingLeaves = r.length; }));
  if (RULES.usersManage()) jobs.push(api('/users', { query: { status: 'pending' } }).then((r) => { badgeCounts.pendingUsers = r.length; }));
  if (RULES.moderation()) jobs.push(api('/messages/reports', { query: { status: 'open' } }).then((r) => { badgeCounts.openReports = r.length; }));
  if (RULES.messages()) jobs.push(api('/messages/conversations').then((r) => { badgeCounts.unreadMessages = r.reduce((a, c) => a + (c.unread || 0), 0); }));
  await Promise.allSettled(jobs);
  if (!layout) return;
  layout.bellDot.hidden = !state.unread;
  layout.bellDot.textContent = state.unread > 99 ? '99+' : String(state.unread);
  for (const a of layout.nav.querySelectorAll('a[data-counter]')) {
    const c = a.dataset.counter && badgeCounts[a.dataset.counter];
    const el = a.querySelector('.count');
    if (el) { el.hidden = !c; el.textContent = String(c || ''); }
  }
}
window.addEventListener('edu:changed', () => refreshBadges());
setInterval(() => { if (document.visibilityState === 'visible') refreshBadges(); }, 60_000);

// ------------------------------------------------------------------ session actions
export async function logout() {
  try { await api('/auth/logout', { method: 'POST', body: {} }); } catch { /* ignore */ }
  session.clear();
  state.me = null;
  invalidate();
  layout = null;
  go('login');
}

export async function enterInstitution(inst) {
  session.enterInstitution({ id: inst.id, name: inst.name, type: inst.type });
  invalidate();
  state.me = null;
  layout = null;
  try { await loadMe(); } catch (e) { session.enterInstitution(null); toastError(e); }
  go('overview');
  toast(t('support.entered', { name: inst.name }), 'info');
}

export async function exitInstitution() {
  session.enterInstitution(null);
  invalidate();
  state.me = null;
  layout = null;
  await loadMe().catch(() => {});
  go('platform/institutions');
}

export async function afterLogin(sessionBody) {
  session.save(sessionBody);
  session.enterInstitution(null);
  invalidate();
  state.me = null;
  layout = null;
  await loadMe();
  initLang(state.me.locale);
  go(state.me.must_change_password ? 'change-password' : homePath());
}

setAuthLostHandler((code) => {
  state.me = null;
  layout = null;
  if (parseHash().path !== 'login') {
    sessionStorage.setItem('edu.loginNotice', code || 'session_expired');
    go('login');
  }
});

// ------------------------------------------------------------------ global error reporting
window.addEventListener('error', (e) => reportClientError(e.message, e.error?.stack));
window.addEventListener('unhandledrejection', (e) => {
  if (e.reason instanceof ApiError) { if (e.reason.status !== 401) toastError(e.reason); return; }
  reportClientError(e.reason?.message || String(e.reason), e.reason?.stack);
});

// ------------------------------------------------------------------ start
initLang(session.user?.locale);
window.addEventListener('hashchange', route);
route();
