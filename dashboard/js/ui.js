// Reusable UI building blocks (all built with h(), never innerHTML).
import { openFile } from './api.js';
import { h, icon, mount } from './dom.js';
import { errorText, fmtBytes, fmtNum, t, tv } from './i18n.js';

// ------------------------------------------------------------------ page scaffolding
export function pageHead(title, { sub, actions, back } = {}) {
  return h('div.page-head',
    h('div.titles',
      back ? h('a.back', { href: back.href }, icon('back', 'flip-rtl'), back.label || t('common.back')) : null,
      h('h1', title),
      sub ? h('div.sub', sub) : null),
    actions ? h('div.page-actions', actions) : null);
}

export const card = (...kids) => h('div.card', ...kids);
export const cardHead = (title, ...extra) => h('div.card-head', typeof title === 'string' ? h('h2', title) : title, ...extra);

export function loading(text = t('common.loading')) {
  return h('div.loading', h('div.spinner.sm'), h('span', text));
}

export function emptyState(title = t('common.empty'), { text, iconName = 'inbox', action } = {}) {
  return h('div.empty',
    h('div.empty-icon', icon(iconName)),
    h('div.empty-title', title),
    text ? h('div.small', text) : null,
    action ? h('div.mt', action) : null);
}

export function errorState(err, retry) {
  return h('div.empty.error-state',
    h('div.empty-icon', icon('alert')),
    h('div.empty-title', errorText(err)),
    err?.code ? h('div.small.code', err.code) : null,
    retry ? h('div.mt', h('button.btn', { onclick: retry }, icon('refresh'), t('common.retry'))) : null);
}

/** Show a spinner in `el`, run `fn`, render its result (Node / array) or an error state with retry. */
export async function load(el, fn) {
  mount(el, loading());
  try {
    const out = await fn();
    if (out !== undefined) mount(el, out);
  } catch (e) {
    if (e?.name === 'AbortError') return;
    console.warn(e);
    mount(el, errorState(e, () => load(el, fn)));
  }
}

export function alertBox(kind, ...kids) {
  return h(`div.alert.${kind}`, icon(kind === 'success' ? 'check' : kind === 'info' ? 'info' : 'alert'), h('div', ...kids));
}

// ------------------------------------------------------------------ badges
const STATUS_TONE = {
  pending: 'warning', needs_admin_review: 'violet', approved: 'success', rejected: 'danger', cancelled: '', draft: 'outline',
  active: 'success', suspended: 'danger', inactive: '',
  submitted: 'info', late: 'warning', graded: 'success', not_submitted: 'danger',
  published: 'info', closed: 'success', in_progress: 'warning',
  present: 'success', absent: 'danger', excused: 'info', unexcused: 'danger', excused_approved: 'primary',
  trial: 'info', past_due: 'warning', expired: 'danger',
  open: 'warning', dismissed: '', actioned: 'success',
  emergency: 'danger', advance: 'info',
};
export function badge(text, tone = '') {
  return h(`span.badge${tone ? `.${tone.split(' ').join('.')}` : ''}`, text);
}
export function statusBadge(status, group = 'status') {
  return badge(tv(group, status), STATUS_TONE[status] ?? '');
}
export function roleBadges(roles = []) {
  return h('div.chips', roles.map((r) => badge(tv('role', r), r === 'super_admin' ? 'danger plain' : 'outline plain')));
}

// ------------------------------------------------------------------ table
/**
 * table([{ label, render(row) | key, class, num }], rows, { empty, onRow, rowClass })
 */
export function table(columns, rows, { empty, onRow, rowClass } = {}) {
  if (!rows?.length) return empty === null ? null : (empty instanceof Node ? empty : emptyState(empty || t('common.empty')));
  return h('div.table-wrap',
    h('table.table',
      h('thead', h('tr', columns.map((c) => h('th', { class: [c.class, c.num ? 'num' : ''].filter(Boolean).join(' ') || null }, c.label)))),
      h('tbody', rows.map((r) => h('tr', {
        class: [onRow ? 'clickable' : '', rowClass ? rowClass(r) : ''].filter(Boolean).join(' ') || null,
        onclick: onRow ? (e) => { if (!e.target.closest('button, a, input, select, label, textarea')) onRow(r, e); } : null,
        tabindex: onRow ? 0 : null,
        onkeydown: onRow ? (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) onRow(r, e); } : null,
      }, columns.map((c) => h('td', { class: [c.class, c.num ? 'num' : ''].filter(Boolean).join(' ') || null },
        c.render ? c.render(r) : (r[c.key] ?? '—'))))))));
}

