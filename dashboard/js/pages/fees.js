// Fees & invoices: fee types, fee plans (installments), assigning plans, invoices, payments with receipts,
// refunds, student accounts, reports and debtors.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateTime, fmtNum, getLang, t, tv } from '../i18n.js';
import { can, lookups } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load,
  modal, pageHead, progress, searchInput, select, statCard, table, tabs, textarea, toast, toastError, today,
} from '../ui.js';

const CATEGORIES = ['tuition', 'transport', 'books', 'uniform', 'exam', 'other'];
const METHODS = ['cash', 'bank', 'card', 'online'];
const STATUSES = ['unpaid', 'partially_paid', 'overdue', 'paid', 'cancelled'];
const DISCOUNT_CATS = ['scholarship', 'sibling', 'staff_child', 'merit', 'other'];
const TONE = { unpaid: 'warning', partially_paid: 'info', overdue: 'danger', paid: 'success', cancelled: '' };

let currency = 'USD';
const locale = () => ({ ar: 'ar-SY', en: 'en-GB', tr: 'tr-TR' }[getLang()] || 'en-GB');
/** Money in the institution's currency (Latin digits, like the rest of the dashboard). */
export function money(v, cur = currency) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  const n = new Intl.NumberFormat(`${locale()}-u-nu-latn`, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));
  // isolated left-to-right so "288.00 USD" keeps its order inside Arabic text
  return `\u2066${`${n} ${cur || ''}`.trim()}\u2069`;
}
const moneyCell = (v, cls) => h(`span.money${cls ? `.${cls}` : ''}`, money(v));
export const invBadge = (s) => badge(tv('fee.status', s), TONE[s] ?? '');
async function loadCurrency() { try { currency = (await api('/fees/settings')).currency || currency; } catch { /* keep */ } }

// ------------------------------------------------------------------ page
export async function render(el, ctx) {
  document.title = `${t('nav.fees')} · ${t('app.name')}`;
  await loadCurrency();
  const TABS = [
    { id: 'invoices', label: t('fee.tab_invoices'), icon: 'file' },
    { id: 'plans', label: t('fee.tab_plans'), icon: 'layers' },
    { id: 'types', label: t('fee.tab_types'), icon: 'list' },
    { id: 'reports', label: t('fee.tab_reports'), icon: 'chart' },
    can('institution.settings') ? { id: 'settings', label: t('nav.settings'), icon: 'settings' } : null,
  ].filter(Boolean);
  let tab = TABS.some((x) => x.id === ctx.query.tab) ? ctx.query.tab : 'invoices';
  const tabsBox = h('div'); const body = h('div');
  const draw = () => {
    mount(tabsBox, tabs(TABS, tab, (id) => { tab = id; history.replaceState(null, '', `#/fees?tab=${id}`); draw(); }));
    if (tab === 'invoices') invoicesTab(body, ctx.query);
    else if (tab === 'plans') plansTab(body);
    else if (tab === 'types') typesTab(body);
    else if (tab === 'reports') reportsTab(body);
    else settingsTab(body);
  };
  mount(el,
    pageHead(t('nav.fees'), {
      sub: t('fee.sub'),
      actions: can('fees.manage') ? [h('button.btn.btn-primary', { type: 'button', onclick: () => invoiceDialog({}, draw) }, icon('plus'), t('fee.new_invoice'))] : null,
    }),
    card(tabsBox, body));
  draw();
}

// ------------------------------------------------------------------ invoices
async function invoicesTab(el, query = {}) {
  const sections = await lookups.sections().catch(() => []);
  const f = { q: '', section_id: query.section_id || '', status: query.status || '', from: '', to: '' };
  const listBox = h('div');
  const sec = select(sections.map((s) => [s.id, s.display_name]), { value: f.section_id, placeholder: t('common.all_sections') });
  sec.onchange = () => { f.section_id = sec.value; reload(); };
  const st = select(STATUSES.map((s) => [s, tv('fee.status', s)]), { value: f.status, placeholder: t('common.all') });
  st.onchange = () => { f.status = st.value; reload(); };
  const from = input({ type: 'date' }); from.onchange = () => { f.from = from.value; reload(); };
  const to = input({ type: 'date' }); to.onchange = () => { f.to = to.value; reload(); };
  const reload = () => load(listBox, async () => {
    const rows = await api('/fees/invoices', { query: f });
    const sum = (k) => rows.filter((r) => r.status !== 'cancelled').reduce((a, r) => a + Number(r[k] || 0), 0);
    return [
      h('div.card-body', h('div.cards',
        statCard({ label: t('fee.invoices_n'), value: rows.length, iconName: 'file' }),
        h('div.card.stat', h('div.stat-icon', icon('creditCard')), h('div', h('div.stat-value.money', money(sum('total'))), h('div.stat-label', t('fee.billed')))),
        h('div.card.stat.tone-success', h('div.stat-icon', icon('check')), h('div', h('div.stat-value.money', money(sum('paid_amount'))), h('div.stat-label', t('fee.collected')))),
        h('div.card.stat.tone-danger', h('div.stat-icon', icon('alert')), h('div', h('div.stat-value.money', money(sum('balance'))), h('div.stat-label', t('fee.outstanding')))))),
      invoiceTable(rows, reload),
    ];
  });
  mount(el,
    h('div.filters',
      h('div.field.wide', h('label', t('common.search')), searchInput({ placeholder: t('fee.search_ph'), onInput: (v) => { f.q = v; reload(); } })),
      field(t('common.section'), sec), field(t('abs.status'), st), field(t('common.from'), from), field(t('common.to'), to)),
    listBox);
  await reload();
}

