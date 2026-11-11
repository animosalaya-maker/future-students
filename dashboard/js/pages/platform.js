// Super admin: platform stats, institutions, plans, subscriptions & payments, usage, languages, errors, audit.
import { enterInstitution } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateTime, fmtNum, fmtRelative, t, tv } from '../i18n.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load,
  modal, pageHead, searchInput, secretBox, select, statCard, statusBadge, table, textarea, toast, toastError, today,
} from '../ui.js';
import { auditTable } from './audit.js';
import { approvalBadge, approveInstitutionDialog, rejectInstitutionDialog } from './signups.js';

const SUB_STATUSES = ['trial', 'active', 'past_due', 'suspended', 'expired'];

export async function stats(el) {
  document.title = `${t('nav.platform_stats')} · ${t('app.name')}`;
  mount(el, pageHead(t('nav.platform_stats'), { sub: t('plat.stats_sub') }));
  const body = h('div.stack');
  el.append(body);
  await load(body, async () => {
    const [s, usage] = await Promise.all([api('/platform/stats'), api('/platform/usage')]);
    return [
      h('div.cards',
        statCard({ label: t('plat.schools'), value: s.schools, iconName: 'school', href: '#/platform/institutions' }),
        statCard({ label: t('plat.universities'), value: s.universities, iconName: 'building', tone: 'info', href: '#/platform/institutions' }),
        statCard({ label: t('plat.active_institutions'), value: s.active_institutions, iconName: 'check', tone: 'success' }),
        statCard({ label: t('overview.teachers'), value: s.teachers, iconName: 'user', tone: 'violet' }),
        statCard({ label: t('overview.students'), value: s.students, iconName: 'users' }),
        statCard({ label: t('overview.parents'), value: s.parents, iconName: 'users', tone: 'info' }),
        statCard({ label: t('plat.active_7d'), value: s.active_users_7d, iconName: 'activity', tone: 'success' }),
        statCard({ label: t('plat.open_errors'), value: s.open_errors, iconName: 'bug', tone: s.open_errors ? 'danger' : '', href: '#/platform/errors' })),
      card(cardHead(t('nav.usage'), h('a.btn.btn-sm', { href: '#/platform/usage' }, t('common.view_all'))), usageTable(usage.slice(0, 8))),
    ];
  });
}

function usageTable(rows) {
  return table([
    { label: t('plat.institution'), render: (i) => cellTitle(i.name, `${i.code} · ${tv('inst_type', i.type)}`) },
    { label: t('plat.subscription'), render: (i) => h('div.chips', statusBadge(i.subscription_status), i.is_active ? null : badge(t('plat.suspended'), 'danger')) },
    { label: t('overview.students'), num: true, render: (i) => fmtNum(i.students) },
    { label: t('overview.teachers'), num: true, render: (i) => fmtNum(i.teachers) },
    { label: t('plat.assignments_30d'), num: true, render: (i) => fmtNum(i.assignments_30d) },
    { label: t('plat.active_7d'), num: true, render: (i) => fmtNum(i.active_users_7d) },
  ], rows, { empty: emptyState(t('plat.no_institutions'), { iconName: 'building' }) });
}

export async function usage(el) {
  document.title = `${t('nav.usage')} · ${t('app.name')}`;
  const box = card();
  mount(el, pageHead(t('nav.usage'), { sub: t('plat.usage_sub') }), box);
  await load(box, async () => usageTable(await api('/platform/usage')));
}

