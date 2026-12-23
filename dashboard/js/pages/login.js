import config from '../../config.js';
import { afterLogin } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { getLang, LANGS, setLang, t } from '../i18n.js';
import { GOOGLE_SIGNUP_KEY, loadGsi } from '../google.js';
import { alertBox, busy, field, formError, input, tabs } from '../ui.js';

export function render(el) {
  document.title = `${t('auth.login')} · ${t('app.name')}`;
  let mode = 'password';
  let notice = null;
  try { notice = sessionStorage.getItem('edu.loginNotice'); sessionStorage.removeItem('edu.loginNotice'); } catch { /* ignore */ }

  const formBox = h('div');
  const tabBox = h('div');
  const googleOn = Boolean(config.googleClientId) && !gsiFailed;

  const langs = () => h('div.lang-switch', Object.entries(LANGS).map(([code, d]) => h('button', {
    type: 'button', class: code === getLang() ? 'on' : null, title: d.name,
    onclick: () => { setLang(code); render(el); },
  }, d.short)));

  function draw() {
    mount(tabBox, tabs([
      { id: 'password', label: t('auth.tab_password'), icon: 'lock' },
      { id: 'otp', label: t('auth.tab_otp'), icon: 'message' },
    ], mode, (m) => { mode = m; draw(); }));
    mount(formBox, mode === 'password' ? passwordForm() : otpForm());
  }

  /** 409 choose_institution: the person has accounts in several institutions. */
  function chooseInstitution(choices, retry) {
    mount(formBox, h('div.stack',
      alertBox('info', t('auth.choose_institution')),
      h('div.inst-choice', choices.map((c) => h('button.btn.btn-lg', {
        type: 'button', onclick: (e) => busy(e.currentTarget, () => retry(c.code)),
      }, icon('building'), h('span.grow', c.name), h('span.small.muted.code', c.code)))),
      h('button.btn.btn-ghost', { type: 'button', onclick: draw }, t('common.back'))));
  }

  function passwordForm() {
    const err = h('div');
    const idIn = input({ name: 'identifier', autocomplete: 'username', required: true, placeholder: 'name@school.edu / +963…', autofocus: true, dir: 'ltr' });
    const pwIn = input({ name: 'password', type: 'password', autocomplete: 'current-password', required: true, dir: 'ltr' });
    // with Google configured, Google is the primary way in and the password button is secondary
    const btn = h(`button.btn.btn-lg.btn-block${googleOn ? '' : '.btn-primary'}`, { type: 'submit' }, t('auth.sign_in'));
    const submit = (institution_code) => busy(btn, async () => {
      mount(err);
      try {
        const s = await api('/auth/login', { method: 'POST', auth: false, body: { identifier: idIn.value.trim(), password: pwIn.value, institution_code } });
        await afterLogin(s);
      } catch (e) {
        if (e.code === 'choose_institution' && Array.isArray(e.details)) chooseInstitution(e.details, (code) => submit(code));
        else mount(err, loginError(e));
      }
    });
    return h('form.stack', { onsubmit: (e) => { e.preventDefault(); if (!idIn.value.trim() || !pwIn.value) { mount(err, formError({ code: 'missing_credentials' })); return; } submit(); } },
      err,
      field(t('auth.identifier'), idIn, { hint: t('auth.identifier_hint') }),
      field(t('auth.password'), pwIn),
      btn);
  }

  function otpForm() {
    const err = h('div');
    const info = h('div');
    const phoneIn = input({ name: 'phone', type: 'tel', autocomplete: 'tel', placeholder: '+963912345678', dir: 'ltr', autofocus: true });
    const codeIn = input({ name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, dir: 'ltr', placeholder: '••••••' });
    const codeField = field(t('auth.otp_code'), codeIn);
    codeField.hidden = true;
    const sendBtn = h('button.btn.btn-lg.btn-block', { type: 'button' }, t('auth.otp_send'));
    const verifyBtn = h('button.btn.btn-primary.btn-lg.btn-block', { type: 'submit', hidden: true }, t('auth.otp_verify'));
    sendBtn.onclick = () => busy(sendBtn, async () => {
      mount(err); mount(info);
      try {
        const r = await api('/auth/otp/request', { method: 'POST', auth: false, body: { phone: phoneIn.value.trim() } });
        codeField.hidden = false; verifyBtn.hidden = false;
        sendBtn.textContent = t('auth.otp_resend');
        mount(info, alertBox('success', t('auth.otp_sent', { minutes: Math.round((r.expires_in_seconds || 300) / 60) }),
          r.dev_code ? h('div', t('auth.otp_dev_code'), ' ', h('span.dev-code.ltr', r.dev_code)) : null));
        codeIn.focus();
      } catch (e) { mount(err, formError(e)); }
    });
    const verify = (institution_code) => busy(verifyBtn, async () => {
      mount(err);
      try {
        const s = await api('/auth/otp/verify', { method: 'POST', auth: false, body: { phone: phoneIn.value.trim(), code: codeIn.value.trim(), institution_code } });
        await afterLogin(s);
      } catch (e) {
        if (e.code === 'choose_institution' && Array.isArray(e.details)) chooseInstitution(e.details, (code) => verify(code));
        else mount(err, loginError(e));
      }
    });
    return h('form.stack', { onsubmit: (e) => { e.preventDefault(); verify(); } },
      err,
      field(t('auth.phone'), phoneIn, { hint: t('auth.phone_hint') }),
      sendBtn, info, codeField, verifyBtn);
  }

  mount(el, h('div.auth-page',
    h('section.auth-hero',
      h('div.row', h('div.brand-logo', icon('school')), h('strong', t('app.name')), h('span.spacer'), langs()),
      h('div',
        h('h1', t('auth.hero_title')),
        h('p', t('auth.hero_text')),
        h('ul', h('li', t('auth.hero_1')), h('li', t('auth.hero_2')), h('li', t('auth.hero_3')), h('li', t('auth.hero_4')))),
      h('div.small', { style: { opacity: 0.7 } }, t('app.footer'))),
    h('section.auth-form-wrap',
      h('div.card.auth-card',
        h('div.card-body.stack',
          h('div.row', h('div', h('h1', t('auth.welcome')), h('div.muted', t('auth.welcome_sub'))), h('span.spacer'), h('div', { class: 'mobile-langs' }, langs())),
          notice ? alertBox('warning', t(`err.${notice}`) === `err.${notice}` ? t('err.session_expired') : t(`err.${notice}`)) : null,
          googleOn ? googleButton(chooseInstitution) : null,
          tabBox,
          formBox,
          h('div.signup-cta', h('span.muted', t('auth.no_account')), h('a.btn.btn-block', { href: 'signup.html' }, icon('plus'), t('auth.create_account'))))))));
  draw();
}


