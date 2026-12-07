// Staff affairs: profiles (salary only for the principal / president), leave requests and approvals,
// and "my leave" for every employee (balance + own requests).
import { refreshBadges } from '../app.js';
import { api, uploadFiles } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateTime, fmtNum, t, tv } from '../i18n.js';
import { can, hasRole, myId } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, confirmDialog, emptyState, field, formModal, input, load, modal,
  pageHead, progress, roleBadges, searchInput, select, statCard, table, tabs, textarea, toast, toastError, today,
} from '../ui.js';
import { money } from './fees.js';

const KINDS = ['annual', 'sick', 'emergency', 'unpaid'];
const CONTRACTS = ['full_time', 'part_time', 'contract', 'temporary', 'volunteer'];
const TONE = { pending: 'warning', approved: 'success', rejected: 'danger', cancelled: '' };
const TEACHING = ['teacher', 'professor'];
const seesSalary = () => hasRole('school_principal', 'university_president');
export const leaveBadge = (s) => badge(tv('leave.status', s), TONE[s] ?? '');
const range = (l) => (l.starts_on === l.ends_on ? fmtDate(l.starts_on) : `${fmtDate(l.starts_on)} → ${fmtDate(l.ends_on)}`);

// ------------------------------------------------------------------ staff (staff.manage)
export async function render(el, ctx) {
  document.title = `${t('nav.staff')} · ${t('app.name')}`;
  let tab = ['people', 'leaves', 'settings'].includes(ctx.query.tab) ? ctx.query.tab : 'people';
  const tabsBox = h('div'); const body = h('div');
  const draw = () => {
    mount(tabsBox, tabs([
      { id: 'people', label: t('staff.tab_people'), icon: 'users' },
      { id: 'leaves', label: t('staff.tab_leaves'), icon: 'calendar' },
      can('institution.settings') ? { id: 'settings', label: t('nav.settings'), icon: 'settings' } : null,
    ].filter(Boolean), tab, (id) => { tab = id; history.replaceState(null, '', `#/staff?tab=${id}`); draw(); }));
    if (tab === 'people') peopleTab(body);
    else if (tab === 'leaves') leavesTab(body);
    else settingsTab(body);
  };
  mount(el, pageHead(t('nav.staff'), { sub: t('staff.sub'), actions: can('leave.request') ? h('a.btn', { href: '#/leave' }, icon('calendar'), t('nav.my_leave')) : null }), card(tabsBox, body));
  draw();
}

async function peopleTab(el) {
  const f = { q: '', role: '' };
  const box = h('div');
  const role = select(['teacher', 'professor', 'staff', 'supervisor', 'vice_principal'].map((r) => [r, tv('role', r)]), { placeholder: t('common.all') });
  role.onchange = () => { f.role = role.value; reload(); };
  const reload = () => load(box, async () => table([
    { label: t('users.full_name'), render: (u) => cellTitle(u.full_name, [u.employee_no ? `#${u.employee_no}` : null, u.job_title].filter(Boolean).join(' · ') || null) },
    { label: t('users.role'), render: (u) => roleBadges(u.roles) },
    { label: t('staff.department'), render: (u) => u.department || '—' },
    { label: t('staff.contract'), render: (u) => (u.contract_type ? tv('staff.contract_t', u.contract_type) : '—') },
    { label: t('staff.hire_date'), render: (u) => fmtDate(u.hire_date) },
    seesSalary() ? { label: t('staff.salary'), num: true, render: (u) => (u.salary != null ? money(u.salary) : '—') } : null,
    { label: '', render: (u) => (u.on_leave_today ? badge(t('staff.on_leave_today'), 'warning') : null) },
    { label: '', class: 'actions', render: (u) => h('button.btn.btn-sm', { type: 'button', onclick: () => profileDialog(u.id, reload) }, icon('edit')) },
  ].filter(Boolean), await api('/staff', { query: f }), { onRow: (u) => profileDialog(u.id, reload), empty: emptyState(t('staff.none'), { iconName: 'users' }) }));
  mount(el, h('div.filters', h('div.field.wide', h('label', t('common.search')), searchInput({ placeholder: t('staff.search_ph'), onInput: (v) => { f.q = v; reload(); } })), field(t('users.role'), role)), box);
  await reload();
}