// ------------------------------------------------------------------ institutions
function institutionDialog(inst, after) {
  const name = input({ value: inst?.name || '' });
  const code = input({ value: inst?.code || '', dir: 'ltr', pattern: '[a-z0-9-]{2,40}', disabled: Boolean(inst), placeholder: 'al-noor-school' });
  const type = select([['school', tv('inst_type', 'school')], ['university', tv('inst_type', 'university')]], { value: inst?.type || 'school', disabled: Boolean(inst) });
  const country = input({ value: inst?.country || '' }); const city = input({ value: inst?.city || '' });
  const address = input({ value: inst?.address || '' });
  const phone = input({ value: inst?.phone || '', dir: 'ltr' }); const email = input({ type: 'email', value: inst?.email || '', dir: 'ltr' });
  const sub = select(SUB_STATUSES.map((s) => [s, tv('status', s)]), { value: inst?.subscription_status || 'trial' });
  const tz = input({ value: 'Asia/Damascus', dir: 'ltr' });
  const locale = select([['ar', 'العربية'], ['en', 'English'], ['tr', 'Türkçe']], { value: 'ar' });
  formModal({
    title: inst ? t('plat.edit_institution') : t('plat.create_institution'), size: 'lg',
    body: h('div.form-grid',
      field(t('set.name'), name, { required: true, full: true }),
      field(t('plat.code'), code, { required: true, hint: t('plat.code_hint') }), field(t('plat.type'), type, { required: true }),
      field(t('set.country'), country), field(t('set.city'), city), field(t('set.address'), address, { full: true }),
      field(t('set.phone'), phone), field(t('set.email'), email),
      field(t('plat.subscription'), sub),
      inst ? null : [field(t('set.timezone'), tz), field(t('set.default_locale'), locale)]),
    onSubmit: async () => {
      const val = (x) => x.value.trim() || undefined;
      const body = { name: name.value.trim(), country: val(country), city: val(city), address: val(address), phone: val(phone), email: val(email), subscription_status: sub.value };
      if (inst) await api(`/platform/institutions/${inst.id}`, { method: 'PATCH', body });
      else await api('/platform/institutions', { method: 'POST', body: { ...body, code: code.value.trim(), type: type.value, timezone: val(tz), default_locale: locale.value } });
      toast(t('common.saved'), 'success');
      after();
    },
  });
}

function principalDialog(inst, after) {
  const name = input(); const email = input({ type: 'email', dir: 'ltr' }); const phone = input({ type: 'tel', dir: 'ltr', placeholder: '+963…' });
  formModal({
    title: t('plat.create_principal', { role: inst.type === 'university' ? tv('role', 'university_president') : tv('role', 'school_principal') }),
    body: [h('div.quote', inst.name), field(t('users.full_name'), name, { required: true }), field(t('users.email'), email), field(t('users.phone'), phone), h('div.small.muted', t('users.email_or_phone'))],
    onSubmit: async () => {
      const r = await api(`/platform/institutions/${inst.id}/principal`, { method: 'POST', body: { full_name: name.value.trim(), email: email.value.trim() || undefined, phone: phone.value.trim() || undefined } });
      modal({ title: t('users.created_title'), body: [alertBox('success', t('users.created_text', { name: r.user.full_name })), h('strong', t('users.temp_password')), secretBox(r.temporary_password), h('div.small.muted', t('users.temp_password_hint'))] });
      after();
    },
  });
}

