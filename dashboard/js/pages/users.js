// Users: directory with filters, create/edit, approve, suspend, reset password, import, parent links.
import { refreshBadges } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { errorText, fmtDate, fmtDateTime, fmtNum, fmtRelative, t, tv } from '../i18n.js';
import { can, invalidate, isUniversity, lookups, state } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, confirmDialog, downloadText, emptyState, field, formModal,
  input, load, loading, modal, pageHead, roleBadges, searchInput, secretBox, select, statusBadge, table, tabs, toCsv, toast, toastError,
} from '../ui.js';

export const roleOptions = () => (isUniversity()
  ? ['student', 'parent', 'professor', 'staff', 'supervisor', 'vice_principal', 'university_president']
  : ['student', 'parent', 'teacher', 'staff', 'supervisor', 'vice_principal', 'school_principal']);

function showTempPassword(user, password) {
  modal({
    title: t('users.created_title'),
    body: [
      alertBox('success', t('users.created_text', { name: user.full_name })),
      password ? h('div.stack-sm', h('strong', t('users.temp_password')), secretBox(password), h('div.small.muted', t('users.temp_password_hint'))) : h('div.muted', t('users.password_set')),
    ],
  });
}

// ------------------------------------------------------------------ create
export async function createUserDialog(onDone, preset = {}) {
  const sections = await lookups.sections().catch(() => []);
  const students = await api('/users', { query: { role: 'student' } }).catch(() => []);
  const name = input({ required: true, minlength: 3 });
  const email = input({ type: 'email', dir: 'ltr' });
  const phone = input({ type: 'tel', dir: 'ltr', placeholder: '+963…' });
  const password = input({ type: 'text', dir: 'ltr', placeholder: t('users.password_auto'), autocomplete: 'off' });
  const role = select(roleOptions().map((r) => [r, tv('role', r)]), { value: preset.role || 'student' });
  const section = select(sections.map((s) => [s.id, s.display_name]), { placeholder: t('common.none') });
  const studentNo = input({ dir: 'ltr' });
  const dob = input({ type: 'date' });
  const employeeNo = input({ dir: 'ltr' });
  const spec = input();
  const relation = select([['father', t('rel.father')], ['mother', t('rel.mother')], ['guardian', t('rel.guardian')]], { value: 'guardian' });
  const childBoxes = students.map((s) => ({ s, cb: h('input', { type: 'checkbox', value: s.id }) }));
  const childFilter = input({ type: 'search', placeholder: t('users.search_students') });
  const childList = h('div.stack-sm', { style: { maxHeight: '180px', overflowY: 'auto', border: '1px solid var(--border)', borderRadius: '8px', padding: '.5rem' } },
    childBoxes.length ? childBoxes.map(({ s, cb }) => h('label.check', { dataset: { name: `${s.full_name} ${s.student_no || ''}`.toLowerCase() } }, cb, h('span', s.full_name), h('span.small.muted', ` ${s.student_no || ''} · ${s.section_name || ''}`))) : h('span.muted.small', t('common.empty')));
  childFilter.oninput = () => { const q = childFilter.value.toLowerCase(); for (const l of childList.querySelectorAll('label')) l.hidden = q && !l.dataset.name.includes(q); };

  const studentF = h('div.form-grid.full', field(t('common.section'), section), field(t('users.student_no'), studentNo), field(t('users.dob'), dob));
  const teacherF = h('div.form-grid.full', field(t('users.employee_no'), employeeNo), field(t('users.specialization'), spec));
  const parentF = h('div.stack-sm.full', field(t('users.relation'), relation), field(t('users.children'), h('div.stack-sm', childFilter, childList)));
  const sync = () => {
    const r = role.value;
    studentF.hidden = r !== 'student';
    teacherF.hidden = !(r === 'teacher' || r === 'professor');
    parentF.hidden = r !== 'parent';
  };
  role.onchange = sync; sync();

  formModal({
    title: t('users.create'), size: 'lg', submitLabel: t('users.create'),
    body: h('div.form-grid',
      field(t('users.role'), role, { required: true }),
      field(t('users.full_name'), name, { required: true }),
      field(t('users.email'), email), field(t('users.phone'), phone, { hint: t('users.phone_hint') }),
      field(t('users.password'), password, { hint: t('users.password_hint'), full: true }),
      studentF, teacherF, parentF,
      h('div.full.small.muted', t('users.email_or_phone'))),
    onSubmit: async () => {
      const r = role.value;
      const body = { full_name: name.value.trim(), email: email.value.trim() || undefined, phone: phone.value.trim() || undefined, password: password.value || undefined, roles: [r] };
      if (r === 'student') Object.assign(body, { section_id: section.value || undefined, student_no: studentNo.value.trim() || undefined, date_of_birth: dob.value || undefined });
      if (r === 'teacher' || r === 'professor') Object.assign(body, { employee_no: employeeNo.value.trim() || undefined, specialization: spec.value.trim() || undefined });
      if (r === 'parent') Object.assign(body, { relation: relation.value, children: childBoxes.filter((x) => x.cb.checked).map((x) => x.s.id) });
      const out = await api('/users', { method: 'POST', body });
      invalidate('teachers'); invalidate('sections');
      showTempPassword(out.user, out.temporary_password);
      onDone?.(out);
    },
  });
}