async function profileDialog(id, after) {
  let p;
  try { p = await api(`/staff/${id}`); } catch (e) { toastError(e); return; }
  const no = input({ value: p.employee_no || '', dir: 'ltr' });
  const job = input({ value: p.job_title || '', placeholder: t('staff.job_ph') });
  const dep = input({ value: p.department || '' });
  const hire = input({ type: 'date', value: p.hire_date || '' });
  const contract = select(CONTRACTS.map((c) => [c, tv('staff.contract_t', c)]), { value: p.contract_type || '', placeholder: t('common.none') });
  const salary = input({ type: 'number', min: 0, step: '0.01', value: p.salary ?? '', dir: 'ltr' });
  const days = input({ type: 'number', min: 0, max: 365, value: p.annual_leave_days ?? '', dir: 'ltr', placeholder: t('staff.default_days') });
  const notes = textarea({ rows: 2, value: p.notes || '' });
  const b = p.leave_balance;
  formModal({
    title: p.full_name, size: 'lg',
    body: [
      h('div.row', roleBadges(p.roles), p.on_leave_today ? badge(t('staff.on_leave_today'), 'warning') : null, h('span.spacer'), h('span.small.muted.ltr', p.email || p.phone || '')),
      b ? balanceCards(b) : null,
      h('div.form-grid',
        field(t('staff.employee_no'), no), field(t('staff.job_title'), job), field(t('staff.department'), dep), field(t('staff.hire_date'), hire),
        field(t('staff.contract'), contract), field(t('staff.annual_days'), days, { hint: t('staff.annual_days_hint') }),
        seesSalary() ? field(t('staff.salary'), salary, { hint: t('staff.salary_hint') }) : null,
        field(t('fee.notes'), notes, { full: true })),
    ],
    onSubmit: async () => {
      const body = {
        employee_no: no.value.trim() || null, job_title: job.value.trim() || null, department: dep.value.trim() || null, hire_date: hire.value || null,
        contract_type: contract.value || null, annual_leave_days: days.value === '' ? null : Number(days.value), notes: notes.value.trim() || null,
      };
      if (seesSalary()) body.salary = salary.value === '' ? null : Number(salary.value);
      await api(`/staff/${id}`, { method: 'PUT', body });
      toast(t('common.saved'), 'success'); after();
    },
  });
}

function balanceCards(b) {
  return h('div.cards.cards-sm',
    statCard({ label: t('leave.allowance'), value: b.allowance, iconName: 'calendar' }),
    statCard({ label: t('leave.used'), value: b.used, iconName: 'check', tone: 'info' }),
    statCard({ label: t('leave.pending'), value: b.pending, iconName: 'clock', tone: 'warning' }),
    statCard({ label: t('leave.available'), value: b.available, iconName: 'award', tone: b.available > 0 ? 'success' : 'danger', sub: t('leave.year_n', { y: b.year }) }));
}

async function leavesTab(el) {
  const f = { status: 'pending' };
  const st = select(['pending', 'approved', 'rejected', 'cancelled'].map((s) => [s, tv('leave.status', s)]), { value: f.status, placeholder: t('common.all') });
  st.onchange = () => { f.status = st.value; reload(); };
  const box = h('div');
  const reload = () => load(box, async () => leaveTable(await api('/staff/leaves', { query: f }), reload, { admin: true }));
  mount(el, h('div.filters', field(t('abs.status'), st), h('span.small.muted.grow', icon('info'), ' ', t('staff.teacher_leave_hint'), ' ', h('a', { href: '#/substitutions?tab=absences' }, t('nav.substitutions')))), box);
  await reload();
}

function leaveTable(rows, after, { admin = false } = {}) {
  return table([
    admin ? { label: t('users.full_name'), render: (l) => cellTitle(l.user_name, [l.user_roles?.map((r) => tv('role', r)).join('، '), l.job_title].filter(Boolean).join(' · ')) } : null,
    { label: t('leave.kind'), render: (l) => badge(tv('leave.kind_t', l.kind), l.kind === 'sick' ? 'info plain' : l.kind === 'emergency' ? 'danger plain' : 'outline plain') },
    { label: t('sub.dates'), render: (l) => range(l) },
    { label: t('leave.days'), num: true, render: (l) => fmtNum(l.days) },
    { label: t('sub.reason'), render: (l) => l.reason || h('span.muted', '—') },
    { label: t('abs.status'), render: (l) => h('div', leaveBadge(l.status), l.decision_note ? h('div.cell-sub', l.decision_note) : null, l.decided_by_name ? h('div.cell-sub', `${l.decided_by_name} · ${fmtDateTime(l.decided_at)}`) : null) },
    {
      label: '', class: 'actions', render: (l) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
        admin && l.status === 'pending' && l.user_id !== myId() ? [
          h('button.btn.btn-sm.btn-success', { type: 'button', onclick: () => decide(l, true, after) }, icon('check'), t('leave.approve')),
          h('button.btn.btn-sm.btn-danger', { type: 'button', onclick: () => decide(l, false, after) }, icon('x'), t('leave.reject')),
        ] : null,
        !admin && l.status === 'pending' ? h('button.btn.btn-sm', { type: 'button', onclick: async () => { if (await confirmDialog(t('leave.cancel_confirm'), { danger: true, okLabel: t('leave.cancel') })) { try { await api(`/staff/leaves/${l.id}/cancel`, { method: 'POST' }); after(); } catch (e) { toastError(e); } } } }, icon('x'), t('leave.cancel')) : null),
    },
  ].filter(Boolean), rows, { empty: emptyState(t('leave.none'), { iconName: 'calendar' }) });
}