export async function institutions(el) {
  document.title = `${t('nav.institutions')} · ${t('app.name')}`;
  let q = '';
  const box = h('div');
  const reload = () => load(box, async () => {
    const rows = await api('/platform/institutions', { query: { q } });
    const pending = rows.filter((i) => i.approval_status === 'pending').length;
    return [pending ? h('div.card-body', alertBox('warning', t('plat.pending_banner', { n: fmtNum(pending) }), ' ', h('a', { href: '#/platform/applications' }, t('plat.review_applications')))) : null, table([
      { label: t('plat.institution'), render: (i) => cellTitle(i.name, h('span.code', i.code)) },
      { label: t('plat.type'), render: (i) => badge(tv('inst_type', i.type), i.type === 'university' ? 'violet plain' : 'info plain') },
      { label: t('plat.location'), render: (i) => [i.city, i.country].filter(Boolean).join('، ') || '—' },
      { label: t('plat.principal'), render: (i) => i.principal_name || h('button.btn.btn-sm', { type: 'button', onclick: () => principalDialog(i, reload) }, icon('plus'), t('plat.add_principal')) },
      { label: t('plat.subscription'), render: (i) => statusBadge(i.subscription_status) },
      { label: t('users.status'), render: (i) => approvalBadge(i) },
      { label: t('users.created_at'), render: (i) => fmtDate(i.created_at) },
      {
        label: '', class: 'actions', render: (i) => (i.approval_status === 'pending' ? h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          h('button.btn.btn-sm.btn-success', { type: 'button', onclick: () => approveInstitutionDialog(i, reload) }, icon('check'), t('plat.approve')),
          h('button.btn.btn-sm.btn-danger', { type: 'button', onclick: () => rejectInstitutionDialog(i, reload) }, icon('x'), t('plat.reject')),
          h('button.btn.btn-sm', { type: 'button', title: t('common.edit'), onclick: () => institutionDialog(i, reload) }, icon('edit'))) : h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          i.approval_status === 'rejected' ? null : h('button.btn.btn-sm.btn-primary', { type: 'button', title: t('plat.enter_hint'), onclick: () => enterInstitution(i) }, icon('enter', 'flip-rtl'), t('plat.enter')),
          h('button.btn.btn-sm', { type: 'button', title: t('common.edit'), onclick: () => institutionDialog(i, reload) }, icon('edit')),
          i.principal_name ? h('button.btn.btn-sm', { type: 'button', title: t('plat.add_principal'), onclick: () => principalDialog(i, reload) }, icon('user')) : null,
          i.approval_status === 'rejected' ? null : h('button.btn.btn-sm', {
            type: 'button', class: i.is_active ? null : 'btn-success', title: i.is_active ? t('plat.suspend') : t('plat.activate'),
            onclick: async () => {
              if (!(await confirmDialog(i.is_active ? t('plat.suspend_confirm', { name: i.name }) : t('plat.activate_confirm', { name: i.name }), { danger: i.is_active }))) return;
              try { await api(`/platform/institutions/${i.id}`, { method: 'PATCH', body: { is_active: !i.is_active } }); reload(); } catch (e) { toastError(e); }
            },
          }, icon(i.is_active ? 'ban' : 'check')))),
      },
    ], rows, { empty: emptyState(t('plat.no_institutions'), { iconName: 'building' }) })];
  });
  mount(el,
    pageHead(t('nav.institutions'), { sub: t('plat.institutions_sub'), actions: h('button.btn.btn-primary', { type: 'button', onclick: () => institutionDialog(null, reload) }, icon('plus'), t('plat.create_institution')) }),
    card(h('div.filters', h('div.field.wide', h('label', t('common.search')), searchInput({ placeholder: t('plat.search'), onInput: (v) => { q = v; reload(); } }))), box));
  await reload();
}

// ------------------------------------------------------------------ plans
export async function plans(el) {
  document.title = `${t('nav.plans')} · ${t('app.name')}`;
  const box = card();
  const reload = () => load(box, async () => table([
    { label: t('plat.plan'), render: (p) => h('strong', p.name) },
    { label: t('plat.price'), num: true, render: (p) => `${fmtNum(p.price_monthly)} ${p.currency}` },
    { label: t('plat.max_students'), num: true, render: (p) => (p.max_students ? fmtNum(p.max_students) : t('plat.unlimited')) },
    { label: t('plat.features'), render: (p) => (p.features && Object.keys(p.features).length ? h('div.chips', Object.entries(p.features).map(([k, v]) => badge(`${k}${v === true ? '' : `: ${v}`}`, 'outline plain'))) : '—') },
    { label: t('users.created_at'), render: (p) => fmtDate(p.created_at) },
  ], await api('/platform/plans'), { empty: emptyState(t('plat.no_plans'), { iconName: 'package' }) }));
  const create = () => {
    const name = input(); const price = input({ type: 'number', min: 0, step: '0.01', value: 0 }); const cur = input({ value: 'USD', maxlength: 3, dir: 'ltr' });
    const max = input({ type: 'number', min: 1 }); const features = textarea({ rows: 3, dir: 'ltr', placeholder: '{"exams": true, "storage_gb": 10}' });
    formModal({
      title: t('plat.create_plan'),
      body: h('div.form-grid', field(t('plat.plan'), name, { required: true, full: true }), field(t('plat.price_monthly'), price, { required: true }), field(t('plat.currency'), cur),
        field(t('plat.max_students'), max, { hint: t('plat.max_students_hint') }), field(t('plat.features_json'), features, { full: true })),
      onSubmit: async () => {
        let f = {};
        if (features.value.trim()) { try { f = JSON.parse(features.value); } catch { throw { code: 'invalid_json' }; } }
        await api('/platform/plans', { method: 'POST', body: { name: name.value.trim(), price_monthly: Number(price.value), currency: cur.value.trim().toUpperCase(), max_students: max.value ? Number(max.value) : null, features: f } });
        toast(t('common.saved'), 'success'); reload();
      },
    });
  };
  mount(el, pageHead(t('nav.plans'), { sub: t('plat.plans_sub'), actions: h('button.btn.btn-primary', { type: 'button', onclick: create }, icon('plus'), t('plat.create_plan')) }), box);
  await reload();
}

