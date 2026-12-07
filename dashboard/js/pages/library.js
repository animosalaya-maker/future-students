// Library: catalog (with e-books), loans (borrow / return / renew, overdue), reservation queue, settings.
// Members without library.manage see the catalog and "my library".
import { api, uploadFiles } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtNum, t, tv } from '../i18n.js';
import { can } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load,
  modal, pageHead, searchInput, select, statCard, table, tabs, textarea, toast, toastError,
} from '../ui.js';

const manage = () => can('library.manage');

export async function render(el, ctx) {
  document.title = `${t('nav.library')} · ${t('app.name')}`;
  const TABS = [
    { id: 'catalog', label: t('lib.tab_catalog'), icon: 'book' },
    manage() ? { id: 'loans', label: t('lib.tab_loans'), icon: 'repeat' } : null,
    manage() ? { id: 'reservations', label: t('lib.tab_reservations'), icon: 'clock' } : null,
    { id: 'mine', label: t('lib.tab_mine'), icon: 'user' },
    can('institution.settings') ? { id: 'settings', label: t('nav.settings'), icon: 'settings' } : null,
  ].filter(Boolean);
  let tab = TABS.some((x) => x.id === ctx.query.tab) ? ctx.query.tab : 'catalog';
  const tabsBox = h('div'); const body = h('div');
  const draw = () => {
    mount(tabsBox, tabs(TABS, tab, (id) => { tab = id; history.replaceState(null, '', `#/library?tab=${id}`); draw(); }));
    ({ catalog: catalogTab, loans: loansTab, reservations: reservationsTab, mine: mineTab, settings: settingsTab })[tab](body);
  };
  mount(el,
    pageHead(t('nav.library'), {
      sub: t('lib.sub'),
      actions: manage() ? [
        h('button.btn', { type: 'button', onclick: () => lendDialog(null, draw) }, icon('repeat'), t('lib.lend')),
        h('button.btn.btn-primary', { type: 'button', onclick: () => bookDialog(null, draw) }, icon('plus'), t('lib.add_book')),
      ] : null,
    }),
    card(tabsBox, body));
  draw();
}

// ------------------------------------------------------------------ catalog
async function catalogTab(el) {
  const cats = await api('/library/categories').catch(() => []);
  const f = { q: '', category: '', digital: '' };
  const cat = select(cats.map((c) => [c.category, `${c.category} (${fmtNum(c.books)})`]), { placeholder: t('lib.all_categories') });
  cat.onchange = () => { f.category = cat.value; reload(); };
  const dig = select([['true', t('lib.ebooks_only')], ['false', t('lib.paper_only')]], { placeholder: t('common.all') });
  dig.onchange = () => { f.digital = dig.value; reload(); };
  const box = h('div');
  const reload = () => load(box, async () => table([
    { label: t('lib.title'), render: (b) => cellTitle(b.title, [b.author, b.published_year].filter(Boolean).join(' · ') || null) },
    { label: t('lib.category'), render: (b) => (b.category ? badge(b.category, 'outline plain') : '—') },
    {
      label: t('lib.copies'), render: (b) => (b.copies_total ? h('div', h('strong', { class: b.available_copies ? 'text-success' : 'text-danger' }, t('lib.available_of', { a: fmtNum(b.available_copies), n: fmtNum(b.copies_total) })),
        b.waiting ? h('div.cell-sub', t('lib.n_waiting', { n: fmtNum(b.waiting) })) : null) : h('span.muted', t('lib.digital_only'))),
    },
    { label: '', render: (b) => h('div.chips', b.has_digital ? badge(t('lib.ebook'), 'violet') : null, b.my_loan_id ? badge(t('lib.borrowed_by_me'), 'info') : null, b.my_reservation_status ? badge(tv('lib.res_status', b.my_reservation_status), 'warning') : null) },
    {
      label: '', class: 'actions', render: (b) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
        b.has_digital ? h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, () => readBook(b)) }, icon('eye'), t('lib.read')) : null,
        manage() && b.copies_total ? h('button.btn.btn-sm.btn-primary', { type: 'button', disabled: !b.available_copies && !b.held, onclick: () => lendDialog(b, reload) }, icon('repeat'), t('lib.lend')) : null,
        !b.my_loan_id && !b.my_reservation_status && b.copies_total ? h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, () => reserve(b, reload)) }, icon('clock'), t('lib.reserve')) : null,
        manage() ? h('button.btn.btn-sm', { type: 'button', title: t('common.edit'), onclick: () => bookDialog(b, reload) }, icon('edit')) : null),
    },
  ], await api('/library/books', { query: f }), { empty: emptyState(t('lib.no_books'), { iconName: 'book' }) }));
  mount(el, h('div.filters', h('div.field.wide', h('label', t('common.search')), searchInput({ placeholder: t('lib.search_ph'), onInput: (v) => { f.q = v; reload(); } })), field(t('lib.category'), cat), field(t('lib.type'), dig)), box);
  await reload();
}