// ------------------------------------------------------------------ actions
export async function resetPassword(u) {
  if (!(await confirmDialog(t('users.reset_confirm', { name: u.full_name }), { okLabel: t('users.reset_password'), danger: true }))) return;
  try {
    const r = await api(`/users/${u.id}/reset-password`, { method: 'POST' });
    modal({ title: t('users.reset_password'), body: [alertBox('info', t('users.reset_done', { name: u.full_name })), secretBox(r.temporary_password)] });
  } catch (e) { toastError(e); }
}

export async function setStatus(u, status, after) {
  const msg = status === 'suspended' ? t('users.suspend_confirm', { name: u.full_name }) : u.status === 'pending' ? t('users.approve_confirm', { name: u.full_name }) : t('users.activate_confirm', { name: u.full_name });
  if (!(await confirmDialog(msg, { danger: status === 'suspended', okLabel: status === 'suspended' ? t('users.suspend') : u.status === 'pending' ? t('users.approve') : t('users.activate') }))) return;
  try {
    await api(`/users/${u.id}`, { method: 'PATCH', body: { status } });
    toast(t('common.saved'), 'success');
    refreshBadges();
    after?.();
  } catch (e) { toastError(e); }
}

function editDialog(u, after) {
  const name = input({ value: u.full_name });
  const email = input({ type: 'email', dir: 'ltr', value: u.email || '' });
  const phone = input({ type: 'tel', dir: 'ltr', value: u.phone || '' });
  const isStudent = u.roles.includes('student');
  const studentNo = input({ dir: 'ltr', value: u.student?.student_no || '' });
  const dob = input({ type: 'date', value: u.student?.date_of_birth || '' });
  const roleBoxes = roleOptions().map((r) => ({ r, cb: h('input', { type: 'checkbox', checked: u.roles.includes(r) }) }));
  formModal({
    title: t('users.edit'), size: 'lg',
    body: h('div.form-grid',
      field(t('users.full_name'), name, { required: true, full: true }),
      field(t('users.email'), email), field(t('users.phone'), phone),
      isStudent ? [field(t('users.student_no'), studentNo), field(t('users.dob'), dob)] : null,
      field(t('users.roles'), h('div.switch-list', roleBoxes.map(({ r, cb }) => h('label.check', cb, h('span', tv('role', r))))), { full: true, hint: t('users.roles_hint') })),
    onSubmit: async () => {
      const roles = roleBoxes.filter((x) => x.cb.checked).map((x) => x.r);
      const body = { full_name: name.value.trim(), email: email.value.trim() || null, phone: phone.value.trim() || null };
      if (roles.length && roles.sort().join() !== [...u.roles].sort().join() && u.id !== state.me.id) body.roles = roles;
      if (isStudent) { body.student_no = studentNo.value.trim() || null; body.date_of_birth = dob.value || null; }
      await api(`/users/${u.id}`, { method: 'PATCH', body });
      toast(t('common.saved'), 'success');
      invalidate('teachers');
      after?.();
    },
  });
}