// ------------------------------------------------------------------ subscriptions & payments
export async function subscriptions(el) {
  document.title = `${t('nav.subscriptions')} · ${t('app.name')}`;
  const subsBox = card();
  const payBox = card();
  let insts = []; let planRows = []; let subs = [];
  const reload = async () => {
    await load(subsBox, async () => {
      [subs, insts, planRows] = await Promise.all([api('/platform/subscriptions'), api('/platform/institutions'), api('/platform/plans')]);
      return [cardHead(t('nav.subscriptions'), h('button.btn.btn-primary.btn-sm', { type: 'button', onclick: createSub }, icon('plus'), t('plat.create_subscription'))), table([
        { label: t('plat.institution'), render: (s) => s.institution_name },
        { label: t('plat.plan'), render: (s) => s.plan_name },
        { label: t('users.status'), render: (s) => statusBadge(s.status) },
        { label: t('plat.starts'), render: (s) => fmtDate(s.starts_on) },
        { label: t('plat.ends'), render: (s) => fmtDate(s.ends_on) },
        { label: '', class: 'actions', render: (s) => h('button.btn.btn-sm', { type: 'button', onclick: () => createPayment(s) }, icon('creditCard'), t('plat.record_payment')) },
      ], subs, { empty: emptyState(t('plat.no_subscriptions'), { iconName: 'creditCard' }) })];
    });
    // there is no list endpoint for payments: show them from the platform audit log (payment.recorded)
    await load(payBox, async () => {
      const rows = await api('/platform/audit', { query: { action: 'payment.recorded' } });
      return [cardHead(t('plat.payments'), h('button.btn.btn-sm', { type: 'button', onclick: () => createPayment(null) }, icon('plus'), t('plat.record_payment'))),
        h('div.card-body.small.muted', icon('info'), ' ', t('plat.payments_hint')),
        table([
          { label: t('common.when'), render: (r) => fmtDateTime(r.created_at) },
          { label: t('plat.institution'), render: (r) => r.institution_name || '—' },
          { label: t('plat.amount'), num: true, render: (r) => h('strong', `${fmtNum(r.details?.amount)} ${r.details?.currency || ''}`) },
          { label: t('plat.method'), render: (r) => r.details?.method || '—' },
          { label: t('plat.reference'), render: (r) => h('span.code', r.details?.reference || '—') },
          { label: t('audit.actor'), render: (r) => r.actor_name || '—' },
        ], rows, { empty: emptyState(t('plat.no_payments'), { iconName: 'creditCard' }) })];
    });
  };
  const createSub = () => {
    const inst = select(insts.map((i) => [i.id, i.name]), { placeholder: t('common.choose') });
    const plan = select(planRows.map((p) => [p.id, `${p.name} (${p.price_monthly} ${p.currency})`]), { placeholder: t('common.choose') });
    const status = select(['trial', 'active', 'past_due', 'cancelled', 'expired'].map((s) => [s, tv('status', s)]), { value: 'active' });
    const starts = input({ type: 'date', value: today() }); const ends = input({ type: 'date' });
    formModal({
      title: t('plat.create_subscription'),
      body: [h('div.form-grid', field(t('plat.institution'), inst, { required: true, full: true }), field(t('plat.plan'), plan, { required: true, full: true }), field(t('users.status'), status), h('div'), field(t('plat.starts'), starts, { required: true }), field(t('plat.ends'), ends)), alertBox('info', t('plat.subscription_hint'))],
      onSubmit: async () => {
        if (!inst.value || !plan.value) throw { code: 'required_fields' };
        await api('/platform/subscriptions', { method: 'POST', body: { institution_id: inst.value, plan_id: plan.value, status: status.value, starts_on: starts.value, ends_on: ends.value || undefined } });
        toast(t('common.saved'), 'success'); reload();
      },
    });
  };
  const createPayment = (sub) => {
    const inst = select(insts.map((i) => [i.id, i.name]), { value: sub?.institution_id || '', placeholder: t('common.choose') });
    const subSel = select([]);
    const fillSubs = () => mount(subSel, h('option', { value: '' }, t('common.none')), subs.filter((s) => s.institution_id === inst.value).map((s) => h('option', { value: s.id, selected: s.id === sub?.id }, `${s.plan_name} · ${fmtDate(s.starts_on)}`)));
    inst.onchange = fillSubs; fillSubs();
    const amount = input({ type: 'number', min: 0.01, step: '0.01' }); const cur = input({ value: 'USD', maxlength: 3, dir: 'ltr' });
    const method = select([['bank_transfer', t('plat.m_bank')], ['cash', t('plat.m_cash')], ['card', t('plat.m_card')], ['other', t('plat.m_other')]]);
    const ref = input({ dir: 'ltr' });
    formModal({
      title: t('plat.record_payment'),
      body: h('div.form-grid', field(t('plat.institution'), inst, { required: true, full: true }), field(t('nav.subscriptions'), subSel, { full: true }),
        field(t('plat.amount'), amount, { required: true }), field(t('plat.currency'), cur), field(t('plat.method'), method), field(t('plat.reference'), ref)),
      onSubmit: async () => {
        if (!inst.value || !amount.value) throw { code: 'required_fields' };
        await api('/platform/payments', { method: 'POST', body: { institution_id: inst.value, subscription_id: subSel.value || undefined, amount: Number(amount.value), currency: cur.value.trim().toUpperCase(), method: method.value, reference: ref.value.trim() || undefined } });
        toast(t('plat.payment_recorded'), 'success'); reload();
      },
    });
  };
  mount(el, pageHead(t('nav.subscriptions'), { sub: t('plat.subscriptions_sub') }), subsBox, payBox);
  payBox.classList.add('mt');
  await reload();
}