async function readBook(b) {
  try { const r = await api(`/library/books/${b.id}/read`); window.open(r.url, '_blank', 'noopener'); } catch (e) { toastError(e); }
}
async function reserve(b, after) {
  try {
    const r = await api(`/library/books/${b.id}/reserve`, { method: 'POST' });
    toast(r.status === 'ready' ? t('lib.reserved_ready') : t('lib.reserved_pos', { n: fmtNum(r.position) }), 'success');
    after();
  } catch (e) { toastError(e); }
}

async function bookDialog(b, after) {
  const title = input({ value: b?.title || '', required: true });
  const author = input({ value: b?.author || '' });
  const isbn = input({ value: b?.isbn || '', dir: 'ltr' });
  const category = input({ value: b?.category || '', list: 'lib-cats' });
  const cats = await api('/library/categories').catch(() => []);
  const dl = h('datalist#lib-cats', cats.map((c) => h('option', { value: c.category })));
  const publisher = input({ value: b?.publisher || '' });
  const year = input({ type: 'number', min: 1000, max: 2100, value: b?.published_year ?? '', dir: 'ltr' });
  const copies = input({ type: 'number', min: 0, max: 10000, value: b?.copies_total ?? 1, dir: 'ltr' });
  const desc = textarea({ rows: 2, value: b?.description || '' });
  const file = h('input.input', { type: 'file', accept: '.pdf,.epub,application/pdf,application/epub+zip' });
  const active = checkbox(t('lib.active'), { checked: b ? b.is_active : true });
  formModal({
    title: b ? t('lib.edit_book') : t('lib.add_book'), size: 'lg',
    body: [
      h('div.form-grid',
        field(t('lib.title'), title, { required: true, full: true }), field(t('lib.author'), author), field(t('lib.category'), category),
        field('ISBN', isbn), field(t('lib.publisher'), publisher), field(t('lib.year'), year), field(t('lib.copies_total'), copies, { hint: t('lib.copies_hint') }),
        field(t('lib.description'), desc, { full: true }),
        field(t('lib.ebook_file'), file, { full: true, hint: b?.has_digital ? t('lib.ebook_replace') : t('lib.ebook_hint') }),
        b ? h('div.full', active) : null),
      dl,
    ],
    onSubmit: async () => {
      if (!title.value.trim()) throw { code: 'required_fields' };
      const body = {
        title: title.value.trim(), author: author.value.trim() || null, isbn: isbn.value.trim() || null, category: category.value.trim() || null,
        publisher: publisher.value.trim() || null, published_year: year.value ? Number(year.value) : null, description: desc.value.trim() || null, copies_total: Number(copies.value) || 0,
      };
      if (file.files[0]) {
        const up = await uploadFiles([file.files[0]]);
        body.digital_file_id = (up[0] || up.files?.[0])?.id;
      }
      if (b) body.is_active = active.querySelector('input').checked;
      await api(b ? `/library/books/${b.id}` : '/library/books', { method: b ? 'PATCH' : 'POST', body });
      toast(t('common.saved'), 'success'); after();
    },
  });
}