export function cellTitle(title, sub) {
  return h('div', h('div.cell-title', title || '—'), sub ? h('div.cell-sub', sub) : null);
}

// ------------------------------------------------------------------ tabs
/** tabs([{id, label, count, hot}], activeId, onChange) */
export function tabs(items, active, onChange) {
  return h('div.tabs', { role: 'tablist' }, items.map((it) => h('button.tab', {
    type: 'button', role: 'tab', class: it.id === active ? 'active' : null, 'aria-selected': it.id === active ? 'true' : 'false',
    onclick: () => onChange(it.id),
  }, it.icon ? icon(it.icon) : null, it.label, it.count != null ? h('span.count', { class: it.hot && it.count ? 'hot' : null }, fmtNum(it.count)) : null)));
}

// ------------------------------------------------------------------ form fields
export function field(label, control, { hint, required, full, id } = {}) {
  const fid = id || control?.id || `f${Math.random().toString(36).slice(2, 9)}`;
  if (control && !control.id && control.tagName) control.id = fid;
  return h('div.field', { class: full ? 'full' : null },
    label ? h('label', { for: fid }, label, required ? h('span.req', '*') : null) : null,
    control,
    hint ? h('div.hint', hint) : null);
}

export function input(attrs = {}) {
  return h('input.input', { type: 'text', ...attrs });
}
export function textarea(attrs = {}) {
  const { value, ...rest } = attrs;
  const el = h('textarea.input', rest);
  if (value != null) el.value = value;
  return el;
}
/** select([{value, label}] | [[value,label]], { value, placeholder, ...attrs }) */
export function select(options, { value, placeholder, ...attrs } = {}) {
  const opts = options.map((o) => (Array.isArray(o) ? { value: o[0], label: o[1] } : o));
  const el = h('select.input', attrs,
    placeholder != null ? h('option', { value: '' }, placeholder) : null,
    opts.map((o) => h('option', { value: o.value ?? '', disabled: o.disabled || null }, o.label)));
  if (value != null) el.value = value;
  return el;
}
export function checkbox(label, { checked, ...attrs } = {}) {
  const cb = h('input', { type: 'checkbox', checked: Boolean(checked), ...attrs });
  return h('label.check', cb, h('span', label));
}

export function searchInput({ value, placeholder, onInput, delay = 300 } = {}) {
  let timer;
  const inp = input({ type: 'search', value: value || '', placeholder: placeholder || t('common.search') });
  inp.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => onInput(inp.value.trim()), delay); });
  return h('div.search', icon('search'), inp);
}

export function formError(err) {
  if (!err) return null;
  const list = err.code === 'validation_error' && Array.isArray(err.details)
    ? h('ul', err.details.map((d) => h('li', d.path ? `${d.path}: ${d.message}` : d.message))) : null;
  return h('div.form-error', { role: 'alert' }, errorText(err), list);
}

/** Wrap an async button handler: disable + spinner while running. */
export async function busy(btn, fn) {
  if (btn.disabled) return undefined;
  btn.disabled = true;
  btn.classList.add('loading-btn');
  try { return await fn(); } finally { btn.disabled = false; btn.classList.remove('loading-btn'); }
}

// ------------------------------------------------------------------ toasts
export function toast(message, kind = 'info', ms = 4200) {
  const box = document.getElementById('toasts');
  const el = h(`div.toast.${kind}`, icon(kind === 'success' ? 'check' : kind === 'error' ? 'alert' : 'info'), h('div', message));
  box.append(el);
  setTimeout(() => el.remove(), ms);
}
export const toastError = (e) => toast(errorText(e), 'error', 6000);