// ------------------------------------------------------------------ languages & platform settings
export async function languages(el) {
  document.title = `${t('nav.languages')} · ${t('app.name')}`;
  const langBox = card(); const setBox = card();
  const editLang = (l, after) => {
    const code = input({ value: l?.code || '', dir: 'ltr', disabled: Boolean(l), placeholder: 'fr' });
    const name = input({ value: l?.name || '' });
    const dir = select([['rtl', 'RTL'], ['ltr', 'LTR']], { value: l?.direction || 'ltr' });
    const active = checkbox(t('plat.lang_active'), { checked: l ? l.is_active : true });
    formModal({
      title: l ? t('plat.edit_language') : t('plat.add_language'),
      body: [h('div.form-grid', field(t('plat.lang_code'), code, { required: true }), field(t('plat.lang_name'), name, { required: true }), field(t('plat.direction'), dir), h('div', active)), alertBox('info', t('plat.lang_hint'))],
      onSubmit: async () => {
        await api(`/platform/languages/${encodeURIComponent(code.value.trim())}`, { method: 'PUT', body: { name: name.value.trim(), direction: dir.value, is_active: active.querySelector('input').checked } });
        toast(t('common.saved'), 'success'); after();
      },
    });
  };
  const reloadLangs = () => load(langBox, async () => [
    cardHead(t('nav.languages'), h('button.btn.btn-primary.btn-sm', { type: 'button', onclick: () => editLang(null, reloadLangs) }, icon('plus'), t('plat.add_language'))),
    table([
      { label: t('plat.lang_code'), render: (l) => h('span.code', l.code) },
      { label: t('plat.lang_name'), render: (l) => l.name },
      { label: t('plat.direction'), render: (l) => badge(l.direction.toUpperCase(), 'outline plain') },
      { label: t('users.status'), render: (l) => (l.is_active ? badge(tv('status', 'active'), 'success') : badge(tv('status', 'inactive'), '')) },
      { label: '', class: 'actions', render: (l) => h('button.btn.btn-sm', { type: 'button', onclick: () => editLang(l, reloadLangs) }, icon('edit')) },
    ], await api('/platform/languages')),
  ]);
  const editSetting = (s, after) => {
    const key = input({ value: s?.key || '', dir: 'ltr', disabled: Boolean(s), placeholder: 'support.email' });
    const value = textarea({ rows: 4, dir: 'ltr', value: s ? JSON.stringify(s.value, null, 2) : '' });
    formModal({
      title: s ? t('plat.edit_setting') : t('plat.add_setting'),
      body: [field(t('plat.setting_key'), key, { required: true }), field(t('plat.setting_value'), value, { hint: t('plat.setting_value_hint') })],
      onSubmit: async () => {
        let v;
        try { v = JSON.parse(value.value); } catch { v = value.value; }
        await api(`/platform/settings/${encodeURIComponent(key.value.trim())}`, { method: 'PUT', body: { value: v } });
        toast(t('common.saved'), 'success'); after();
      },
    });
  };
  const reloadSettings = () => load(setBox, async () => [
    cardHead(t('plat.platform_settings'), h('button.btn.btn-sm', { type: 'button', onclick: () => editSetting(null, reloadSettings) }, icon('plus'), t('plat.add_setting'))),
    table([
      { label: t('plat.setting_key'), render: (s) => h('span.code', s.key) },
      { label: t('plat.setting_value'), render: (s) => h('span.code', JSON.stringify(s.value).slice(0, 120)) },
      { label: '', class: 'actions', render: (s) => h('button.btn.btn-sm', { type: 'button', onclick: () => editSetting(s, reloadSettings) }, icon('edit')) },
    ], await api('/platform/settings'), { empty: emptyState(t('common.empty'), { iconName: 'settings' }) }),
  ]);
  mount(el, pageHead(t('nav.languages'), { sub: t('plat.languages_sub') }), langBox, setBox);
  setBox.classList.add('mt');
  await Promise.all([reloadLangs(), reloadSettings()]);
}