function invoiceTable(rows, after, { showStudent = true } = {}) {
  const manage = can('fees.manage');
  return table([
    { label: t('fee.number'), render: (r) => h('span.code', r.number) },
    showStudent ? { label: t('abs.student'), render: (r) => cellTitle(h('a', { href: `#/fees/student/${r.student_user_id}` }, r.student_name), r.section_name) } : null,
    { label: t('fee.description'), render: (r) => r.description },
    { label: t('fee.due_on'), render: (r) => fmtDate(r.due_on) },
    { label: t('fee.total'), num: true, render: (r) => moneyCell(r.total) },
    { label: t('fee.paid'), num: true, render: (r) => moneyCell(r.paid_amount) },
    { label: t('fee.balance'), num: true, render: (r) => (Number(r.balance) > 0 && r.status !== 'cancelled' ? h('strong.money', money(r.balance)) : moneyCell(0, 'muted')) },
    { label: t('abs.status'), render: (r) => invBadge(r.status) },
    {
      label: '', class: 'actions', render: (r) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
        manage && Number(r.balance) > 0 && r.status !== 'cancelled' ? h('button.btn.btn-sm.btn-success', { type: 'button', onclick: () => payDialog(r, after) }, icon('creditCard'), t('fee.pay')) : null,
        h('button.btn.btn-sm', { type: 'button', onclick: () => invoiceDetail(r.id, after) }, icon('eye'))),
    },
  ].filter(Boolean), rows, { empty: emptyState(t('fee.no_invoices'), { iconName: 'file' }), rowClass: (r) => (r.status === 'overdue' ? 'row-warn' : '') });
}

async function invoiceDetail(id, after) {
  const inv = await api(`/fees/invoices/${id}`).catch((e) => { toastError(e); return null; });
  if (!inv) return;
  const manage = can('fees.manage');
  const m = modal({
    title: `${t('fee.invoice')} ${inv.number}`, size: 'lg',
    body: [
      h('div.row', invBadge(inv.status), h('span.spacer'), h('a', { href: `#/fees/student/${inv.student_user_id}`, onclick: () => m.close() }, inv.student_name)),
      h('dl.dl',
        h('dt', t('fee.description')), h('dd', inv.description),
        h('dt', t('fee.due_on')), h('dd', fmtDate(inv.due_on)),
        h('dt', t('fee.amount')), h('dd', money(inv.amount)),
        h('dt', t('fee.discount')), h('dd', money(inv.discount)),
        h('dt', t('fee.total')), h('dd', h('strong', money(inv.total))),
        h('dt', t('fee.paid')), h('dd', money(inv.paid_amount)),
        h('dt', t('fee.balance')), h('dd', h('strong', money(inv.balance))),
        inv.cancel_reason ? [h('dt', t('fee.cancel_reason')), h('dd', inv.cancel_reason)] : null),
      h('div.section-title', t('fee.payments')),
      paymentsTable(inv.payments || [], () => { m.close(); after?.(); }),
    ],
    actions: (close) => [
      manage && inv.status !== 'cancelled' && Number(inv.paid_amount) === 0 ? h('button.btn.btn-danger', { type: 'button', onclick: () => { close(); cancelInvoice(inv, after); } }, icon('x'), t('fee.cancel_invoice')) : null,
      h('span.spacer'),
      h('button.btn', { type: 'button', onclick: close }, t('common.close')),
      manage && Number(inv.balance) > 0 && inv.status !== 'cancelled' ? h('button.btn.btn-success', { type: 'button', onclick: () => { close(); payDialog(inv, after); } }, icon('creditCard'), t('fee.pay')) : null,
    ],
  });
}

function paymentsTable(rows, after) {
  const manage = can('fees.manage');
  return table([
    { label: t('fee.receipt_no'), render: (p) => h('span.code', p.receipt_no) },
    { label: t('fee.date'), render: (p) => fmtDateTime(p.paid_at) },
    { label: t('fee.kind'), render: (p) => (p.kind === 'refund' ? badge(t('fee.refund'), 'danger') : badge(t('fee.payment'), 'success')) },
    { label: t('fee.method'), render: (p) => cellTitle(tv('fee.method', p.method), p.reference) },
    p0(rows) ? { label: t('fee.invoice'), render: (p) => cellTitle(p.invoice_number, p.invoice_description) } : null,
    { label: t('fee.amount'), num: true, render: (p) => h('strong.money', { class: p.kind === 'refund' ? 'text-danger' : null }, `${p.kind === 'refund' ? '−' : ''}${money(p.amount, p.currency || currency)}`) },
    {
      label: '', class: 'actions', render: (p) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
        h('button.btn.btn-sm', { type: 'button', onclick: () => showReceipt(p.id) }, icon('file'), t('fee.receipt')),
        manage && p.kind === 'payment' ? h('button.btn.btn-sm', { type: 'button', onclick: () => refundDialog(p, after) }, icon('refresh'), t('fee.refund')) : null),
    },
  ].filter(Boolean), rows, { empty: emptyState(t('fee.no_payments'), { iconName: 'creditCard' }) });
}
const p0 = (rows) => rows.some((p) => p.invoice_number);