// ------------------------------------------------------------------ modal / drawer
const openLayers = [];
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && openLayers.length) { e.preventDefault(); openLayers[openLayers.length - 1].close(); }
});

/**
 * modal({ title, body, actions: (close) => [buttons], size, onClose }) → { close, el, body }
 */
export function modal({ title, body, actions, size = '', onClose, dismissible = true }) {
  const prevFocus = document.activeElement;
  const bodyEl = h('div.modal-body', body);
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    overlay.remove();
    openLayers.splice(openLayers.indexOf(layer), 1);
    onClose?.();
    prevFocus?.focus?.();
  };
  const foot = h('div.modal-foot');
  const dialog = h(`div.modal${size ? `.${size}` : ''}`, { role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div.modal-head', h('h2', title), dismissible ? h('button.icon-btn', { type: 'button', 'aria-label': t('common.close'), onclick: close }, icon('x')) : null),
    bodyEl, foot);
  const overlay = h('div.overlay', { onmousedown: (e) => { if (dismissible && e.target === overlay) close(); } }, dialog);
  const layer = { close: dismissible ? close : () => {} };
  openLayers.push(layer);
  const setActions = (acts) => mount(foot, acts);
  if (actions) setActions(actions(close));
  else setActions([h('button.btn', { type: 'button', onclick: close }, t('common.close'))]);
  document.body.append(overlay);
  setTimeout(() => (dialog.querySelector('[autofocus], input:not([type=hidden]), select, textarea') || dialog.querySelector('button'))?.focus(), 30);
  return { close, el: dialog, body: bodyEl, setActions };
}

/**
 * formModal({ title, fields: Node, submitLabel, onSubmit: async () => {} })
 * onSubmit throws an ApiError → shown inside the dialog.
 */
export function formModal({ title, body, submitLabel = t('common.save'), submitClass = 'btn-primary', onSubmit, size }) {
  const errBox = h('div');
  const form = h('form.stack', { novalidate: true }, errBox, body, h('button', { type: 'submit', hidden: true, tabindex: -1 }));
  let m;
  const submit = h(`button.btn.${submitClass}`, { type: 'submit' }, submitLabel);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    busy(submit, async () => {
      mount(errBox);
      try {
        const ok = await onSubmit(form);
        if (ok !== false) m.close();
      } catch (err) {
        console.warn(err);
        mount(errBox, formError(err));
        errBox.scrollIntoView({ block: 'nearest' });
      }
    });
  });
  m = modal({
    title, size, body: form,
    actions: (close) => [h('button.btn', { type: 'button', onclick: close }, t('common.cancel')), submit],
  });
  submit.addEventListener('click', (e) => { e.preventDefault(); form.requestSubmit(); });
  m.showError = (err) => mount(errBox, formError(err));
  return m;
}

export function confirmDialog(message, { title = t('common.confirm'), okLabel = t('common.confirm'), danger = false } = {}) {
  return new Promise((resolve) => {
    let result = false;
    modal({
      title, size: 'sm', body: h('p', message), onClose: () => resolve(result),
      actions: (close) => [
        h('button.btn', { type: 'button', onclick: close }, t('common.cancel')),
        h(`button.btn.${danger ? 'btn-danger' : 'btn-primary'}`, { type: 'button', onclick: () => { result = true; close(); } }, okLabel),
      ],
    });
  });
}

export function drawer({ title, sub, body, foot, onClose, head }) {
  const prevFocus = document.activeElement;
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    overlay.remove();
    openLayers.splice(openLayers.indexOf(layer), 1);
    onClose?.();
    prevFocus?.focus?.();
  };
  const headEl = h('div.drawer-head');
  const bodyEl = h('div.drawer-body');
  const footEl = h('div.drawer-foot');
  const panel = h('aside.drawer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, headEl, bodyEl, footEl);
  const overlay = h('div.overlay.drawer-overlay', { onmousedown: (e) => { if (e.target === overlay) close(); } }, panel);
  const layer = { close };
  openLayers.push(layer);
  const api = {
    close, el: panel,
    setHead(titleText, subNode, extra) {
      mount(headEl, h('div.titles', h('h2', titleText), subNode ? h('div.row.mt', { style: { marginTop: '.35rem' } }, subNode) : null), extra || null,
        h('button.icon-btn', { type: 'button', 'aria-label': t('common.close'), onclick: close }, icon('x')));
    },
    setBody(...kids) { mount(bodyEl, kids); },
    setFoot(...kids) { mount(footEl, kids); footEl.style.display = kids.flat().filter(Boolean).length ? '' : 'none'; },
  };
  api.setHead(title, sub || head);
  api.setBody(body || loading());
  api.setFoot(foot || null);
  document.body.append(overlay);
  setTimeout(() => panel.querySelector('button')?.focus(), 30);
  return api;
}