function decide(l, approve, after) {
  const teacher = (l.user_roles || []).some((r) => TEACHING.includes(r));
  const note = textarea({ rows: 2, placeholder: approve ? t('leave.note_ph') : t('leave.reject_ph') });
  formModal({
    title: `${approve ? t('leave.approve') : t('leave.reject')} · ${l.user_name}`, size: 'sm',
    submitLabel: approve ? t('leave.approve') : t('leave.reject'), submitClass: approve ? 'btn-success' : 'btn-danger',
    body: [
      h('div', h('strong', tv('leave.kind_t', l.kind)), ' · ', range(l), ' · ', t('leave.n_days', { n: fmtNum(l.days) })),
      approve && teacher ? alertBox('info', t('leave.teacher_approve_hint')) : null,
      field(t('adm.note'), note, { required: !approve }),
    ],
    onSubmit: async () => {
      if (!approve && !note.value.trim()) throw { code: 'note_required' };
      await api(`/staff/leaves/${l.id}/${approve ? 'approve' : 'reject'}`, { method: 'POST', body: { note: note.value.trim() || undefined } });
      if (approve && teacher) {
        setTimeout(() => { const rm = modal({
          title: t('leave.approved'), size: 'sm',
          body: [alertBox('success', t('leave.teacher_approved', { name: l.user_name })), h('div', h('a.btn.btn-primary', { href: `#/substitutions?date=${l.starts_on}`, onclick: () => rm.close() }, icon('repeat'), t('leave.view_covers')))],
        }); }, 0);
      } else toast(approve ? t('leave.approved') : t('leave.rejected'), 'success');
      after(); refreshBadges();
    },
  });
}

async function settingsTab(el) {
  await load(el, async () => {
    const s = await api('/staff/settings');
    const days = input({ type: 'number', min: 0, max: 365, value: s.annual_leave_days, dir: 'ltr' });
    return h('div.card-body.stack', { style: { maxWidth: '560px' } }, field(t('staff.annual_days_default'), days, { hint: t('staff.annual_days_hint') }),
      h('div', h('button.btn.btn-primary', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api('/staff/settings', { method: 'PATCH', body: { annual_leave_days: Number(days.value) } }); toast(t('common.saved'), 'success'); } catch (er) { toastError(er); } }) }, icon('check'), t('common.save'))));
  });
}

// ------------------------------------------------------------------ my leave (leave.request)
export async function mine(el) {
  document.title = `${t('nav.my_leave')} · ${t('app.name')}`;
  const balBox = h('div'); const listBox = h('div');
  const reload = async () => {
    await load(balBox, async () => h('div.card-body', balanceCards(await api('/staff/leave-balance'))));
    await load(listBox, async () => leaveTable(await api('/staff/leaves', { query: { user_id: myId() } }), reload));
  };
  mount(el,
    pageHead(t('nav.my_leave'), { sub: t('leave.sub'), actions: h('button.btn.btn-primary', { type: 'button', onclick: () => requestDialog(reload) }, icon('plus'), t('leave.new')) }),
    card(cardHead(t('leave.balance')), balBox),
    h('div.mt'),
    card(cardHead(t('leave.my_requests')), listBox));
  await reload();
}

function requestDialog(after) {
  const kind = select(KINDS.map((k) => [k, tv('leave.kind_t', k)]), { value: 'annual' });
  const from = input({ type: 'date', value: today(1), required: true });
  const to = input({ type: 'date', value: today(1), required: true });
  from.onchange = () => { if (to.value < from.value) to.value = from.value; };
  const reason = textarea({ rows: 2 });
  const file = h('input.input', { type: 'file', multiple: true });
  formModal({
    title: t('leave.new'),
    body: [
      h('div.form-grid', field(t('leave.kind'), kind, { full: true }), field(t('common.from'), from, { required: true }), field(t('common.to'), to, { required: true }),
        field(t('sub.reason'), reason, { full: true }), field(t('leave.attachment'), file, { full: true, hint: t('leave.attachment_hint') })),
      hasRole(...TEACHING) ? alertBox('info', t('leave.teacher_hint')) : null,
    ],
    onSubmit: async () => {
      const ids = file.files.length ? (await uploadFiles([...file.files], { sensitive: true })).map((x) => x.id) : undefined;
      await api('/staff/leaves', { method: 'POST', body: { kind: kind.value, starts_on: from.value, ends_on: to.value, reason: reason.value.trim() || undefined, file_ids: ids } });
      toast(t('leave.sent'), 'success'); after();
    },
  });
}
void progress;