function payDialog(inv, after) {
  const amount = input({ type: 'number', min: 0.01, step: '0.01', value: Number(inv.balance), required: true, autofocus: true, dir: 'ltr' });
  const method = select(METHODS.map((m) => [m, tv('fee.method', m)]), { value: 'cash' });
  const ref = input({ placeholder: t('fee.reference_ph'), dir: 'auto' });
  const notes = textarea({ rows: 2 });
  formModal({
    title: `${t('fee.record_payment')} · ${inv.number}`, submitLabel: t('fee.record_payment'), submitClass: 'btn-success',
    body: [
      h('div.pay-summary', h('div', h('div.small.muted', inv.student_name), h('strong', inv.description)), h('div.grow'), h('div', h('div.small.muted', t('fee.balance')), h('strong.money.big', money(inv.balance)))),
      h('div.form-grid', field(t('fee.amount'), amount, { required: true, hint: t('fee.partial_hint') }), field(t('fee.method'), method), field(t('fee.reference'), ref, { full: true }), field(t('fee.notes'), notes, { full: true })),
    ],
    onSubmit: async () => {
      const r = await api(`/fees/invoices/${inv.id}/payments`, { method: 'POST', body: { amount: Number(amount.value), method: method.value, reference: ref.value.trim() || undefined, notes: notes.value.trim() || undefined } });
      toast(t('fee.paid_ok', { receipt: r.payment.receipt_no }), 'success');
      after?.();
      showReceipt(r.payment.id);
    },
  });
}

function refundDialog(p, after) {
  const amount = input({ type: 'number', min: 0.01, step: '0.01', value: Number(p.amount), required: true, dir: 'ltr' });
  const reason = input({ required: true, placeholder: t('fee.refund_reason_ph') });
  const method = select(METHODS.map((m) => [m, tv('fee.method', m)]), { value: p.method || 'cash' });
  formModal({
    title: `${t('fee.refund')} · ${p.receipt_no}`, submitLabel: t('fee.refund'), submitClass: 'btn-danger',
    body: [alertBox('warning', t('fee.refund_hint')), h('div.form-grid', field(t('fee.amount'), amount, { required: true }), field(t('fee.method'), method), field(t('fee.reason'), reason, { required: true, full: true }))],
    onSubmit: async () => {
      if (reason.value.trim().length < 2) throw { code: 'required_fields' };
      const r = await api(`/fees/payments/${p.id}/refund`, { method: 'POST', body: { amount: Number(amount.value), reason: reason.value.trim(), method: method.value } });
      toast(t('fee.refunded'), 'success');
      after?.();
      if (r?.refund?.id || r?.payment?.id || r?.id) showReceipt(r.refund?.id || r.payment?.id || r.id);
    },
  });
}

async function cancelInvoice(inv, after) {
  const reason = input({ required: true });
  formModal({
    title: `${t('fee.cancel_invoice')} · ${inv.number}`, submitLabel: t('fee.cancel_invoice'), submitClass: 'btn-danger', size: 'sm',
    body: [field(t('fee.reason'), reason, { required: true })],
    onSubmit: async () => {
      if (reason.value.trim().length < 2) throw { code: 'required_fields' };
      await api(`/fees/invoices/${inv.id}/cancel`, { method: 'POST', body: { reason: reason.value.trim() } });
      toast(t('fee.cancelled'), 'success');
      after?.();
    },
  });
}