// ------------------------------------------------------------------ list
export async function list(el, ctx) {
  document.title = `${t('nav.users')} · ${t('app.name')}`;
  const manage = can('users.manage');
  const f = { role: ctx.query.role || '', status: ctx.query.status || '', section_id: ctx.query.section_id || '', q: ctx.query.q || '' };
  const sections = await lookups.sections().catch(() => []);
  const tableBox = h('div');
  const countEl = h('span.muted.small');
  const reload = () => load(tableBox, async () => {
    const rows = await api('/users', { query: f });
    countEl.textContent = t('users.count', { n: fmtNum(rows.length) });
    return table([
      { label: t('users.full_name'), render: (u) => cellTitle(u.full_name, [u.email, u.phone].filter(Boolean).join(' · ') || null) },
      { label: t('users.roles'), render: (u) => roleBadges(u.roles) },
      { label: t('users.student_info'), render: (u) => (u.student_no || u.section_name ? cellTitle(u.section_name || '—', u.student_no ? `#${u.student_no}` : null) : h('span.muted', '—')) },
      { label: t('users.status'), render: (u) => statusBadge(u.status) },
      { label: t('users.last_active'), render: (u) => h('span.small', { title: fmtDateTime(u.last_active_at) }, u.last_active_at ? fmtRelative(u.last_active_at) : t('common.never')) },
      {
        label: '', class: 'actions', render: (u) => (manage ? h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          u.status === 'pending' ? h('button.btn.btn-sm.btn-success', { type: 'button', onclick: () => setStatus(u, 'active', reload) }, icon('check'), t('users.approve')) : null,
          u.status === 'active' && u.id !== state.me.id ? h('button.btn.btn-sm', { type: 'button', title: t('users.suspend'), onclick: () => setStatus(u, 'suspended', reload) }, icon('ban')) : null,
          u.status === 'suspended' ? h('button.btn.btn-sm', { type: 'button', onclick: () => setStatus(u, 'active', reload) }, t('users.activate')) : null,
          h('button.btn.btn-sm', { type: 'button', title: t('users.reset_password'), onclick: () => resetPassword(u) }, icon('key')),
          h('a.btn.btn-sm', { href: `#/users/${u.id}` }, t('common.details'))) : h('a.btn.btn-sm', { href: `#/users/${u.id}` }, t('common.details'))),
      },
    ], rows, { onRow: (u) => { location.hash = `#/users/${u.id}`; }, empty: emptyState(t('users.empty'), { iconName: 'users' }) });
  });

  const roleSel = select(roleOptions().map((r) => [r, tv('role', r)]), { value: f.role, placeholder: t('users.all_roles') });
  roleSel.onchange = () => { f.role = roleSel.value; reload(); };
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { value: f.section_id, placeholder: t('common.all_sections') });
  secSel.onchange = () => { f.section_id = secSel.value; reload(); };
  const statusTabs = h('div');
  const drawTabs = () => mount(statusTabs, tabs([
    { id: '', label: t('common.all') }, { id: 'active', label: tv('status', 'active') },
    { id: 'pending', label: t('users.pending_approval'), icon: 'clock' }, { id: 'suspended', label: tv('status', 'suspended') },
  ], f.status, (id) => { f.status = id; drawTabs(); reload(); }));
  drawTabs();

  mount(el,
    pageHead(t('nav.users'), {
      sub: countEl,
      actions: manage ? [
        h('a.btn', { href: '#/signup-requests' }, icon('inbox'), t('nav.signup_requests')),
        h('a.btn', { href: '#/users/import' }, icon('upload'), t('users.import')),
        h('button.btn.btn-primary', { type: 'button', onclick: () => createUserDialog(reload, { role: f.role }) }, icon('plus'), t('users.create')),
      ] : null,
    }),
    card(
      h('div.filters',
        h('div.field.wide', h('label', t('common.search')), searchInput({ value: f.q, placeholder: t('users.search_hint'), onInput: (v) => { f.q = v; reload(); } })),
        field(t('users.role'), roleSel), field(t('common.section'), secSel)),
      statusTabs, tableBox));
  await reload();
}