// ------------------------------------------------------------------ error reports
export async function errors(el) {
  document.title = `${t('nav.errors')} · ${t('app.name')}`;
  let showResolved = false;
  const box = card();
  const reload = () => load(box, async () => {
    const rows = (await api('/platform/errors')).filter((r) => showResolved || !r.resolved_at);
    return table([
      { label: t('common.when'), render: (r) => h('span.nowrap.small', { title: fmtDateTime(r.created_at) }, fmtRelative(r.created_at)) },
      { label: t('plat.source'), render: (r) => badge(r.source, r.source === 'api' ? 'danger plain' : 'info plain') },
      { label: t('plat.error_message'), render: (r) => h('div', { style: { maxWidth: '520px' } }, h('div.cell-title', r.message), r.details ? h('details', h('summary.small', t('audit.show')), h('pre.json', JSON.stringify(r.details, null, 2))) : null) },
      { label: t('users.status'), render: (r) => (r.resolved_at ? badge(t('plat.resolved'), 'success') : badge(t('plat.open'), 'warning')) },
      { label: '', class: 'actions', render: (r) => (r.resolved_at ? null : h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api(`/platform/errors/${r.id}/resolve`, { method: 'POST' }); reload(); } catch (er) { toastError(er); } }) }, icon('check'), t('plat.resolve'))) },
    ], rows, { empty: emptyState(t('plat.no_errors'), { iconName: 'check' }) });
  });
  mount(el, pageHead(t('nav.errors'), { sub: t('plat.errors_sub'), actions: checkbox(t('plat.show_resolved'), { onchange: (e) => { showResolved = e.target.checked; reload(); } }) }), box);
  await reload();
}

// ------------------------------------------------------------------ platform audit
export async function audit(el) {
  document.title = `${t('nav.platform_audit')} · ${t('app.name')}`;
  const insts = await api('/platform/institutions').catch(() => []);
  const f = { institution_id: '', action: '' };
  const box = h('div');
  const reload = () => load(box, async () => auditTable(await api('/platform/audit', { query: f }), { showInstitution: true }));
  const instSel = select(insts.map((i) => [i.id, i.name]), { placeholder: t('plat.all_institutions') });
  instSel.onchange = () => { f.institution_id = instSel.value; reload(); };
  const action = input({ dir: 'ltr', placeholder: 'institution.' });
  action.addEventListener('keydown', (e) => { if (e.key === 'Enter') { f.action = action.value.trim(); reload(); } });
  mount(el,
    pageHead(t('nav.platform_audit'), { sub: t('plat.audit_sub') }),
    card(h('div.filters', field(t('plat.institution'), instSel), field(t('audit.action_prefix'), action), h('button.btn', { type: 'button', onclick: () => { f.action = action.value.trim(); reload(); } }, icon('search'), t('common.apply'))), box));
  await reload();
}