async function lendDialog(book, after) {
  const [books, users] = await Promise.all([book ? [book] : api('/library/books').catch(() => []), api('/users', { query: { status: 'active' } }).catch(() => [])]);
  const bsel = select(books.filter((x) => x.copies_total).map((x) => [x.id, `${x.title} (${t('lib.available_of', { a: fmtNum(x.available_copies), n: fmtNum(x.copies_total) })})`]), { value: book?.id || '', placeholder: t('common.choose') });
  const q = input({ type: 'search', placeholder: t('lib.search_member') });
  const usel = select([], { size: 6 });
  const fill = () => mount(usel, users.filter((u) => `${u.full_name} ${u.student_no || ''} ${u.email || ''}`.toLowerCase().includes(q.value.toLowerCase())).slice(0, 200)
    .map((u) => h('option', { value: u.id }, `${u.full_name}${u.section_name ? ` — ${u.section_name}` : ''}`)));
  q.oninput = fill; fill();
  const due = input({ type: 'date' });
  formModal({
    title: t('lib.lend'),
    body: [field(t('lib.book'), bsel, { required: true }), field(t('lib.member'), h('div.stack-sm', q, usel), { required: true }), field(t('lib.due_on'), due, { hint: t('lib.due_hint') })],
    onSubmit: async () => {
      if (!bsel.value || !usel.value) throw { code: 'required_fields' };
      const r = await api('/library/loans', { method: 'POST', body: { book_id: bsel.value, user_id: usel.value, due_on: due.value || undefined } });
      toast(t('lib.lent', { d: fmtDate(r.due_on) }), 'success'); after();
    },
  });
}

// ------------------------------------------------------------------ loans
function loanTable(rows, after, { self = false } = {}) {
  const act = async (l, what) => {
    try {
      await api(`/library/loans/${l.id}/${what}`, { method: 'POST' });
      toast(what === 'return' ? t('lib.returned') : t('lib.renewed'), 'success'); after();
    } catch (e) { toastError(e); }
  };
  return table([
    { label: t('lib.book'), render: (l) => cellTitle(l.title, l.author) },
    self ? null : { label: t('lib.member'), render: (l) => l.user_name },
    { label: t('lib.loaned'), render: (l) => fmtDate(l.loaned_at) },
    { label: t('lib.due_on'), render: (l) => h('div', fmtDate(l.due_on), l.is_overdue ? h('div.cell-sub.text-danger', t('lib.days_overdue', { n: fmtNum(l.days_overdue) })) : null) },
    { label: t('lib.renewals'), num: true, render: (l) => fmtNum(l.renewals ?? l.renew_count ?? 0) },
    { label: t('abs.status'), render: (l) => (l.returned_at ? badge(t('lib.returned_on', { d: fmtDate(l.returned_at) }), '') : l.is_overdue ? badge(t('lib.overdue'), 'danger') : badge(t('lib.on_loan'), 'info')) },
    {
      label: '', class: 'actions', render: (l) => (l.returned_at ? null : h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
        h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, () => act(l, 'renew')) }, icon('refresh'), t('lib.renew')),
        manage() ? h('button.btn.btn-sm.btn-success', { type: 'button', onclick: (e) => busy(e.currentTarget, () => act(l, 'return')) }, icon('check'), t('lib.return')) : null)),
    },
  ].filter(Boolean), rows, { empty: emptyState(t('lib.no_loans'), { iconName: 'book' }), rowClass: (l) => (l.is_overdue && !l.returned_at ? 'row-warn' : '') });
}

async function loansTab(el) {
  let status = 'active';
  const st = select(['active', 'overdue', 'returned', 'all'].map((s) => [s, tv('lib.loan_filter', s)]), { value: status });
  st.onchange = () => { status = st.value; reload(); };
  const box = h('div');
  const statsBox = h('div');
  const reload = () => load(box, async () => {
    const [rows, overdue] = await Promise.all([api('/library/loans', { query: { status } }), api('/library/loans/overdue')]);
    mount(statsBox, h('div.card-body', h('div.cards.cards-sm',
      statCard({ label: t('lib.on_loan'), value: status === 'active' ? rows.length : null, iconName: 'book' }),
      statCard({ label: t('lib.overdue'), value: overdue.length, iconName: 'alert', tone: overdue.length ? 'danger' : 'success' }))));
    return loanTable(rows, reload);
  });
  mount(el, h('div.filters', field(t('abs.status'), st)), statsBox, box);
  await reload();
}