// ------------------------------------------------------------------ detail
export async function detail(el, ctx) {
  const id = ctx.params.id;
  const manage = can('users.manage');
  const draw = () => load(el, async () => {
    const u = await api(`/users/${id}`);
    document.title = `${u.full_name} · ${t('app.name')}`;
    const [sections, grades] = await Promise.all([
      u.student ? lookups.sections().catch(() => []) : [],
      u.student && can('grades.view_all', 'grades.enter') ? api(`/grades/student/${id}`).catch(() => null) : null,
    ]);
    const enrollSel = select(sections.map((s) => [s.id, s.display_name]), { value: u.student?.section_id || '', placeholder: t('common.none') });
    return [
      pageHead(u.full_name, {
        back: { href: '#/users', label: t('nav.users') },
        sub: h('div.row', roleBadges(u.roles), statusBadge(u.status)),
        actions: manage ? [
          h('button.btn', { type: 'button', onclick: () => editDialog(u, draw) }, icon('edit'), t('common.edit')),
          h('button.btn', { type: 'button', onclick: () => resetPassword(u) }, icon('key'), t('users.reset_password')),
          u.status === 'pending' ? h('button.btn.btn-success', { type: 'button', onclick: () => setStatus(u, 'active', draw) }, icon('check'), t('users.approve')) : null,
          u.status === 'active' && u.id !== state.me.id ? h('button.btn.btn-danger', { type: 'button', onclick: () => setStatus(u, 'suspended', draw) }, icon('ban'), t('users.suspend')) : null,
          u.status === 'suspended' ? h('button.btn.btn-success', { type: 'button', onclick: () => setStatus(u, 'active', draw) }, t('users.activate')) : null,
        ] : null,
      }),
      h('div.grid.grid-2',
        card(cardHead(t('users.profile')), h('div.card-body', h('dl.dl',
          h('dt', t('users.email')), h('dd', h('span.ltr', u.email || '—')),
          h('dt', t('users.phone')), h('dd', h('span.ltr', u.phone || '—')),
          h('dt', t('users.language')), h('dd', u.locale || '—'),
          h('dt', t('users.created_at')), h('dd', fmtDateTime(u.created_at)),
          h('dt', t('users.last_login')), h('dd', fmtDateTime(u.last_login_at)),
          h('dt', t('users.last_active')), h('dd', u.last_active_at ? fmtRelative(u.last_active_at) : t('common.never'))))),
        u.student ? card(cardHead(t('users.student_info')), h('div.card-body.stack', h('dl.dl',
          h('dt', t('users.student_no')), h('dd', u.student.student_no || '—'),
          h('dt', t('users.dob')), h('dd', fmtDate(u.student.date_of_birth)),
          h('dt', t('common.section')), h('dd', u.student.section_name || '—'),
          h('dt', t('users.minor')), h('dd', u.student.is_minor ? t('common.yes') : t('common.no')),
          h('dt', t('users.parental_consent')), h('dd', u.student.parental_consent_at ? fmtDate(u.student.parental_consent_at) : h('span.muted', t('users.no_consent')))),
        can('enrollment.manage') ? h('div.row', field(t('users.enroll_in'), enrollSel), h('button.btn', {
          type: 'button', style: { alignSelf: 'flex-end' },
          onclick: (e) => busy(e.currentTarget, async () => { if (!enrollSel.value) return; try { await api(`/users/${id}/enroll`, { method: 'POST', body: { section_id: enrollSel.value } }); invalidate('sections'); toast(t('common.saved'), 'success'); draw(); } catch (er) { toastError(er); } }),
        }, t('users.enroll'))) : null,
        manage && u.student.is_minor && !u.student.parental_consent_at ? h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api(`/users/${id}/parental-consent`, { method: 'POST' }); draw(); } catch (er) { toastError(er); } }) }, icon('check'), t('users.record_consent')) : null)) : null),
      grades ? gradesCard(grades) : null,
      u.parents.length || u.student ? card(cardHead(t('users.parents'), can('enrollment.manage') ? h('a.btn.btn-sm', { href: '#/parent-links' }, t('nav.parent_links')) : null), table([
        { label: t('users.full_name'), render: (p) => h('a', { href: `#/users/${p.id}` }, p.full_name) },
        { label: t('users.relation'), render: (p) => tv('rel', p.relation) },
        { label: t('users.phone'), render: (p) => h('span.ltr', p.phone || '—') },
        { label: t('links.verified'), render: (p) => (p.verified_at ? badge(t('links.verified'), 'success') : badge(t('links.pending'), 'warning')) },
      ], u.parents, { empty: emptyState(t('users.no_parents'), { iconName: 'link' }) })) : null,
      u.children.length ? card(cardHead(t('users.children')), table([
        { label: t('users.full_name'), render: (c) => h('a', { href: `#/users/${c.id}` }, c.full_name) },
        { label: t('users.relation'), render: (c) => tv('rel', c.relation) },
        { label: t('links.verified'), render: (c) => (c.verified_at ? badge(t('links.verified'), 'success') : badge(t('links.pending'), 'warning')) },
      ], u.children)) : null,
      u.teaching.length ? card(cardHead(t('users.teaching')), table([
        { label: t('common.section'), key: 'section_name' },
        { label: t('common.subject'), key: 'subject_name' },
        { label: t('struct.planned_assignments'), num: true, render: (x) => x.planned_assignments ?? '—' },
        { label: t('struct.planned_exams'), num: true, render: (x) => x.planned_exams ?? '—' },
      ], u.teaching)) : null,
    ].map((n) => { if (n?.classList) n.classList.add('mt'); return n; });
  });
  await draw();
}

