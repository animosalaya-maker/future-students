// Announcements, direct messages, moderation queue.
import { refreshBadges } from '../app.js';
import { api, uploadFiles } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDateTime, fmtRelative, t, tv } from '../i18n.js';
import { can, isAdmin, isTeacher, isUniversity, lookups, myId, hasRole } from '../state.js';
import {
  alertBox, avatar, badge, busy, card, confirmDialog, emptyState, errorState, field, fileLink, formModal, input,
  load, loading, pageHead, select, statusBadge, table, tabs, textarea, toast, toastError,
} from '../ui.js';
import { filePicker } from './homework.js';

const AUDIENCE = ['student', 'parent', 'teacher', 'professor', 'staff', 'supervisor', 'vice_principal'];

// ------------------------------------------------------------------ announcements
export async function announcements(el) {
  document.title = `${t('nav.announcements')} · ${t('app.name')}`;
  const canCreate = can('announcements.create');
  const box = card();
  const reload = () => load(box, async () => {
    const rows = await api('/announcements');
    if (!rows.length) return emptyState(t('ann.empty'), { iconName: 'megaphone' });
    return rows.map((a) => h('article.ann',
      h('div.row', h('h3.grow', a.title),
        (a.author_user_id === myId() || isAdmin()) ? h('button.btn.btn-sm.btn-ghost', { type: 'button', title: t('common.delete'), onclick: async () => { if (await confirmDialog(t('ann.delete_confirm'), { danger: true, okLabel: t('common.delete') })) { try { await api(`/announcements/${a.id}`, { method: 'DELETE' }); reload(); } catch (e) { toastError(e); } } } }, icon('trash')) : null),
      h('div.ann-meta',
        badge(tv('ann_scope', a.scope), a.scope === 'institution' ? 'primary' : 'info'),
        a.section_name ? badge(a.section_name, 'outline plain') : null,
        (a.audience || []).length ? h('span.chips', a.audience.map((r) => badge(tv('role', r), 'outline plain'))) : badge(t('ann.everyone'), 'outline plain'),
        h('span', `${a.author_name} · ${fmtDateTime(a.created_at)}`)),
      h('div.pre', a.body),
      a.attachments?.length ? h('div.row', a.attachments.map((f) => fileLink(f))) : null));
  });
  const create = async () => {
    const staffWide = isAdmin() || hasRole('staff');
    const sections = await lookups.sections();
    const departments = isUniversity() ? await lookups.departments().catch(() => []) : [];
    const scopes = staffWide ? ['institution', 'section', ...(isUniversity() ? ['department'] : [])] : ['section'];
    const scope = select(scopes.map((s) => [s, tv('ann_scope', s)]), { value: scopes[0] });
    const sec = select(sections.map((s) => [s.id, s.display_name]), { placeholder: t('common.choose') });
    const dep = select(departments.map((d) => [d.id, d.name]), { placeholder: t('common.choose') });
    const secF = field(t('common.section'), sec, { required: true });
    const depF = field(t('common.department'), dep, { required: true });
    const sync = () => { secF.hidden = scope.value !== 'section'; depF.hidden = scope.value !== 'department'; };
    scope.onchange = sync; sync();
    const aud = AUDIENCE.filter((r) => (isUniversity() ? r !== 'teacher' : r !== 'professor')).map((r) => ({ r, cb: h('input', { type: 'checkbox' }) }));
    const title = input({ maxlength: 200 });
    const body = textarea({ rows: 5 });
    const files = filePicker();
    formModal({
      title: t('ann.create'), size: 'lg', submitLabel: t('ann.publish'),
      body: [
        h('div.form-grid', field(t('ann.scope'), scope), secF, depF,
          field(t('ann.audience'), h('div.switch-list', aud.map(({ r, cb }) => h('label.check', cb, h('span', tv('role', r))))), { full: true, hint: t('ann.audience_hint') }),
          field(t('ann.title'), title, { required: true, full: true }), field(t('ann.body'), body, { required: true, full: true }),
          field(t('hw.attachments'), files.el, { full: true })),
        !staffWide && isTeacher() ? alertBox('info', t('ann.teacher_hint')) : null,
      ],
      onSubmit: async () => {
        if (title.value.trim().length < 2 || !body.value.trim()) throw { code: 'required_fields' };
        const file_ids = await files.upload();
        await api('/announcements', {
          method: 'POST',
          body: {
            scope: scope.value, section_id: scope.value === 'section' ? sec.value || undefined : undefined, department_id: scope.value === 'department' ? dep.value || undefined : undefined,
            audience: aud.filter((x) => x.cb.checked).map((x) => x.r), title: title.value.trim(), body: body.value.trim(), file_ids: file_ids.length ? file_ids : undefined,
          },
        });
        toast(t('ann.published'), 'success');
        reload();
      },
    });
  };
  mount(el, pageHead(t('nav.announcements'), { sub: t('ann.sub'), actions: canCreate ? h('button.btn.btn-primary', { type: 'button', onclick: () => create().catch(toastError) }, icon('plus'), t('ann.create')) : null }), box);
  await reload();
}