// ------------------------------------------------------------------ optional Google sign-in (Google Identity Services)
let gsiFailed = false; // Google script blocked/offline → the password form becomes primary again

/** Friendly messages for the sign-in errors people actually hit. */
function loginError(e) {
  if (e?.code === 'google_signup_required') {
    // hand the short-lived signup token to the public sign-up page ("who are you?")
    try { sessionStorage.setItem(GOOGLE_SIGNUP_KEY, JSON.stringify({ ...e.details, at: Date.now() })); } catch { /* ignore */ }
    return h('div.auth-notice', { role: 'alert' }, alertBox('info',
      h('strong', t('auth.google_no_account_title')),
      h('div', t('auth.google_no_account_text')),
      e.details?.email ? h('div.small.mt', t('auth.google_account'), ' ', h('span.ltr', e.details.email)) : null,
      h('div.mt', h('a.btn.btn-primary.btn-sm', { href: 'signup.html?google=1' }, icon('user'), t('auth.continue_signup')))));
  }
  if (e?.code === 'account_pending_approval') {
    return h('div.auth-notice', { role: 'alert' }, alertBox('warning', h('strong', t('auth.pending_title')), h('div', t('auth.pending_text'))));
  }
  return formError(e);
}

function googleButton(chooseInstitution) {
  const errBox = h('div');
  const holder = h('div.google-btn', { style: { display: 'flex', justifyContent: 'center', minHeight: '44px' } });
  const divider = h('div.row', h('span.grow', { style: { borderTop: '1px solid var(--border)' } }), h('span.small.muted', t('auth.or_password')), h('span.grow', { style: { borderTop: '1px solid var(--border)' } }));
  const box = h('div.stack-sm.google-box', errBox, holder, h('div.small.muted', { style: { textAlign: 'center' } }, t('auth.google_hint')), divider);
  const send = async (idToken, institution_code) => {
    mount(errBox);
    try {
      const s = await api('/auth/google', { method: 'POST', auth: false, body: { id_token: idToken, institution_code } });
      await afterLogin(s);
    } catch (e) {
      if (e.code === 'choose_institution' && Array.isArray(e.details)) chooseInstitution(e.details, (code) => send(idToken, code));
      else mount(errBox, loginError(e));
    }
  };
  loadGsi().then(() => {
    window.google.accounts.id.initialize({ client_id: config.googleClientId, callback: (resp) => send(resp.credential) });
    window.google.accounts.id.renderButton(holder, { theme: 'filled_blue', size: 'large', shape: 'pill', text: 'signin_with', locale: getLang(), width: 320 });
  }).catch(() => {
    gsiFailed = true;
    box.hidden = true;
    for (const b of document.querySelectorAll('.auth-card form button.btn-lg.btn-block[type=submit]')) b.classList.add('btn-primary');
  });
  return box;
}