/** Per-subject results of a student; universities also get credits, grade points, letter and the GPA. */
function gradesCard(g) {
  const uni = g.gpa != null || g.subjects.some((x) => x.letter);
  const pct = (v) => (v == null ? '—' : h('strong', { style: { color: v < 50 ? 'var(--danger)' : null } }, `${fmtNum(v)}%`));
  return card(
    cardHead(t('users.grades'),
      uni ? h('div.gpa', h('span.gpa-label', t('users.gpa')), h('span.gpa-value', g.gpa == null ? '—' : fmtNum(g.gpa, { minimumFractionDigits: 2, maximumFractionDigits: 2 })), h('span.small.muted', '/ 4.00')) : null,
      h('span.small.muted', `${t('users.overall')}: `, pct(g.overall_percent))),
    table([
      { label: t('common.subject'), render: (x) => cellTitle(x.subject_name, t('users.n_marks', { n: fmtNum(x.items.length) })) },
      { label: t('grades.average'), num: true, render: (x) => pct(x.percent) },
      uni ? { label: t('struct.f_credits'), num: true, render: (x) => fmtNum(x.credits) } : null,
      uni ? { label: t('users.grade_points'), num: true, render: (x) => (x.grade_points == null ? '—' : fmtNum(x.grade_points, { minimumFractionDigits: 1 })) } : null,
      uni ? { label: t('users.letter'), render: (x) => (x.letter ? badge(x.letter, /^A/.test(x.letter) ? 'success' : /^[BC]/.test(x.letter) ? 'info' : /^D/.test(x.letter) ? 'warning' : 'danger') : '—') } : null,
    ].filter(Boolean), g.subjects, { empty: emptyState(t('users.no_grades'), { iconName: 'award' }) }));
}

// ------------------------------------------------------------------ import
const TEMPLATE = [['الاسم', 'البريد', 'الهاتف', 'الدور', 'رقم الطالب', 'الشعبة', 'رقم الابن'],
  ['سارة أحمد', 'sara@example.com', '', 'طالب', 'S-3001', 'الصف الأول – A', ''],
  ['محمد أحمد', '', '+963911111111', 'ولي أمر', '', '', 'S-3001']];