// ------------------------------------------------------------------ messages
export async function messages(el, ctx) {
  document.title = `${t('nav.messages')} · ${t('app.name')}`;
  let activeId = ctx.params.userId || null;
  let activeName = '';
  let conversations = [];
  const listEl = h('div.chat-list');
  const threadEl = h('div.chat-thread');

  const drawList = () => {
    mount(listEl, conversations.length ? conversations.map((c) => h('button.chat-item', {
      type: 'button', class: c.user_id === activeId ? 'active' : null,
      onclick: () => { location.hash = `#/messages/${c.user_id}`; },
    }, avatar(c.full_name), h('div.grow', { style: { minWidth: 0 } },
      h('div.row', h('span.ci-name.grow', c.full_name), h('span.small.muted', fmtRelative(c.last_at))),
      h('div.row', h('span.ci-last.grow', c.last_body), c.unread ? badge(String(c.unread), 'danger plain') : null)))) : emptyState(t('msg.no_conversations'), { iconName: 'message' }));
  };
  const loadList = async () => {
    try { conversations = await api('/messages/conversations'); drawList(); } catch (e) { mount(listEl, errorState(e, loadList)); }
  };

  const openThread = async (userId, silent) => {
    activeId = userId;
    if (!userId) { mount(threadEl, emptyState(t('msg.pick'), { iconName: 'message', text: t('msg.rules') })); return; }
    if (!silent) mount(threadEl, loading());
    let msgs;
    try { msgs = await api(`/messages/with/${userId}`); } catch (e) { mount(threadEl, errorState(e)); return; }
    const conv = conversations.find((c) => c.user_id === userId);
    activeName = conv?.full_name || activeName || '';
    const box = h('div.chat-msgs', msgs.length ? msgs.map((m) => h('div.msg', { class: m.sender_user_id === myId() ? 'mine' : null },
      m.body,
      m.file_id ? h('div', fileLink({ id: m.file_id, name: t('common.file') })) : null,
      h('div.msg-meta', fmtDateTime(m.created_at),
        m.sender_user_id !== myId() ? h('button', { type: 'button', onclick: () => reportMessage(m) }, t('msg.report')) : null))) : emptyState(t('msg.start'), { iconName: 'message' }));
    const ta = textarea({ rows: 1, placeholder: t('msg.type'), maxlength: 5000 });
    const send = h('button.btn.btn-primary', { type: 'button' }, icon('send', 'flip-rtl'), t('msg.send'));
    const doSend = () => busy(send, async () => {
      const body = ta.value.trim();
      if (!body) return;
      try {
        await api('/messages', { method: 'POST', body: { recipient_user_id: userId, body } });
        ta.value = '';
        await loadList();
        await openThread(userId, true);
      } catch (e) { toastError(e); }
    });
    send.onclick = doSend;
    ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doSend(); } });
    mount(threadEl,
      h('div.card-head', avatar(activeName), h('h3', activeName || '…')),
      box,
      can('messages.send') ? h('div.chat-compose', ta, send) : h('div.card-body.small.muted', t('msg.cannot_send')));
    box.scrollTop = box.scrollHeight;
    if (conv?.unread) { conv.unread = 0; drawList(); refreshBadges(); }
    if (!silent) ta.focus();
  };

  const reportMessage = (m) => {
    const reason = textarea({ rows: 3 });
    formModal({
      title: t('msg.report_title'), submitLabel: t('msg.report'), submitClass: 'btn-danger',
      body: [h('div.quote', m.body), field(t('msg.report_reason'), reason, { required: true })],
      onSubmit: async () => { await api(`/messages/${m.id}/report`, { method: 'POST', body: { reason: reason.value.trim() } }); toast(t('msg.reported'), 'success'); },
    });
  };

  const newMessage = async () => {
    const contacts = await api('/messages/contacts');
    const sel = select(contacts.map((c) => [c.id, `${c.full_name} — ${c.roles.map((r) => tv('role', r)).join('، ')}`]), { placeholder: t('common.choose') });
    const body = textarea({ rows: 4 });
    formModal({
      title: t('msg.new'), submitLabel: t('msg.send'),
      body: [field(t('msg.to'), sel, { required: true, hint: t('msg.rules') }), field(t('msg.body'), body, { required: true })],
      onSubmit: async () => {
        if (!sel.value || !body.value.trim()) throw { code: 'required_fields' };
        await api('/messages', { method: 'POST', body: { recipient_user_id: sel.value, body: body.value.trim() } });
        activeName = contacts.find((c) => c.id === sel.value)?.full_name || '';
        await loadList();
        location.hash = `#/messages/${sel.value}`;
      },
    });
  };

  mount(el,
    pageHead(t('nav.messages'), { sub: t('msg.sub'), actions: can('messages.send') ? h('button.btn.btn-primary', { type: 'button', onclick: () => newMessage().catch(toastError) }, icon('plus'), t('msg.new')) : null }),
    h('div.card.chat', listEl, threadEl));
  mount(listEl, loading());
  await loadList();
  await openThread(activeId);
  const timer = setInterval(() => { if (document.visibilityState === 'visible') { loadList(); if (activeId) openThread(activeId, true); } }, 20_000);
  ctx.onLeave(() => clearInterval(timer));
}