/** Printable receipt (payment or refund). */
export async function showReceipt(paymentId) {
  const p = await api(`/fees/payments/${paymentId}`).catch((e) => { toastError(e); return null; });
  if (!p) return;
  const refund = p.kind === 'refund';
  const rc = h('div.receipt',
    h('div.receipt-head', h('div', h('div.receipt-inst', p.institution_name), h('div.small.muted', t('app.name'))),
      h('div.receipt-title', h('div', refund ? t('fee.refund_receipt') : t('fee.payment_receipt')), h('div.code', p.receipt_no))),
    h('dl.dl.receipt-dl',
      h('dt', t('fee.date')), h('dd', fmtDateTime(p.paid_at)),
      h('dt', t('abs.student')), h('dd', `${p.student_name}${p.student_no ? ` · #${p.student_no}` : ''}`),
      h('dt', t('fee.invoice')), h('dd', `${p.invoice_number} · ${p.invoice_description}`),
      h('dt', t('fee.method')), h('dd', `${tv('fee.method', p.method)}${p.reference ? ` · ${p.reference}` : ''}`),
      refund && p.refund_of_receipt ? [h('dt', t('fee.refund_of')), h('dd', p.refund_of_receipt)] : null,
      p.notes ? [h('dt', t('fee.notes')), h('dd', p.notes)] : null,
      h('dt', t('fee.invoice_total')), h('dd', money(p.invoice_total, p.currency)),
      h('dt', t('fee.invoice_paid')), h('dd', money(p.invoice_paid, p.currency)),
      h('dt', t('fee.received_by')), h('dd', p.received_by_name || '—')),
    h('div.receipt-amount', h('span', refund ? t('fee.refunded_amount') : t('fee.received_amount')), h('strong', money(p.amount, p.currency))),
    h('div.receipt-sign', h('div', t('fee.signature')), h('div', t('fee.stamp'))));
  modal({
    title: refund ? t('fee.refund_receipt') : t('fee.payment_receipt'), body: rc,
    actions: (close) => [h('button.btn', { type: 'button', onclick: close }, t('common.close')),
      h('button.btn.btn-primary', { type: 'button', onclick: () => printNode(rc) }, icon('download'), t('fee.print'))],
  });
}
function printNode(node) {
  const area = h('div#print-area', node.cloneNode(true));
  document.body.append(area);
  document.body.classList.add('printing');
  const done = () => { document.body.classList.remove('printing'); area.remove(); window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  window.print();
  setTimeout(done, 1500);
}

async function studentOptions() {
  const rows = await api('/users', { query: { role: 'student' } }).catch(() => []);
  return rows.map((u) => [u.id, `${u.full_name}${u.student_no ? ` #${u.student_no}` : ''}${u.section_name ? ` — ${u.section_name}` : ''}`]);
}

/** One-off invoice (books, uniform, trip …). */
async function invoiceDialog(preset, after) {
  const [students, types] = await Promise.all([studentOptions(), api('/fees/types').catch(() => [])]);
  const student = select(students, { value: preset.student_user_id || '', placeholder: t('common.choose') });
  const type = select(types.filter((x) => x.is_active).map((x) => [x.id, `${x.name} · ${tv('fee.cat', x.category)}`]), { placeholder: t('common.none') });
  const desc = input({ required: true });
  const amount = input({ type: 'number', min: 0, step: '0.01', required: true, dir: 'ltr' });
  const discount = input({ type: 'number', min: 0, step: '0.01', value: 0, dir: 'ltr' });
  const due = input({ type: 'date', value: today(14), required: true });
  type.onchange = () => { const x = types.find((y) => y.id === type.value); if (x) { if (!desc.value) desc.value = x.name; if (!amount.value) amount.value = Number(x.default_amount) || ''; } };
  formModal({
    title: t('fee.new_invoice'),
    body: h('div.form-grid',
      field(t('abs.student'), student, { required: true, full: true }), field(t('fee.fee_type'), type), field(t('fee.due_on'), due, { required: true }),
      field(t('fee.description'), desc, { required: true, full: true }), field(t('fee.amount'), amount, { required: true }), field(t('fee.discount'), discount)),
    onSubmit: async () => {
      if (!student.value || !desc.value.trim() || amount.value === '') throw { code: 'required_fields' };
      const r = await api('/fees/invoices', { method: 'POST', body: { student_user_id: student.value, fee_type_id: type.value || undefined, description: desc.value.trim(), amount: Number(amount.value), discount: Number(discount.value) || 0, due_on: due.value } });
      toast(t('fee.invoice_created', { n: r.number || '' }), 'success');
      after?.();
    },
  });
}

// ------------------------------------------------------------------ student account
export async function student(el, ctx) {
  await loadCurrency();
  const draw = () => load(el, async () => {
    const b = await api(`/fees/students/${ctx.params.id}/balance`);
    currency = b.currency || currency;
    document.title = `${b.student.full_name} · ${t('nav.fees')}`;
    const tt = b.totals;
    return [
      pageHead(b.student.full_name, {
        back: { href: '#/fees', label: t('nav.fees') },
        sub: [b.student.section_name, b.student.student_no ? `#${b.student.student_no}` : null].filter(Boolean).join(' · '),
        actions: can('fees.manage') ? [h('button.btn', { type: 'button', onclick: () => invoiceDialog({ student_user_id: b.student.id }, draw) }, icon('plus'), t('fee.new_invoice'))] : null,
      }),
      h('div.cards',
        moneyStat(t('fee.billed'), tt.billed, 'creditCard'),
        moneyStat(t('fee.discounts'), tt.discount, 'award', 'violet'),
        moneyStat(t('fee.paid'), tt.paid, 'check', 'success'),
        moneyStat(t('fee.balance'), tt.balance, 'clock', Number(tt.balance) > 0 ? 'warning' : 'success', tt.next_due_on ? t('fee.next_due', { d: fmtDate(tt.next_due_on) }) : null),
        moneyStat(t('fee.overdue'), tt.overdue, 'alert', Number(tt.overdue) > 0 ? 'danger' : 'success')),
      b.plans.length ? card(cardHead(t('fee.student_plans')), table([
        { label: t('fee.plan'), render: (p) => h('strong', p.plan_name) },
        { label: t('fee.gross'), num: true, render: (p) => money(p.gross_amount) },
        { label: t('fee.discount'), render: (p) => (Number(p.discount_amount) ? cellTitle(money(p.discount_amount), [p.discount_type === 'percent' ? `${fmtNum(p.discount_value)}%` : null, tv('fee.dcat', p.discount_category), p.discount_reason].filter(Boolean).join(' · ')) : '—') },
        { label: t('fee.net'), num: true, render: (p) => h('strong', money(p.net_amount)) },
        { label: t('abs.status'), render: (p) => badge(tv('fee.sp_status', p.status), p.status === 'active' ? 'success' : '') },
      ], b.plans)) : null,
      card(cardHead(t('fee.invoices')), invoiceTable(b.invoices, draw, { showStudent: false })),
      card(cardHead(t('fee.payments')), paymentsTable(b.payments, draw)),
    ].map((n) => { if (n?.classList) n.classList.add('mt'); return n; });
  });
  await draw();
}
function moneyStat(label, v, ic, tone = '', sub = null) {
  return h(`div.card.stat${tone ? `.tone-${tone}` : ''}`, h('div.stat-icon', icon(ic)), h('div', h('div.stat-value.money', money(v)), h('div.stat-label', label), sub ? h('div.small.muted', sub) : null));
}

// ------------------------------------------------------------------ plans
async function plansTab(el) {
  const manage = can('fees.manage');
  const box = h('div');
  const reload = () => load(box, async () => {
    const rows = await api('/fees/plans');
    return table([
      { label: t('fee.plan'), render: (p) => cellTitle(p.name, [p.class_name, p.stage_name, p.academic_year_name].filter(Boolean).join(' · ') || null) },
      { label: t('fee.total'), num: true, render: (p) => (p.total_amount != null ? money(p.total_amount) : '—') },
      { label: t('fee.installments'), num: true, render: (p) => fmtNum(p.installments_count) },
      { label: t('fee.students'), num: true, render: (p) => fmtNum(p.students_count) },
      { label: t('abs.status'), render: (p) => (p.is_active ? badge(t('fee.active'), 'success') : badge(t('fee.inactive'), '')) },
      {
        label: '', class: 'actions', render: (p) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          manage && p.is_active ? h('button.btn.btn-sm.btn-primary', { type: 'button', onclick: () => assignDialog(p, reload) }, icon('users'), t('fee.assign')) : null,
          h('button.btn.btn-sm', { type: 'button', onclick: () => planDetail(p.id, reload) }, icon('eye'))),
      },
    ], rows, { onRow: (p) => planDetail(p.id, reload), empty: emptyState(t('fee.no_plans'), { iconName: 'layers', text: t('fee.no_plans_hint') }) });
  });
  mount(el, h('div.card-head', h('h3', t('fee.tab_plans')), manage ? h('button.btn.btn-primary', { type: 'button', onclick: () => planDialog(reload) }, icon('plus'), t('fee.new_plan')) : null), box);
  await reload();
}

async function planDetail(id, after) {
  const [p, sps] = await Promise.all([api(`/fees/plans/${id}`), api('/fees/student-plans', { query: { plan_id: id } }).catch(() => [])]).catch((e) => { toastError(e); return []; });
  if (!p) return;
  const manage = can('fees.manage');
  const total = p.items.reduce((a, i) => a + Number(i.amount), 0);
  const m = modal({
    title: p.name, size: 'lg',
    body: [
      h('div.small.muted', [p.class_name, p.stage_name, p.academic_year_name].filter(Boolean).join(' · ') || t('fee.any_class')),
      p.notes ? h('div.quote', p.notes) : null,
      h('div.grid.grid-2',
        h('div', h('div.section-title', t('fee.items')), table([
          { label: t('fee.fee_type'), render: (i) => cellTitle(i.fee_type_name, tv('fee.cat', i.category)) },
          { label: t('fee.amount'), num: true, render: (i) => money(i.amount) },
        ], p.items), h('div.row.mt', h('span.grow', t('fee.total')), h('strong', money(total)))),
        h('div', h('div.section-title', t('fee.installments')), table([
          { label: '#', render: (i) => fmtNum(i.seq) },
          { label: t('fee.label'), render: (i) => i.label || '—' },
          { label: t('fee.due_on'), render: (i) => fmtDate(i.due_on) },
          { label: t('fee.amount'), num: true, render: (i) => money(i.amount) },
        ], p.installments))),
      h('div.section-title', t('fee.students_on_plan', { n: fmtNum(sps.filter((s) => s.status === 'active').length) })),
      table([
        { label: t('abs.student'), render: (s) => h('a', { href: `#/fees/student/${s.student_user_id}`, onclick: () => m.close() }, s.student_name) },
        { label: t('fee.net'), num: true, render: (s) => money(s.net_amount) },
        { label: t('fee.discount'), num: true, render: (s) => (Number(s.discount_amount) ? money(s.discount_amount) : '—') },
        { label: t('abs.status'), render: (s) => badge(tv('fee.sp_status', s.status), s.status === 'active' ? 'success' : '') },
        manage ? { label: '', class: 'actions', render: (s) => (s.status === 'active' ? h('button.btn.btn-sm', { type: 'button', onclick: () => cancelStudentPlan(s, () => { m.close(); planDetail(id, after); }) }, icon('x'), t('fee.unassign')) : null) } : null,
      ].filter(Boolean), sps, { empty: emptyState(t('fee.no_students_plan'), { iconName: 'users' }) }),
    ],
    actions: (close) => [
      manage ? h('button.btn', { type: 'button', onclick: async () => { try { await api(`/fees/plans/${id}`, { method: 'PATCH', body: { is_active: !p.is_active } }); close(); after(); } catch (e) { toastError(e); } } }, p.is_active ? t('fee.deactivate') : t('fee.activate')) : null,
      h('span.spacer'),
      h('button.btn', { type: 'button', onclick: close }, t('common.close')),
      manage && p.is_active ? h('button.btn.btn-primary', { type: 'button', onclick: () => { close(); assignDialog(p, after); } }, icon('users'), t('fee.assign')) : null,
    ],
  });
}

function cancelStudentPlan(sp, after) {
  const reason = input({ required: true });
  formModal({
    title: `${t('fee.unassign')} · ${sp.student_name}`, size: 'sm', submitClass: 'btn-danger', submitLabel: t('fee.unassign'),
    body: [alertBox('warning', t('fee.unassign_hint')), field(t('fee.reason'), reason, { required: true })],
    onSubmit: async () => {
      if (reason.value.trim().length < 2) throw { code: 'required_fields' };
      await api(`/fees/student-plans/${sp.id}/cancel`, { method: 'POST', body: { reason: reason.value.trim() } });
      toast(t('fee.cancelled'), 'success'); after();
    },
  });
}

async function planDialog(after) {
  const [types, classes, stages, years] = await Promise.all([api('/fees/types'), lookups.classes().catch(() => []), api('/structure/stages').catch(() => []), api('/structure/academic-years').catch(() => [])]);
  const active = types.filter((x) => x.is_active);
  if (!active.length) { toast(t('fee.need_types'), 'error'); return; }
  const name = input({ required: true, placeholder: t('fee.plan_name_ph') });
  const cls = select(classes.map((c) => [c.id, c.name]), { placeholder: t('fee.any_class') });
  const stg = select(stages.map((s) => [s.id, s.name]), { placeholder: t('common.none') });
  const yr = select(years.map((y) => [y.id, y.name]), { value: years.find((y) => y.is_current)?.id || '', placeholder: t('common.none') });
  const notes = textarea({ rows: 2 });
  const items = [{ fee_type_id: active[0].id, amount: Number(active[0].default_amount) || 0 }];
  const itemsBox = h('div.stack-sm');
  const totalEl = h('strong.money');
  const total = () => items.reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const drawItems = () => {
    mount(itemsBox, items.map((it, i) => {
      const tsel = select(active.map((x) => [x.id, `${x.name} · ${tv('fee.cat', x.category)}`]), { value: it.fee_type_id });
      const amt = input({ type: 'number', min: 0, step: '0.01', value: it.amount, dir: 'ltr', style: { maxWidth: '160px' } });
      tsel.onchange = () => { it.fee_type_id = tsel.value; it.amount = Number(active.find((x) => x.id === tsel.value)?.default_amount) || 0; drawItems(); };
      amt.oninput = () => { it.amount = Number(amt.value) || 0; refreshTotal(); };
      return h('div.row.nowrap-row', tsel, amt, h('button.btn.btn-sm', { type: 'button', disabled: items.length <= 1, onclick: () => { items.splice(i, 1); drawItems(); } }, icon('trash')));
    }), h('div.row', h('button.btn.btn-sm', { type: 'button', onclick: () => { const x = active.find((y) => !items.some((i) => i.fee_type_id === y.id)) || active[0]; items.push({ fee_type_id: x.id, amount: Number(x.default_amount) || 0 }); drawItems(); } }, icon('plus'), t('fee.add_item')), h('span.spacer'), h('span', t('fee.total'), ': '), totalEl));
    refreshTotal();
  };
  // installments
  let mode = 'monthly';
  const count = input({ type: 'number', min: 1, max: 24, value: 3, dir: 'ltr' });
  const first = input({ type: 'date', value: today(14) });
  const every = input({ type: 'number', min: 1, max: 12, value: 1, dir: 'ltr' });
  const inst = [{ due_on: today(14), amount: '', label: '' }, { due_on: today(104), amount: '', label: '' }];
  const instBox = h('div');
  const modeBox = h('div');
  const instSum = h('div');
  const refreshTotal = () => {
    totalEl.textContent = money(total());
    if (mode === 'explicit') {
      const s = inst.reduce((a, i) => a + (Number(i.amount) || 0), 0);
      mount(instSum, Math.abs(s - total()) < 0.005 ? alertBox('success', t('fee.inst_match', { s: money(s) })) : alertBox('warning', t('fee.inst_mismatch', { s: money(s), total: money(total()) })));
    } else if (mode === 'equal') mount(instSum, h('div.small.muted', t('fee.equal_hint', { each: money(total() / Math.max(1, inst.length)) })));
    else mount(instSum, h('div.small.muted', t('fee.equal_hint', { each: money(total() / Math.max(1, Number(count.value) || 1)) })));
  };
  count.oninput = refreshTotal;
  const drawInst = () => {
    mount(modeBox, h('div.segmented', ['monthly', 'equal', 'explicit'].map((m) => h('button', { type: 'button', class: mode === m ? 'on' : null, onclick: () => { mode = m; drawInst(); } }, t(`fee.mode_${m}`)))));
    if (mode === 'monthly') mount(instBox, h('div.form-grid', field(t('fee.inst_count'), count), field(t('fee.first_due'), first), field(t('fee.every_months'), every)));
    else {
      mount(instBox, h('div.stack-sm', inst.map((x, i) => {
        const d = input({ type: 'date', value: x.due_on }); d.onchange = () => { x.due_on = d.value; };
        const l = input({ value: x.label, placeholder: t('fee.label_ph', { n: i + 1 }) }); l.oninput = () => { x.label = l.value; };
        const a = input({ type: 'number', min: 0, step: '0.01', value: x.amount, dir: 'ltr', placeholder: t('fee.amount'), style: { maxWidth: '140px' } }); a.oninput = () => { x.amount = a.value; refreshTotal(); };
        return h('div.row.nowrap-row', h('strong', `${fmtNum(i + 1)}.`), d, l, mode === 'explicit' ? a : null, h('button.btn.btn-sm', { type: 'button', disabled: inst.length <= 1, onclick: () => { inst.splice(i, 1); drawInst(); } }, icon('trash')));
      }), h('div', h('button.btn.btn-sm', { type: 'button', onclick: () => { inst.push({ due_on: inst[inst.length - 1]?.due_on || today(30), amount: '', label: '' }); drawInst(); } }, icon('plus'), t('fee.add_installment')))));
    }
    refreshTotal();
  };
  drawItems(); drawInst();
  formModal({
    title: t('fee.new_plan'), size: 'lg', submitLabel: t('fee.create_plan'),
    body: [
      h('div.form-grid', field(t('fee.plan_name'), name, { required: true, full: true }), field(t('struct.f_class_id'), cls), field(t('struct.f_stage_id'), stg), field(t('struct.f_academic_year_id'), yr), field(t('fee.notes'), notes, { full: true })),
      h('div.field', h('div.label', t('fee.items')), itemsBox),
      h('div.field', h('div.label', t('fee.installments')), modeBox, instBox, instSum),
    ],
    onSubmit: async () => {
      if (!name.value.trim()) throw { code: 'required_fields' };
      const body = { name: name.value.trim(), class_id: cls.value || undefined, stage_id: stg.value || undefined, academic_year_id: yr.value || undefined, notes: notes.value.trim() || undefined, items: items.map((i) => ({ fee_type_id: i.fee_type_id, amount: Number(i.amount) })) };
      if (mode === 'monthly') body.schedule = { count: Number(count.value) || 1, first_due_on: first.value, every_months: Number(every.value) || 1 };
      else body.installments = inst.map((x) => ({ due_on: x.due_on, label: x.label.trim() || undefined, amount: mode === 'explicit' ? Number(x.amount) || 0 : undefined }));
      await api('/fees/plans', { method: 'POST', body });
      toast(t('fee.plan_created'), 'success');
      after();
    },
  });
}

async function assignDialog(plan, after) {
  const [sections, classes, students] = await Promise.all([lookups.sections().catch(() => []), lookups.classes().catch(() => []), api('/users', { query: { role: 'student' } }).catch(() => [])]);
  let target = 'section';
  const sec = select(sections.map((s) => [s.id, `${s.display_name} (${fmtNum(s.student_count)})`]), { placeholder: t('common.choose') });
  const cls = select(classes.map((c) => [c.id, c.name]), { value: plan.class_id || '', placeholder: t('common.choose') });
  const picked = new Set();
  const filter = input({ type: 'search', placeholder: t('users.search_students') });
  const listBox = h('div.check-list');
  const drawList = () => mount(listBox, students.filter((s) => `${s.full_name} ${s.student_no || ''} ${s.section_name || ''}`.toLowerCase().includes(filter.value.toLowerCase()))
    .map((s) => h('label.check', h('input', { type: 'checkbox', checked: picked.has(s.id), onchange: (e) => { if (e.target.checked) picked.add(s.id); else picked.delete(s.id); } }), h('span', s.full_name), h('span.small.muted', ` ${s.section_name || ''}`))));
  filter.oninput = drawList; drawList();
  const targetBox = h('div'); const segBox = h('div');
  const drawTarget = () => {
    mount(segBox, h('div.segmented', ['section', 'class', 'students'].map((x) => h('button', { type: 'button', class: target === x ? 'on' : null, onclick: () => { target = x; drawTarget(); } }, t(`fee.target_${x}`)))));
    mount(targetBox, target === 'section' ? field(t('common.section'), sec) : target === 'class' ? field(t('struct.f_class_id'), cls) : h('div.stack-sm', filter, listBox));
  };
  drawTarget();
  const dType = select([['', t('fee.no_discount')], ['percent', t('fee.d_percent')], ['fixed', t('fee.d_fixed')]]);
  const dVal = input({ type: 'number', min: 0, step: '0.01', dir: 'ltr' });
  const dCat = select(DISCOUNT_CATS.map((c) => [c, tv('fee.dcat', c)]), { placeholder: t('common.none') });
  const dReason = input();
  const dBox = h('div.form-grid', field(t('fee.d_value'), dVal), field(t('fee.d_category'), dCat), field(t('fee.reason'), dReason, { full: true }));
  dBox.hidden = true;
  dType.onchange = () => { dBox.hidden = !dType.value; };
  formModal({
    title: `${t('fee.assign')} · ${plan.name}`, size: 'lg', submitLabel: t('fee.assign'),
    body: [
      alertBox('info', t('fee.assign_hint')),
      h('div.field', h('div.label', t('fee.assign_to')), segBox, targetBox),
      h('div.field', h('div.label', t('fee.discount')), field(null, dType), dBox),
    ],
    onSubmit: async () => {
      const body = {};
      if (target === 'section') { if (!sec.value) throw { code: 'required_fields' }; body.section_id = sec.value; }
      else if (target === 'class') { if (!cls.value) throw { code: 'required_fields' }; body.class_id = cls.value; }
      else { if (!picked.size) throw { code: 'required_fields' }; body.student_ids = [...picked]; }
      if (dType.value) body.discount = { type: dType.value, value: Number(dVal.value) || 0, category: dCat.value || undefined, reason: dReason.value.trim() || undefined };
      const r = await api(`/fees/plans/${plan.id}/assign`, { method: 'POST', body });
      modal({
        title: t('fee.assigned_title'), size: 'sm',
        body: [alertBox(r.assigned.length ? 'success' : 'info', t('fee.assigned_result', { n: fmtNum(r.assigned.length), skipped: fmtNum(r.skipped.length) }))],
      });
      after();
    },
  });
}

// ------------------------------------------------------------------ fee types
async function typesTab(el) {
  const manage = can('fees.manage');
  const box = h('div');
  const edit = (row) => {
    const name = input({ value: row?.name || '', required: true });
    const cat = select(CATEGORIES.map((c) => [c, tv('fee.cat', c)]), { value: row?.category || 'tuition' });
    const amt = input({ type: 'number', min: 0, step: '0.01', value: row ? Number(row.default_amount) : '', dir: 'ltr' });
    const act = checkbox(t('fee.active'), { checked: row ? row.is_active : true });
    formModal({
      title: row ? t('fee.edit_type') : t('fee.new_type'), size: 'sm',
      body: [field(t('struct.f_name'), name, { required: true }), field(t('fee.category'), cat), field(t('fee.default_amount'), amt), row ? act : null],
      onSubmit: async () => {
        const body = { name: name.value.trim(), category: cat.value, default_amount: Number(amt.value) || 0 };
        if (row) body.is_active = act.querySelector('input').checked;
        await api(row ? `/fees/types/${row.id}` : '/fees/types', { method: row ? 'PATCH' : 'POST', body });
        toast(t('common.saved'), 'success'); reload();
      },
    });
  };
  const reload = () => load(box, async () => table([
    { label: t('struct.f_name'), render: (r) => h('strong', r.name) },
    { label: t('fee.category'), render: (r) => badge(tv('fee.cat', r.category), 'outline plain') },
    { label: t('fee.default_amount'), num: true, render: (r) => money(r.default_amount) },
    { label: t('abs.status'), render: (r) => (r.is_active ? badge(t('fee.active'), 'success') : badge(t('fee.inactive'), '')) },
    manage ? { label: '', class: 'actions', render: (r) => h('button.btn.btn-sm', { type: 'button', onclick: () => edit(r) }, icon('edit')) } : null,
  ].filter(Boolean), await api('/fees/types'), { empty: emptyState(t('fee.no_types'), { iconName: 'list' }) }));
  mount(el, h('div.card-head', h('h3', t('fee.tab_types')), manage ? h('button.btn.btn-primary', { type: 'button', onclick: () => edit(null) }, icon('plus'), t('fee.new_type')) : null), box);
  await reload();
}

// ------------------------------------------------------------------ reports
async function reportsTab(el) {
  const f = { from: '', to: '' };
  const from = input({ type: 'date' }); const to = input({ type: 'date' });
  const sumBox = h('div'); const debtBox = h('div');
  let overdueOnly = false;
  from.onchange = () => { f.from = from.value; drawSummary(); };
  to.onchange = () => { f.to = to.value; drawSummary(); };
  const ym = (s) => fmtDate(`${s}-01`, { year: 'numeric', month: 'short' });
  const drawSummary = () => load(sumBox, async () => {
    const r = await api('/fees/reports/summary', { query: f });
    currency = r.currency || currency;
    const tt = r.totals;
    const rate = Number(tt.billed) ? (Number(tt.collected) / Number(tt.billed)) * 100 : null;
    return h('div.card-body.stack',
      h('div.cards',
        moneyStat(t('fee.billed'), tt.billed, 'creditCard'),
        moneyStat(t('fee.collected'), tt.collected, 'check', 'success', rate == null ? null : t('fee.collection_rate', { p: fmtNum(Math.round(rate)) })),
        moneyStat(t('fee.outstanding'), tt.outstanding, 'clock', 'warning'),
        moneyStat(t('fee.overdue'), tt.overdue, 'alert', Number(tt.overdue) ? 'danger' : 'success'),
        moneyStat(t('fee.discounts'), tt.discount, 'award', 'violet')),
      h('div.grid.grid-2',
        card(cardHead(t('fee.by_class')), table([
          { label: t('struct.f_class_id'), render: (x) => x.class_name || h('span.muted', t('fee.no_class')) },
          { label: t('fee.billed'), num: true, render: (x) => money(x.billed) },
          { label: t('fee.collected'), render: (x) => progress(Number(x.billed) ? Math.round((Number(x.collected) / Number(x.billed)) * 100) : null) },
          { label: t('fee.outstanding'), num: true, render: (x) => money(x.outstanding) },
          { label: t('fee.overdue'), num: true, render: (x) => (Number(x.overdue) ? h('strong.text-danger', money(x.overdue)) : '—') },
        ], r.by_class)),
        card(cardHead(t('fee.by_month')), table([
          { label: t('fee.month'), render: (x) => ym(x.month) },
          { label: t('fee.billed'), num: true, render: (x) => money(x.billed) },
          { label: t('fee.collected'), num: true, render: (x) => money(x.collected) },
          { label: t('fee.outstanding'), num: true, render: (x) => money(x.outstanding) },
          { label: t('fee.overdue'), num: true, render: (x) => (Number(x.overdue) ? h('strong.text-danger', money(x.overdue)) : '—') },
        ], r.by_month))),
      r.collections_by_month.length ? card(cardHead(t('fee.collections_by_month')), h('div.card-body', h('div.bars', r.collections_by_month.map((x) => {
        const max = Math.max(1, ...r.collections_by_month.map((y) => Number(y.received)));
        return h('div.bar-row', h('div', ym(x.month)), h('div.bar-track', h('div.bar-fill', { style: { width: `${(Number(x.received) / max) * 100}%` } })),
          h('div.bar-val.money-sm', money(x.received), Number(x.refunded) ? h('div.small.text-danger', `−${money(x.refunded)}`) : null));
      })))) : null);
  });
  const drawDebtors = () => load(debtBox, async () => table([
    { label: t('abs.student'), render: (d) => cellTitle(h('a', { href: `#/fees/student/${d.student_id}` }, d.full_name), d.section_name) },
    { label: t('fee.balance'), num: true, render: (d) => h('strong.money', money(d.balance)) },
    { label: t('fee.overdue'), num: true, render: (d) => (Number(d.overdue_amount) ? h('strong.text-danger.money', money(d.overdue_amount)) : '—') },
    { label: t('fee.oldest_overdue'), render: (d) => (d.oldest_overdue_on ? fmtDate(d.oldest_overdue_on) : '—') },
    { label: t('fee.open_invoices'), num: true, render: (d) => fmtNum(d.open_invoices) },
    { label: t('users.parents'), render: (d) => h('div.stack-sm', (d.guardians || []).map((g) => h('div.small', g.full_name, ' ', g.phone ? h('span.ltr.muted', g.phone) : null))) },
  ], await api('/fees/reports/debtors', { query: { overdue_only: overdueOnly ? 'true' : undefined } }), { empty: emptyState(t('fee.no_debtors'), { iconName: 'check' }) }));
  mount(el,
    h('div.filters', field(t('common.from'), from), field(t('common.to'), to), h('span.small.muted', t('fee.report_hint'))),
    sumBox,
    h('div.card-head', h('h3', t('fee.debtors')), h('label.check', h('input', { type: 'checkbox', onchange: (e) => { overdueOnly = e.target.checked; drawDebtors(); } }), h('span', t('fee.overdue_only')))),
    debtBox);
  await Promise.all([drawSummary(), drawDebtors()]);
}

// ------------------------------------------------------------------ settings
async function settingsTab(el) {
  await load(el, async () => {
    const s = await api('/fees/settings');
    const cur = input({ value: s.currency, maxlength: 3, dir: 'ltr', style: { textTransform: 'uppercase' } });
    const days = input({ type: 'number', min: 0, max: 60, value: s.fee_reminder_days, dir: 'ltr' });
    return h('div.card-body.stack', { style: { maxWidth: '560px' } },
      field(t('fee.currency'), cur, { hint: t('fee.currency_hint') }),
      field(t('fee.reminder_days'), days, { hint: t('fee.reminder_hint') }),
      h('div', h('button.btn.btn-primary', {
        type: 'button',
        onclick: (e) => busy(e.currentTarget, async () => {
          try { const r = await api('/fees/settings', { method: 'PATCH', body: { currency: cur.value.trim().toUpperCase(), fee_reminder_days: Number(days.value) || 0 } }); currency = r?.currency || cur.value.trim().toUpperCase(); toast(t('common.saved'), 'success'); } catch (er) { toastError(er); }
        }),
      }, icon('check'), t('common.save'))));
  });
}
void confirmDialog;
