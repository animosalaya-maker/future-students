// Institution audit log (read only), paginated with before_id.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDateTime, t, tv } from '../i18n.js';
import { busy, card, emptyState, field, input, load, pageHead, select, table, toastError } from '../ui.js';

export function auditTable(rows, { showInstitution } = {}) {
  return table([
    { label: t('common.when'), render: (r) => h('span.nowrap.small', fmtDateTime(r.created_at)) },
    showInstitution ? { label: t('plat.institution'), render: (r) => r.institution_name || h('span.muted', t('app.platform_name')) } : null,
    { label: t('audit.actor'), render: (r) => h('div', h('div.cell-title', r.actor_name || '—'), r.actor_roles?.length ? h('div.cell-sub', r.actor_roles.map((x) => tv('role', x)).join('، ')) : null) },
    { label: t('audit.action'), render: (r) => h('span.code', r.action) },
    { label: t('audit.entity'), render: (r) => (r.entity_type ? h('div', h('div.small', r.entity_type), r.entity_id ? h('div.cell-sub.code', r.entity_id) : null) : '—') },
    {
      label: t('audit.details'), render: (r) => (r.details && Object.keys(r.details).length
        ? h('details', h('summary.small', t('audit.show')), h('pre.json', JSON.stringify(r.details, null, 2))) : h('span.muted', '—')),
    },
    { label: 'IP', render: (r) => h('span.code.small', r.ip || '—') },
  ].filter(Boolean), rows, { empty: emptyState(t('audit.empty'), { iconName: 'shield' }) });
}

export async function render(el) {
  document.title = `${t('nav.audit')} · ${t('app.name')}`;
  const f = { actor_id: '', action: '', entity_id: '', from: '', to: '' };
  let rows = [];
  const users = await api('/users').catch(() => []);
  const box = h('div');
  const foot = h('div.table-foot');
  const draw = () => {
    mount(box, auditTable(rows));
    mount(foot, rows.length && rows.length % 200 === 0 ? h('button.btn', { type: 'button', onclick: (e) => busy(e.currentTarget, () => more().catch(toastError)) }, t('common.load_more')) : h('span.small.muted', t('audit.count', { n: rows.length })));
  };
  const more = async () => { const r = await api('/audit', { query: { ...f, before_id: rows[rows.length - 1]?.id } }); rows = rows.concat(r); draw(); if (r.length < 200) mount(foot, h('span.small.muted', t('audit.end'))); };
  const reload = () => load(box, async () => { rows = await api('/audit', { query: f }); draw(); });
  const actor = select(users.map((u) => [u.id, u.full_name]), { placeholder: t('audit.all_actors') });
  const action = input({ placeholder: 'absence_request.', dir: 'ltr', list: 'audit-actions' });
  const entity = input({ dir: 'ltr', placeholder: 'UUID' });
  const from = input({ type: 'date' }); const to = input({ type: 'date' });
  const apply = () => { Object.assign(f, { actor_id: actor.value, action: action.value.trim(), entity_id: entity.value.trim(), from: from.value, to: to.value }); reload(); };
  for (const x of [actor, from, to]) x.onchange = apply;
  for (const x of [action, entity]) x.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
  const actions = ['auth.', 'user.', 'absence_request.', 'attendance.', 'assignment.', 'exam.', 'grade', 'timetable.', 'file.sensitive_accessed', 'institution.', 'message'];
  mount(el,
    pageHead(t('nav.audit'), { sub: t('audit.sub') }),
    card(h('div.filters',
      field(t('audit.actor'), actor), field(t('audit.action_prefix'), action), field(t('audit.entity_id'), entity),
      field(t('common.from'), from), field(t('common.to'), to),
      h('button.btn', { type: 'button', onclick: apply }, icon('search'), t('common.apply')),
      h('datalist#audit-actions', actions.map((a) => h('option', { value: a })))),
    box, foot));
  await reload();
}