// ------------------------------------------------------------------ moderation
export async function moderation(el) {
  document.title = `${t('nav.moderation')} · ${t('app.name')}`;
  let status = 'open';
  const tabBox = h('div');
  const box = h('div');
  const reload = () => load(box, async () => {
    const rows = await api('/messages/reports', { query: { status: status === 'all' ? undefined : status } });
    return table([
      { label: t('mod.message'), render: (r) => h('div', { style: { maxWidth: '420px' } }, h('div.quote', r.body), h('div.cell-sub', fmtDateTime(r.message_at))) },
      { label: t('mod.sender'), render: (r) => h('a', { href: `#/users/${r.sender_user_id}` }, r.sender_name) },
      { label: t('mod.reporter'), render: (r) => r.reporter_name },
      { label: t('mod.reason'), render: (r) => r.reason },
      { label: t('users.status'), render: (r) => statusBadge(r.status, 'mod_status') },
      {
        label: '', class: 'actions', render: (r) => (r.status === 'open' ? h('div.stack-sm',
          h('button.btn.btn-sm', { type: 'button', onclick: () => resolve(r, 'dismiss') }, t('mod.dismiss')),
          h('button.btn.btn-sm.btn-warning', { type: 'button', onclick: () => resolve(r, 'hide_message') }, t('mod.hide')),
          h('button.btn.btn-sm.btn-danger', { type: 'button', onclick: () => resolve(r, 'hide_and_suspend_sender') }, t('mod.hide_suspend'))) : null),
      },
    ], rows, { empty: emptyState(status === 'open' ? t('mod.empty_open') : t('common.empty'), { iconName: 'flag' }) });
  });
  const resolve = async (r, action) => {
    if (!(await confirmDialog(t(`mod.confirm_${action}`, { name: r.sender_name }), { danger: action !== 'dismiss' }))) return;
    try { await api(`/messages/reports/${r.id}/resolve`, { method: 'POST', body: { action } }); toast(t('common.saved'), 'success'); refreshBadges(); reload(); } catch (e) { toastError(e); }
  };
  const drawTabs = () => mount(tabBox, tabs([{ id: 'open', label: tv('mod_status', 'open') }, { id: 'actioned', label: tv('mod_status', 'actioned') }, { id: 'dismissed', label: tv('mod_status', 'dismissed') }, { id: 'all', label: t('common.all') }], status, (id) => { status = id; drawTabs(); reload(); }));
  drawTabs();
  mount(el, pageHead(t('nav.moderation'), { sub: t('mod.sub') }), card(tabBox, box));
  await reload();
}