export async function importPage(el) {
  document.title = `${t('users.import')} · ${t('app.name')}`;
  let file = null;
  const fileIn = h('input.input', { type: 'file', accept: '.xlsx,.csv' });
  const result = h('div');
  const previewBtn = h('button.btn', { type: 'button', disabled: true }, icon('eye'), t('users.import_preview'));
  const runBtn = h('button.btn.btn-primary', { type: 'button', disabled: true }, icon('upload'), t('users.import_run'));
  fileIn.onchange = () => { file = fileIn.files[0] || null; previewBtn.disabled = runBtn.disabled = !file; mount(result); };

  const send = async (dryRun) => {
    const fd = new FormData();
    fd.append('file', file);
    return api('/users/import', { method: 'POST', form: fd, query: { dry_run: dryRun ? 'true' : undefined } });
  };
  const report = (r, dryRun, nameById = {}) => {
    const created = r.results.filter((x) => x.ok && x.temporary_password);
    return card(
      cardHead(dryRun ? t('users.import_preview_title') : t('users.import_result_title'),
        !dryRun && created.length ? h('button.btn.btn-primary.btn-sm', {
          type: 'button',
          onclick: () => downloadText(`passwords-${new Date().toISOString().slice(0, 10)}.csv`, toCsv([
            [t('users.import_row'), t('users.full_name'), t('users.email'), t('users.phone'), t('users.temp_password')],
            ...created.map((x) => [x.row, nameById[x.user_id]?.full_name || '', nameById[x.user_id]?.email || '', nameById[x.user_id]?.phone || '', x.temporary_password]),
          ])),
        }, icon('download'), t('users.download_passwords')) : null),
      h('div.card-body.stack',
        h('div.cards',
          h('div.card.stat', h('div', h('div.stat-value', fmtNum(r.total)), h('div.stat-label', t('users.import_total')))),
          h('div.card.stat.tone-success', h('div', h('div.stat-value', fmtNum(r.created)), h('div.stat-label', dryRun ? t('users.import_would_create') : t('users.import_created')))),
          h('div.card.stat.tone-danger', h('div', h('div.stat-value', fmtNum(r.failed)), h('div.stat-label', t('users.import_failed'))))),
        dryRun && !r.failed ? alertBox('success', t('users.import_ready')) : null,
        dryRun && r.failed ? alertBox('warning', t('users.import_fix')) : null,
        !dryRun && created.length ? alertBox('warning', t('users.import_passwords_once')) : null),
      table([
        { label: t('users.import_row'), num: true, render: (x) => x.row },
        { label: t('users.status'), render: (x) => (x.ok ? badge(dryRun ? t('users.import_ok') : t('users.import_created_one'), 'success') : badge(t('users.import_error'), 'danger')) },
        { label: t('users.full_name'), render: (x) => nameById[x.user_id]?.full_name || (x.ok ? '—' : '') },
        { label: t('users.import_message'), render: (x) => (x.ok ? (x.temporary_password ? h('span.code', x.temporary_password) : '') : h('span', { style: { color: 'var(--danger)' } }, `${t(`err.${x.error}`) === `err.${x.error}` ? x.error : t(`err.${x.error}`)}${x.message && x.message !== x.error ? ` — ${x.message}` : ''}`)) },
      ], r.results));
  };
  previewBtn.onclick = () => busy(previewBtn, async () => {
    mount(result, loading());
    try { mount(result, report(await send(true), true)); } catch (e) { mount(result, alertBox('danger', errorText(e))); }
  });
  runBtn.onclick = () => busy(runBtn, async () => {
    if (!(await confirmDialog(t('users.import_confirm')))) return;
    mount(result, loading());
    try {
      const r = await send(false);
      const all = r.created ? await api('/users').catch(() => []) : [];
      const byId = Object.fromEntries(all.map((u) => [u.id, u]));
      invalidate();
      mount(result, report(r, false, byId));
      refreshBadges();
    } catch (e) { mount(result, alertBox('danger', errorText(e))); }
  });

  mount(el,
    pageHead(t('users.import'), { back: { href: '#/users', label: t('nav.users') }, sub: t('users.import_sub') }),
    h('div.grid.grid-2',
      card(cardHead(t('users.import_step1')), h('div.card-body.stack',
        h('p.muted', t('users.import_columns')),
        h('div.code', 'full_name | email | phone | role | student_no | section | password | parent_of'),
        h('div.code', 'الاسم | البريد | الهاتف | الدور | رقم الطالب | الشعبة | كلمة المرور | رقم الابن'),
        h('p.small.muted', t('users.import_roles_hint')),
        h('button.btn', { type: 'button', onclick: () => downloadText('users-template.csv', toCsv(TEMPLATE)) }, icon('download'), t('users.import_template')))),
      card(cardHead(t('users.import_step2')), h('div.card-body.stack',
        field(t('users.import_file'), fileIn, { hint: t('users.import_file_hint') }),
        h('div.row', previewBtn, runBtn),
        h('p.small.muted', t('users.import_dry_hint'))))),
    h('div.mt', result));
}