async function reservationsTab(el) {
  const box = h('div');
  const reload = () => load(box, async () => table([
    { label: t('lib.book'), render: (r) => h('strong', r.title) },
    { label: t('lib.member'), render: (r) => r.user_name },
    { label: t('lib.reserved_at'), render: (r) => fmtDate(r.created_at) },
    { label: t('abs.status'), render: (r) => badge(tv('lib.res_status', r.status), r.status === 'ready' ? 'success' : r.status === 'waiting' ? 'warning' : '') },
    { label: '', class: 'actions', render: (r) => (['waiting', 'ready'].includes(r.status) ? h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
      r.status === 'ready' ? h('button.btn.btn-sm.btn-primary', { type: 'button', onclick: async () => { const b = await api(`/library/books/${r.book_id}`).catch(() => null); if (b) lendDialog(b, reload); } }, icon('repeat'), t('lib.lend')) : null,
      h('button.btn.btn-sm', { type: 'button', onclick: async () => { try { await api(`/library/reservations/${r.id}`, { method: 'DELETE' }); reload(); } catch (e) { toastError(e); } } }, icon('x'))) : null) },
  ], await api('/library/reservations', { query: { status: 'waiting,ready' } }), { empty: emptyState(t('lib.no_reservations'), { iconName: 'clock' }) }));
  mount(el, h('div.card-body.small.muted', icon('info'), ' ', t('lib.queue_hint')), box);
  await reload();
}

async function mineTab(el) {
  const draw = () => load(el, async () => {
    const m = await api('/library/my');
    return [
      h('div.card-body', h('div.cards.cards-sm',
        statCard({ label: t('lib.on_loan'), value: m.active_loans, iconName: 'book' }),
        statCard({ label: t('lib.can_borrow'), value: m.can_borrow, iconName: 'plus', tone: 'success', sub: t('lib.max_n', { n: fmtNum(m.max_loans) }) }),
        statCard({ label: t('lib.tab_reservations'), value: m.reservations.length, iconName: 'clock', tone: 'warning' }))),
      m.reservations.length ? h('div.card-body', h('div.section-title', t('lib.my_reservations')), h('div.stack-sm', m.reservations.map((r) => h('div.row',
        h('strong.grow', r.title), badge(r.status === 'ready' ? tv('lib.res_status', 'ready') : t('lib.position_n', { n: fmtNum(r.position) }), r.status === 'ready' ? 'success' : 'warning'),
        h('button.btn.btn-sm', { type: 'button', onclick: async () => { try { await api(`/library/reservations/${r.id}`, { method: 'DELETE' }); draw(); } catch (e) { toastError(e); } } }, icon('x')))))) : null,
      loanTable(m.loans, draw, { self: true }),
    ];
  });
  await draw();
}

async function settingsTab(el) {
  await load(el, async () => {
    const s = await api('/library/settings');
    const max = input({ type: 'number', min: 0, max: 100, value: s.library_max_loans, dir: 'ltr' });
    const days = input({ type: 'number', min: 1, max: 365, value: s.library_loan_days, dir: 'ltr' });
    return h('div.card-body.stack', { style: { maxWidth: '560px' } },
      field(t('lib.max_loans'), max), field(t('lib.loan_days'), days, { hint: t('lib.renew_hint', { n: fmtNum(s.max_renewals ?? 2) }) }),
      h('div', h('button.btn.btn-primary', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api('/library/settings', { method: 'PATCH', body: { library_max_loans: Number(max.value), library_loan_days: Number(days.value) } }); toast(t('common.saved'), 'success'); } catch (er) { toastError(er); } }) }, icon('check'), t('common.save'))));
  });
}
void alertBox; void confirmDialog; void modal; void cardHead;
