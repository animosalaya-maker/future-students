import { changeLang, go, logout } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDateTime, getLang, LANGS, t, tv } from '../i18n.js';
import { state } from '../state.js';
import { alertBox, busy, card, cardHead, field, formError, input, pageHead, roleBadges, toast } from '../ui.js';

const NOTIF_TYPES = ['assignment_created', 'assignment_due_soon', 'submission_received', 'timetable_changed', 'announcement',
  'absence_request_submitted', 'absence_request_decided', 'absence_approved_info', 'exam_scheduled', 'exam_needs_grading', 'message', 'registration_pending', 'message_reported'];

export async function render(el) {
  document.title = `${t('account.title')} · ${t('app.name')}`;
  const me = state.me;
  const mandatory = new Set(me.institution?.mandatory_notification_types || []);
  const prefs = { ...(me.notification_prefs || {}) };
  const prefBox = h('div.switch-list', NOTIF_TYPES.map((type) => {
    const cb = h('input', { type: 'checkbox', checked: prefs[type] !== false, disabled: mandatory.has(type) });
    cb.onchange = async () => {
      try {
        await api('/me', { method: 'PATCH', body: { notification_prefs: { [type]: cb.checked } } });
        prefs[type] = cb.checked; me.notification_prefs = prefs; toast(t('common.saved'), 'success');
      } catch (e) { cb.checked = !cb.checked; toast(formError(e).textContent, 'error'); }
    };
    return h('label.check', cb, h('span', tv('notif_type', type)), mandatory.has(type) ? h('span.small.muted', `(${t('account.mandatory')})`) : null);
  }));
  mount(el,
    pageHead(t('account.title')),
    h('div.grid.grid-2',
      card(cardHead(t('account.profile')), h('div.card-body', h('dl.dl',
        h('dt', t('users.full_name')), h('dd', me.full_name),
        h('dt', t('users.email')), h('dd', h('span.ltr', me.email || '—')),
        h('dt', t('users.phone')), h('dd', h('span.ltr', me.phone || '—')),
        h('dt', t('users.roles')), h('dd', roleBadges(me.roles)),
        h('dt', t('account.institution')), h('dd', me.institution?.name || t('app.platform_name'))))),
      card(cardHead(t('account.language')), h('div.card-body.stack',
        h('div.lang-switch', Object.entries(LANGS).map(([code, d]) => h('button', { type: 'button', class: code === getLang() ? 'on' : null, onclick: () => changeLang(code) }, d.name))),
        h('div.row', h('a.btn', { href: '#/change-password' }, icon('key'), t('account.change_password')),
          h('button.btn', { type: 'button', onclick: async () => { await api('/auth/logout-all', { method: 'POST' }).catch(() => {}); logout(); } }, icon('logout'), t('account.logout_all')))))),
    me.institution ? card(cardHead(t('account.notifications')), h('div.card-body.stack', h('div.muted.small', t('account.notifications_hint')), prefBox)) : null);
  el.lastChild?.classList?.add('mt');
}

export function changePassword(el) {
  document.title = `${t('account.change_password')} · ${t('app.name')}`;
  const forced = state.me?.must_change_password;
  const err = h('div');
  const cur = input({ type: 'password', autocomplete: 'current-password', dir: 'ltr' });
  const nw = input({ type: 'password', autocomplete: 'new-password', dir: 'ltr', minlength: 8 });
  const nw2 = input({ type: 'password', autocomplete: 'new-password', dir: 'ltr' });
  const btn = h('button.btn.btn-primary.btn-lg.btn-block', { type: 'submit' }, t('account.change_password'));
  const form = h('form.stack', {
    onsubmit: (e) => {
      e.preventDefault();
      mount(err);
      if (nw.value !== nw2.value) { mount(err, formError({ code: 'password_mismatch' })); return; }
      if (nw.value.length < 8 || !/[a-z]/i.test(nw.value) || !/\d/.test(nw.value)) { mount(err, formError({ code: 'weak_password' })); return; }
      busy(btn, async () => {
        try {
          await api('/auth/change-password', { method: 'POST', body: { current_password: cur.value, new_password: nw.value } });
          state.me.must_change_password = false;
          toast(t('account.password_changed'), 'success');
          go('');
        } catch (e2) { mount(err, formError(e2)); }
      });
    },
  },
  forced ? alertBox('warning', t('account.must_change')) : null,
  err,
  field(t('account.current_password'), cur, { hint: forced ? t('account.current_hint') : null }),
  field(t('account.new_password'), nw, { hint: t('account.password_rules') }),
  field(t('account.confirm_password'), nw2),
  btn,
  h('div.row', forced ? h('button.btn.btn-ghost', { type: 'button', onclick: logout }, icon('logout'), t('auth.logout')) : h('a.btn.btn-ghost', { href: '#/' }, t('common.back'))));
  mount(el, h('div.auth-form-wrap', { style: { minHeight: '100vh' } },
    h('div.card.auth-card', h('div.card-body.stack', h('h1', t('account.change_password')), h('div.muted', state.me?.full_name || ''), form))));
}
export { fmtDateTime };