// ------------------------------------------------------------------ parent links
export async function parentLinks(el) {
  document.title = `${t('nav.parent_links')} · ${t('app.name')}`;
  let pendingOnly = true;
  const box = h('div');
  const tabBox = h('div');
  const reload = () => load(box, async () => {
    const rows = await api('/parent-links', { query: { pending: pendingOnly ? 'true' : undefined } });
    return table([
      { label: t('links.parent'), render: (r) => cellTitle(h('a', { href: `#/users/${r.parent_user_id}` }, r.parent_name), r.parent_phone ? h('span.ltr', r.parent_phone) : null) },
      { label: t('links.student'), render: (r) => cellTitle(h('a', { href: `#/users/${r.student_user_id}` }, r.student_name), r.student_no ? `#${r.student_no}` : null) },
      { label: t('users.relation'), render: (r) => tv('rel', r.relation) },
      { label: t('links.requested_at'), render: (r) => fmtDateTime(r.created_at) },
      { label: t('users.status'), render: (r) => (r.verified_at ? badge(t('links.verified'), 'success') : badge(t('links.pending'), 'warning')) },
      {
        label: '', class: 'actions', render: (r) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          !r.verified_at ? h('button.btn.btn-sm.btn-success', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api(`/parent-links/${r.id}/verify`, { method: 'POST' }); toast(t('links.verified_done'), 'success'); reload(); } catch (er) { toastError(er); } }) }, icon('check'), t('links.verify')) : null,
          h('button.btn.btn-sm', { type: 'button', title: t('common.delete'), onclick: async () => { if (await confirmDialog(t('links.delete_confirm'), { danger: true, okLabel: t('common.delete') })) { try { await api(`/parent-links/${r.id}`, { method: 'DELETE' }); reload(); } catch (er) { toastError(er); } } } }, icon('trash'))),
      },
    ], rows, { empty: emptyState(pendingOnly ? t('links.empty_pending') : t('common.empty'), { iconName: 'link' }) });
  });
  const drawTabs = () => mount(tabBox, tabs([{ id: 'p', label: t('links.pending_tab'), icon: 'clock' }, { id: 'a', label: t('common.all') }], pendingOnly ? 'p' : 'a', (id) => { pendingOnly = id === 'p'; drawTabs(); reload(); }));
  drawTabs();
  const create = async () => {
    const [parents, students] = await Promise.all([api('/users', { query: { role: 'parent' } }), api('/users', { query: { role: 'student' } })]);
    const p = select(parents.map((u) => [u.id, `${u.full_name}${u.phone ? ` (${u.phone})` : ''}`]), { placeholder: t('common.choose') });
    const s = select(students.map((u) => [u.id, `${u.full_name}${u.student_no ? ` #${u.student_no}` : ''} — ${u.section_name || ''}`]), { placeholder: t('common.choose') });
    const rel = select([['father', t('rel.father')], ['mother', t('rel.mother')], ['guardian', t('rel.guardian')]], { value: 'guardian' });
    formModal({
      title: t('links.create'),
      body: [field(t('links.parent'), p, { required: true }), field(t('links.student'), s, { required: true }), field(t('users.relation'), rel), alertBox('info', t('links.create_hint'))],
      onSubmit: async () => {
        if (!p.value || !s.value) throw { code: 'required_fields' };
        await api('/parent-links', { method: 'POST', body: { parent_user_id: p.value, student_user_id: s.value, relation: rel.value } });
        toast(t('common.saved'), 'success');
        reload();
      },
    });
  };
  mount(el,
    pageHead(t('nav.parent_links'), { sub: t('links.sub'), actions: h('button.btn.btn-primary', { type: 'button', onclick: () => create().catch(toastError) }, icon('plus'), t('links.create')) }),
    card(tabBox, box));
  await reload();
}