// ------------------------------------------------------------------ misc widgets
export function statCard({ label, value, iconName = 'chart', tone = '', href, sub }) {
  const inner = [h('div.stat-icon', icon(iconName)), h('div', h('div.stat-value', value == null ? '—' : fmtNum(value)), h('div.stat-label', label), sub ? h('div.small.muted', sub) : null)];
  return href ? h(`a.card.stat${tone ? `.tone-${tone}` : ''}`, { href }, inner) : h(`div.card.stat${tone ? `.tone-${tone}` : ''}`, inner);
}

export function progress(pct, { tone } = {}) {
  if (pct == null) return h('span.muted', '—');
  const p = Math.max(0, Math.min(100, Number(pct)));
  const cls = tone || (p >= 80 ? '' : p >= 50 ? 'warning' : 'danger');
  return h('div.progress', h('div.bar-track', h(`div.bar-fill${cls ? `.${cls}` : ''}`, { style: { width: `${p}%` } })), h('span.pct', `${fmtNum(p)}%`));
}

/** Horizontal bar list: [{label, value, tone}] */
export function barList(items, { max } = {}) {
  const m = max ?? Math.max(1, ...items.map((i) => i.value));
  return h('div.bars', items.map((i) => h('div.bar-row',
    h('div', { title: i.label }, i.label),
    h('div.bar-track', h(`div.bar-fill${i.tone ? `.${i.tone}` : ''}`, { style: { width: `${(i.value / m) * 100}%` } })),
    h('div.bar-val', fmtNum(i.value)))));
}

/** A list of attachments; each opens through a temporary signed link. */
export function fileList(files) {
  if (!files?.length) return h('div.muted.small', t('common.no_files'));
  return h('div.files', files.map((f) => h('div.file-item',
    icon('paperclip'),
    h('span.name', { title: f.original_name || f.name }, f.original_name || f.name || f.id),
    f.size_bytes ? h('span.small.muted', fmtBytes(f.size_bytes)) : null,
    h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, () => openFile(f.id).catch(toastError)) }, icon('download'), t('common.open')))));
}

export function fileLink(f) {
  return h('button.file-link', { type: 'button', onclick: () => openFile(f.id).catch(toastError) }, icon('paperclip'), f.original_name || f.name || t('common.file'));
}

/** Show a one-time secret (temporary password) with a copy button. */
export function secretBox(value) {
  const copy = h('button.btn.btn-sm', { type: 'button', onclick: async () => { try { await navigator.clipboard.writeText(value); toast(t('common.copied'), 'success'); } catch { /* ignore */ } } }, icon('copy'), t('common.copy'));
  return h('div.stack-sm', h('div.temp-pass', value), h('div.row', copy, h('span.small.muted', t('users.temp_password_once'))));
}

export function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  const blob = new Blob([mime.startsWith('text/csv') ? '﻿' + text : text], { type: mime });
  const a = h('a', { href: URL.createObjectURL(blob), download: filename });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export function toCsv(rows) {
  return rows.map((r) => r.map((v) => {
    const s = String(v ?? '');
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(',')).join('\n');
}

export function debounce(fn, ms = 300) {
  let tm;
  return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); };
}

/** Today in the browser's local time as YYYY-MM-DD. */
export function today(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
/** <input type=datetime-local> value → ISO string with offset. */
export const localToIso = (v) => (v ? new Date(v).toISOString() : undefined);
export function isoToLocal(v) {
  if (!v) return '';
  const d = new Date(v);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function avatar(name) {
  const initials = String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
  return h('span.avatar', initials);
}
