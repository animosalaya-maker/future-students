// Public sign-up (no login): "who are you?" → institution → personal details + proof → phone/password
// (or Google) → upload proof documents → "your request is under review".
// Everything from the server is inserted as text through h(); nothing goes through innerHTML.
import config from '../config.js';
import { api, ApiError } from './api.js';
import { h, icon, mount } from './dom.js';
import { GOOGLE_SIGNUP_KEY, loadGsi } from './google.js';
import { errorText, fmtBytes, fmtDateTime, fmtNum, getLang, has, initLang, LANGS, setLang, t, tv } from './i18n.js';
import { alertBox, badge, busy, debounce, field, input, loading, select, textarea } from './ui.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const STORE = 'edu.signup';
const PROOF_TTL_MS = 2 * 60 * 60 * 1000; // proof_upload_token lifetime
const GOOGLE_TTL_MS = 30 * 60 * 1000;    // Google signup_token lifetime
const MAX_FILE = 10 * 1024 * 1024;
const MAX_DOCS = 10;
const OK_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'];

const ROLES = [
  { id: 'principal', icon: 'building' },
  { id: 'teacher', icon: 'book' },
  { id: 'student', icon: 'school' },
  { id: 'parent', icon: 'users' },
  { id: 'staff', icon: 'clipboard' },
];
/** Typed proof fields asked from each role (body field `proof`). */
const PROOF_FIELDS = {
  principal: ['national_id', 'job_title'],
  teacher: ['national_id', 'employee_no', 'job_title'],
  staff: ['national_id', 'employee_no', 'job_title'],
  student: ['national_id'],
  parent: ['national_id'],
};
/** Suggested proof documents per role; "other" is always offered too. */
const PROOF_KINDS = {
  principal: ['license', 'id_card'],
  teacher: ['certificate', 'appointment_letter', 'id_card'],
  student: ['student_card'],
  parent: ['family_book', 'id_card'],
  staff: ['appointment_letter', 'id_card'],
};
const STEPS = ['who', 'inst', 'person', 'account', 'proof'];

const blank = () => ({
  step: 'who',
  role: null,
  inst: null,
  newInst: { name: '', type: 'school', country: '', city: '', phone: '', address: '', license_no: '' },
  person: { full_name: '', email: '', national_id: '', employee_no: '', job_title: '', note: '', student_no: '' },
  children: [{ student_no: '', date_of_birth: '', relation: 'father' }],
  prefix: '+963',
  local: '',
  google: null,
  result: null,
  uploads: [],
});

// passwords and codes are kept in memory only, never in sessionStorage
const secret = { otp: '', password: '', confirm: '', sentTo: null, cooldownUntil: 0 };
let S = restore();

function restore() {
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch { /* ignore */ }
  if (!s || typeof s !== 'object' || !s.step) s = blank();
  s = { ...blank(), ...s };
  // arriving from the login page after "Sign in with Google" found no account
  if (params.get('google')) {
    let g = null;
    try { g = JSON.parse(sessionStorage.getItem(GOOGLE_SIGNUP_KEY) || 'null'); sessionStorage.removeItem(GOOGLE_SIGNUP_KEY); } catch { /* ignore */ }
    if (g?.signup_token) {
      s = blank();
      s.google = { signup_token: g.signup_token, email: g.email || '', full_name: g.full_name || '', at: g.at || Date.now() };
      s.person.full_name = g.full_name || '';
    }
    history.replaceState(null, '', location.pathname);
  }
  if (s.google && Date.now() - (s.google.at || 0) > GOOGLE_TTL_MS && !s.result) s.google = null;
  return s;
}
function save() { try { sessionStorage.setItem(STORE, JSON.stringify(S)); } catch { /* ignore */ } }
function go(step) { S.step = step; save(); draw(); window.scrollTo({ top: 0 }); }
function restart() { S = blank(); Object.assign(secret, { otp: '', password: '', confirm: '', sentTo: null }); go('who'); }
const proofExpiresAt = () => (S.result ? S.result.at + PROOF_TTL_MS : 0);
const proofOpen = () => Boolean(S.result?.proof_upload_token) && Date.now() < proofExpiresAt();

// ------------------------------------------------------------------ helpers
/** Friendly message for an API error, with sign-up specific wording first. */
function errText(e) {
  if (e?.code && has(`su.err.${e.code}`)) return t(`su.err.${e.code}`);
  return errorText(e);
}
const FIELD_LABELS = {
  phone: 'su.phone', otp_code: 'su.code', password: 'su.password', email: 'su.email', full_name: 'su.full_name',
  student_no: 'su.student_no', children: 'su.children', new_institution: 'su.new_inst', proof: 'su.proof_title', institution_code: 'su.step.inst',
};
function errorBox(e, extra) {
  const list = e?.code === 'validation_error' && Array.isArray(e.details)
    ? h('ul.small', [...new Set(e.details.map((d) => String(d.path || '').split('.')[0]))].map((p) => h('li', FIELD_LABELS[p] ? t(FIELD_LABELS[p]) : p || '—')))
    : null;
  return alertBox('danger', h('div', errText(e)), list, extra || null);
}

function bound(obj, key, attrs = {}) {
  const el = input({ value: obj[key] ?? '', ...attrs });
  el.addEventListener('input', () => { obj[key] = el.value; el.classList.remove('invalid'); save(); });
  return el;
}
function boundText(obj, key, attrs = {}) {
  const el = textarea({ value: obj[key] ?? '', ...attrs });
  el.addEventListener('input', () => { obj[key] = el.value; save(); });
  return el;
}
function boundSelect(obj, key, options, attrs = {}) {
  const el = select(options, { value: obj[key], ...attrs });
  el.addEventListener('change', () => { obj[key] = el.value; save(); });
  return el;
}
const mark = (el, bad) => { el.classList.toggle('invalid', Boolean(bad)); return Boolean(bad); };
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Phone in E.164 from the prefix helper (+963 by default) and the typed number. */
function e164() {
  let v = String(S.local || '').replace(/[\s\-().]/g, '');
  if (v.startsWith('00')) v = `+${v.slice(2)}`;
  if (v.startsWith('+')) return v;
  let p = String(S.prefix || '').replace(/[^\d+]/g, '');
  if (!p.startsWith('+')) p = `+${p}`;
  return v ? p + v.replace(/^0+/, '') : '';
}
function phoneOk(p) {
  if (!/^\+[1-9]\d{7,14}$/.test(p)) return false;
  if (p.startsWith('+963')) return /^\+9639\d{8}$/.test(p); // Syrian mobiles: +963 9XX XXX XXX
  return true;
}
function pwChecks(pw) {
  return { len: pw.length >= 8, letter: /\p{L}/u.test(pw), digit: /\d/.test(pw) };
}
function pwScore(pw) {
  const c = pwChecks(pw);
  if (!pw) return 0;
  if (!(c.len && c.letter && c.digit)) return 1;
  let s = 2;
  if (pw.length >= 12) s++;
  if (/[^\p{L}\d]/u.test(pw) || (/[a-z]/.test(pw) && /[A-Z]/.test(pw))) s++;
  return Math.min(s, 3);
}

// ------------------------------------------------------------------ page frame
function langSwitch() {
  return h('div.lang-switch', Object.entries(LANGS).map(([c, d]) => h('button', { type: 'button', class: c === getLang() ? 'on' : null, title: d.name, onclick: () => { setLang(c); draw(); } }, d.short)));
}

function stepsBar() {
  const cur = STEPS.indexOf(S.step);
  if (cur < 0) return null;
  return h('ol.su-steps', { 'aria-label': t('su.progress') }, STEPS.map((s, i) => h('li', {
    class: i < cur ? 'done' : i === cur ? 'on' : null, 'aria-current': i === cur ? 'step' : null,
  }, h('span.su-dot', i < cur ? icon('check') : fmtNum(i + 1)), h('span.su-step-label', t(`su.step.${s}`)))));
}

function shell(...kids) {
  return h('div.apply-page.su-page',
    h('header.apply-top',
      h('a.brand-logo', { href: './', 'aria-label': t('app.name') }, icon('school')),
      h('div.grow', h('div.apply-brand', t('app.name')), h('div.small.muted', t('su.tagline'))),
      langSwitch()),
    stepsBar(),
    h('main.apply-main', kids),
    h('footer.apply-foot.small.muted', t('su.have_account'), ' ', h('a', { href: './#/login' }, t('su.login')), ' · ', t('su.privacy')));
}

function nav(backStep, nextBtn) {
  return h('div.su-nav',
    backStep ? h('button.btn.btn-lg', { type: 'button', onclick: () => go(backStep) }, icon('back', 'flip-rtl'), t('common.back')) : h('span'),
    nextBtn || null);
}
const nextButton = (label = t('su.next')) => h('button.btn.btn-primary.btn-lg', { type: 'submit' }, label, icon('chevron', 'flip-rtl'));

function draw() {
  document.title = `${t('su.title')} · ${t('app.name')}`;
  if (S.step !== 'who' && !S.role) S.step = 'who';
  if (['person', 'account'].includes(S.step) && S.role !== 'principal' && !S.inst) S.step = 'inst';
  if (S.step === 'proof' && !S.result) S.step = 'account';
  if (S.step === 'done' && !S.result) S.step = 'who';
  ({ who: drawWho, inst: drawInst, person: drawPerson, account: drawAccount, proof: drawProof, done: drawDone }[S.step] || drawWho)();
}

// ------------------------------------------------------------------ 1. who are you?
function drawWho() {
  const pick = (r) => {
    if (S.role !== r) {
      // a principal applies for a NEW institution; everybody else joins an existing one
      if (r === 'principal' || S.role === 'principal') S.inst = null;
      S.role = r;
    }
    go('inst');
  };
  mount(app, shell(h('div.card.card-pad.stack',
    h('div', h('h1', t('su.who_title')), h('p.muted', t('su.who_text'))),
    S.google ? alertBox('info', t('su.google_connected', { email: S.google.email })) : null,
    h('div.su-roles', ROLES.map((r) => h('button.su-role', {
      type: 'button', class: S.role === r.id ? 'on' : null, dataset: { role: r.id }, onclick: () => pick(r.id),
    },
    h('span.su-role-icon', icon(r.icon)),
    h('span.su-role-text', h('strong', t(`su.role.${r.id}`)), h('span.small.muted', t(`su.role.${r.id}_hint`))),
    icon('chevron', 'flip-rtl su-role-go')))),
    h('div.small.muted', icon('info'), ' ', t('su.who_note')))));
}

// ------------------------------------------------------------------ 2. institution
function drawInst() {
  if (S.role === 'principal') { drawNewInst(); return; }
  const results = h('div.su-inst-list', { role: 'list' });
  let ctrl = null;
  const instItem = (i) => h('button.su-inst', {
    type: 'button', role: 'listitem', class: S.inst?.code === i.code ? 'on' : null,
    onclick: () => { S.inst = { code: i.code, name: i.name, type: i.type, city: i.city, country: i.country }; go('person'); },
  },
  h('span.su-inst-icon', icon(i.type === 'university' ? 'building' : 'school')),
  h('span.grow', h('strong', i.name), h('span.small.muted', [i.city, i.country].filter(Boolean).join('، ') || '—')),
  badge(tv('inst_type', i.type), i.type === 'university' ? 'violet plain' : 'info plain'));
  const search = debounce(async (q) => {
    ctrl?.abort();
    if (q.length < 2) { mount(results, h('div.small.muted', t('su.inst_type_more'))); return; }
    ctrl = new AbortController();
    mount(results, loading(t('su.searching')));
    try {
      const rows = await api('/auth/institutions', { auth: false, query: { q }, signal: ctrl.signal });
      mount(results, rows.length ? rows.map(instItem) : alertBox('info', t('su.inst_none', { q })));
    } catch (e) {
      if (e?.name !== 'AbortError') mount(results, errorBox(e));
    }
  }, 300);
  const q = input({ type: 'search', placeholder: t('su.inst_search_ph'), autocomplete: 'off', autofocus: true, 'aria-label': t('su.inst_search') });
  q.addEventListener('input', () => search(q.value.trim()));
  const preset = params.get('code') || '';
  mount(app, shell(h('div.card.card-pad.stack',
    h('div', h('h1', t(`su.inst_title.${S.role}`)), h('p.muted', t('su.inst_text'))),
    S.inst ? h('div.su-selected', h('div.small.muted', t('su.inst_selected')), instItem(S.inst)) : null,
    h('div.search.su-search', icon('search'), q),
    results,
    alertBox('info', t('su.inst_missing')),
    nav('who', S.inst ? h('button.btn.btn-primary.btn-lg', { type: 'button', onclick: () => go('person') }, t('su.next'), icon('chevron', 'flip-rtl')) : null))));
  if (preset && !S.inst) { q.value = preset; search(preset); } else mount(results, h('div.small.muted', t('su.inst_type_more')));
}

function drawNewInst() {
  const n = S.newInst;
  const err = h('div');
  const name = bound(n, 'name', { required: true, maxlength: 200, autocomplete: 'organization', autofocus: true });
  const type = boundSelect(n, 'type', [['school', tv('inst_type', 'school')], ['university', tv('inst_type', 'university')]]);
  const country = bound(n, 'country', { maxlength: 80, placeholder: t('su.country_ph'), autocomplete: 'country-name' });
  const city = bound(n, 'city', { maxlength: 80 });
  const phone = bound(n, 'phone', { type: 'tel', dir: 'ltr', maxlength: 30, placeholder: '+963 11 123 4567' });
  const address = bound(n, 'address', { maxlength: 300 });
  const lic = bound(n, 'license_no', { maxlength: 100, dir: 'auto' });
  const form = h('form.card.card-pad.stack', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      const bad = [mark(name, n.name.trim().length < 3), mark(phone, n.phone && !/^[+\d][\d\s-]{5,29}$/.test(n.phone.trim()))].some(Boolean);
      if (bad) { mount(err, alertBox('danger', t('su.fix_fields'))); return; }
      go('person');
    },
  },
  h('div', h('h1', t('su.new_inst')), h('p.muted', t('su.new_inst_text'))),
  err,
  h('div.form-grid',
    field(t('su.inst_name'), name, { required: true, full: true }),
    field(t('su.inst_type'), type, { required: true }),
    field(t('su.license_no'), lic, { hint: t('su.license_hint') }),
    field(t('su.country'), country),
    field(t('su.city'), city),
    field(t('su.inst_phone'), phone),
    field(t('su.address'), address)),
  alertBox('info', t('su.new_inst_review')),
  nav('who', nextButton()));
  mount(app, shell(form));
}

// ------------------------------------------------------------------ 3. personal details + proof
function drawPerson() {
  const p = S.person;
  const err = h('div');
  const name = bound(p, 'full_name', { required: true, maxlength: 150, autocomplete: 'name', autofocus: true });
  const email = bound(p, 'email', { type: 'email', dir: 'ltr', maxlength: 200, autocomplete: 'email', placeholder: 'name@example.com' });
  const proofInputs = {};
  for (const k of PROOF_FIELDS[S.role]) proofInputs[k] = bound(p, k, { maxlength: k === 'job_title' ? 100 : 50, dir: k === 'job_title' ? null : 'auto' });
  const note = boundText(p, 'note', { rows: 3, maxlength: 1000, placeholder: t(`su.note_ph.${S.role}`) });
  const studentNo = S.role === 'student' ? bound(p, 'student_no', { maxlength: 50, dir: 'ltr' }) : null;

  // parent: children to link (student number + date of birth must both match the school's records)
  const kidsBox = h('div.stack-sm');
  const kidRows = [];
  const drawKids = () => {
    kidRows.length = 0;
    mount(kidsBox, S.children.map((c, idx) => {
      const no = bound(c, 'student_no', { maxlength: 50, dir: 'ltr', placeholder: 'S-1002', 'aria-label': t('su.child_no') });
      const dob = bound(c, 'date_of_birth', { type: 'date', max: new Date().toISOString().slice(0, 10), 'aria-label': t('su.child_dob') });
      dob.addEventListener('change', () => { c.date_of_birth = dob.value; save(); });
      const rel = boundSelect(c, 'relation', [['father', tv('rel', 'father')], ['mother', tv('rel', 'mother')], ['guardian', tv('rel', 'guardian')]], { 'aria-label': t('su.child_rel') });
      kidRows.push({ c, no, dob });
      return h('div.su-child',
        h('div.su-child-n', fmtNum(idx + 1)),
        field(t('su.child_no'), no), field(t('su.child_dob'), dob), field(t('su.child_rel'), rel),
        h('button.icon-btn', { type: 'button', 'aria-label': t('common.delete'), title: t('common.delete'), onclick: () => { S.children.splice(idx, 1); save(); drawKids(); } }, icon('trash')));
    }), S.children.length < 10 ? h('button.btn.btn-sm', { type: 'button', onclick: () => { S.children.push({ student_no: '', date_of_birth: '', relation: 'father' }); save(); drawKids(); } }, icon('plus'), t('su.add_child')) : null);
  };
  if (S.role === 'parent') drawKids();

  const form = h('form.card.card-pad.stack', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      mount(err);
      let bad = [mark(name, p.full_name.trim().length < 3), mark(email, p.email.trim() && !EMAIL_RE.test(p.email.trim()))].some(Boolean);
      for (const r of kidRows) {
        const any = r.c.student_no.trim() || r.c.date_of_birth;
        if (any && mark(r.no, !r.c.student_no.trim())) bad = true;
        if (any && mark(r.dob, !/^\d{4}-\d{2}-\d{2}$/.test(r.c.date_of_birth))) bad = true;
      }
      if (bad) { mount(err, alertBox('danger', t('su.fix_fields'))); err.scrollIntoView({ block: 'nearest' }); return; }
      go('account');
    },
  },
  h('div', h('h1', t('su.person_title')), h('p.muted', t('su.person_text'))),
  summary(),
  err,
  h('fieldset.fieldset', h('legend', t('su.about_you')), h('div.form-grid',
    field(t('su.full_name'), name, { required: true, full: true, hint: t('su.full_name_hint') }),
    S.google ? field(t('su.email'), input({ value: S.google.email, dir: 'ltr', disabled: true }), { hint: t('su.email_google') })
      : field(t('su.email'), email, { hint: t('su.email_hint') }),
    studentNo ? field(t('su.student_no'), studentNo, { hint: t('su.student_no_hint') }) : null)),
  h('fieldset.fieldset', h('legend', t('su.proof_title')),
    h('p.small.muted', t(`su.proof_text.${S.role}`)),
    h('div.form-grid',
      PROOF_FIELDS[S.role].map((k) => field(t(`su.proof.${k}`), proofInputs[k], { hint: has(`su.proof_hint.${k}.${S.role}`) ? t(`su.proof_hint.${k}.${S.role}`) : null })),
      field(t('su.proof.note'), note, { full: true }))),
  S.role === 'parent' ? h('fieldset.fieldset', h('legend', t('su.children')),
    alertBox('info', t('su.children_text')),
    kidsBox) : null,
  nav('inst', nextButton()));
  mount(app, shell(form));
}

/** Small reminder of what was chosen so far. */
function summary() {
  const instName = S.role === 'principal' ? S.newInst.name : S.inst?.name;
  const isUni = (S.role === 'principal' ? S.newInst.type : S.inst?.type) === 'university';
  return h('div.su-summary',
    h('span', icon(ROLES.find((r) => r.id === S.role)?.icon || 'user'), ' ', t(`su.role.${S.role}`)),
    instName ? h('span', icon(isUni ? 'building' : 'school'), ' ', instName, S.role === 'principal' ? h('span.small.muted', ` (${t('su.new')})`) : null) : null,
    S.role === 'teacher' && isUni ? h('span.small.muted', t('su.teacher_uni')) : null);
}

// ------------------------------------------------------------------ 4. account (phone + code + password, or Google)
function drawAccount() {
  const err = h('div');
  const submit = h('button.btn.btn-primary.btn-lg', { type: 'submit' }, icon('send'), t('su.submit'));
  const googleOn = Boolean(config.googleClientId);

  function requestBody() {
    const p = S.person;
    const b = { role: S.role, full_name: p.full_name.trim(), locale: getLang() };
    if (S.role === 'principal') {
      const ni = {};
      for (const [k, v] of Object.entries(S.newInst)) if (String(v || '').trim()) ni[k] = String(v).trim();
      b.new_institution = ni;
    } else b.institution_code = S.inst.code;
    if (S.role === 'student' && p.student_no.trim()) b.student_no = p.student_no.trim();
    if (S.role === 'parent') {
      const kids = S.children.filter((c) => c.student_no.trim() && c.date_of_birth)
        .map((c) => ({ student_no: c.student_no.trim(), date_of_birth: c.date_of_birth, relation: c.relation }));
      if (kids.length) b.children = kids;
    }
    const proof = {};
    for (const k of [...PROOF_FIELDS[S.role], 'note']) if (p[k]?.trim()) proof[k] = p[k].trim();
    if (Object.keys(proof).length) b.proof = proof;
    return b;
  }

  async function send(path, body, method) {
    mount(err);
    try {
      const out = await api(path, { method: 'POST', auth: false, body });
      S.result = { ...out, at: Date.now(), method, phone: body.phone || null, email: method === 'google' ? S.google.email : body.email || null };
      S.uploads = [];
      Object.assign(secret, { otp: '', password: '', confirm: '', sentTo: null });
      go('proof');
    } catch (e) {
      if (e.code === 'signup_expired' && S.google) { S.google = null; save(); }
      const back = ['institution_not_found', 'registration_closed', 'institution_code_required'].includes(e.code)
        ? h('button.btn.btn-sm.mt', { type: 'button', onclick: () => { S.inst = null; go('inst'); } }, t('su.change_inst'))
        : e.code === 'new_institution_required' ? h('button.btn.btn-sm.mt', { type: 'button', onclick: () => go('inst') }, t('su.new_inst')) : null;
      mount(err, errorBox(e, back));
      err.scrollIntoView({ block: 'nearest' });
      if (e.code === 'signup_expired') drawAccount();
    }
  }

  // ---- Google: phone is optional (not verified), no password
  if (S.google) {
    const ph = bound(S, 'local', { type: 'tel', dir: 'ltr', placeholder: '+963 9XX XXX XXX', autocomplete: 'tel' });
    const form = h('form.card.card-pad.stack', {
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        const phone = S.local.trim() ? e164() : null;
        if (phone && mark(ph, !phoneOk(phone))) { mount(err, alertBox('danger', t('su.phone_bad'))); return; }
        busy(submit, () => send('/auth/google/register', { ...requestBody(), signup_token: S.google.signup_token, phone: phone || undefined }, 'google'));
      },
    },
    h('div', h('h1', t('su.account_title')), h('p.muted', t('su.account_google_text'))),
    summary(),
    alertBox('success', t('su.google_connected', { email: S.google.email }), ' ',
      h('button.btn-link', { type: 'button', onclick: () => { S.google = null; save(); drawAccount(); } }, t('su.google_disconnect'))),
    err,
    field(t('su.phone_optional'), ph, { hint: t('su.phone_google_hint') }),
    nav('person', submit));
    mount(app, shell(form));
    return;
  }

  // ---- phone + code + password
  const prefix = bound(S, 'prefix', { dir: 'ltr', inputmode: 'tel', maxlength: 5, class: 'su-prefix', 'aria-label': t('su.prefix') });
  const local = bound(S, 'local', { type: 'tel', dir: 'ltr', inputmode: 'tel', autocomplete: 'tel-national', placeholder: '9XX XXX XXX', autofocus: true, 'aria-label': t('su.phone') });
  const preview = h('div.hint.su-phone-preview');
  const showPreview = () => {
    const p = e164();
    if (!S.local.trim()) { mount(preview, t('su.phone_hint')); preview.className = 'hint su-phone-preview'; return; }
    const ok = phoneOk(p);
    preview.className = `hint su-phone-preview ${ok ? 'ok' : 'bad'}`;
    mount(preview, icon(ok ? 'check' : 'alert'), ' ', ok ? t('su.phone_will_use') : t('su.phone_bad'), ' ', h('span.ltr.code', p));
  };
  prefix.addEventListener('input', showPreview);
  local.addEventListener('input', showPreview);
  showPreview();

  const sendInfo = h('div');
  const sendBtn = h('button.btn.btn-lg', { type: 'button' }, icon('message'), t('su.send_code'));
  const code = input({ inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, dir: 'ltr', placeholder: '••••••', class: 'su-code', value: secret.otp, 'aria-label': t('su.code') });
  code.addEventListener('input', () => { code.value = code.value.replace(/\D/g, '').slice(0, 6); secret.otp = code.value; code.classList.remove('invalid'); });
  const codeField = field(t('su.code'), code, { hint: t('su.code_hint') });
  codeField.hidden = !secret.sentTo;
  let timer = null;
  const tick = () => {
    const left = Math.ceil((secret.cooldownUntil - Date.now()) / 1000);
    if (left > 0 && secret.sentTo) { sendBtn.disabled = true; sendBtn.textContent = t('su.resend_in', { s: fmtNum(left) }); return; }
    clearInterval(timer); timer = null;
    sendBtn.disabled = false;
    mount(sendBtn, icon('message'), secret.sentTo ? t('su.resend') : t('su.send_code'));
  };
  if (secret.sentTo) { tick(); timer = setInterval(tick, 1000); }
  sendBtn.onclick = () => {
    const p = e164();
    if (mark(local, !phoneOk(p))) { mount(sendInfo, alertBox('danger', t('su.phone_bad'))); local.focus(); return; }
    busy(sendBtn, async () => {
      mount(sendInfo);
      try {
        const r = await api('/auth/signup/otp', { method: 'POST', auth: false, body: { phone: p } });
        secret.sentTo = p;
        secret.cooldownUntil = Date.now() + 60_000;
        codeField.hidden = false;
        mount(sendInfo, alertBox('success', t('su.code_sent', { phone: p, minutes: fmtNum(Math.round((r.expires_in_seconds || 300) / 60)) }),
          r.dev_code ? h('div.su-dev.small', t('su.dev_code'), ' ', h('span.dev-code.ltr', r.dev_code)) : null));
        code.focus();
      } catch (e) { mount(sendInfo, errorBox(e)); }
    }).then(() => { if (secret.sentTo && !timer) { tick(); timer = setInterval(tick, 1000); } });
  };

  const pw = input({ type: 'password', dir: 'ltr', autocomplete: 'new-password', maxlength: 200, value: secret.password, 'aria-label': t('su.password') });
  const pw2 = input({ type: 'password', dir: 'ltr', autocomplete: 'new-password', maxlength: 200, value: secret.confirm, 'aria-label': t('su.password2') });
  const showPw = h('button.icon-btn.su-eye', { type: 'button', 'aria-label': t('su.show_password'), title: t('su.show_password'), onclick: () => { const v = pw.type === 'password'; pw.type = v ? 'text' : 'password'; pw2.type = pw.type; } }, icon('eye'));
  const meter = h('div.su-meter');
  const match = h('div.hint');
  const drawMeter = () => {
    const c = pwChecks(secret.password);
    const s = pwScore(secret.password);
    mount(meter,
      h('div.su-meter-bar', { dataset: { score: String(s) } }, h('span'), h('span'), h('span')),
      h('div.row.small', h('strong', secret.password ? t(`su.pw_strength.${s}`) : t('su.pw_rules')),
        ['len', 'letter', 'digit'].map((k) => h('span', { class: c[k] ? 'su-ok' : 'muted' }, icon(c[k] ? 'check' : 'x'), ' ', t(`su.pw_rule.${k}`)))));
    mount(match, secret.confirm ? (secret.confirm === secret.password ? h('span.su-ok', icon('check'), ' ', t('su.pw_match')) : h('span.su-bad', t('su.pw_mismatch'))) : null);
  };
  pw.addEventListener('input', () => { secret.password = pw.value; pw.classList.remove('invalid'); drawMeter(); });
  pw2.addEventListener('input', () => { secret.confirm = pw2.value; pw2.classList.remove('invalid'); drawMeter(); });
  drawMeter();

  const form = h('form.card.card-pad.stack', {
    novalidate: true,
    onsubmit: (e) => {
      e.preventDefault();
      mount(err);
      const p = e164();
      const c = pwChecks(secret.password);
      const problems = [];
      if (mark(local, !phoneOk(p))) problems.push(t('su.phone_bad'));
      else if (phoneVerification && (!secret.sentTo || secret.sentTo !== p)) problems.push(t('su.send_code_first'));
      else if (phoneVerification && mark(code, !/^\d{6}$/.test(secret.otp))) problems.push(t('su.code_bad'));
      if (mark(pw, !(c.len && c.letter && c.digit))) problems.push(t('su.err.weak_password'));
      else if (mark(pw2, secret.confirm !== secret.password)) problems.push(t('su.pw_mismatch'));
      if (problems.length) { mount(err, alertBox('danger', h('ul.su-problems', problems.map((x) => h('li', x))))); err.scrollIntoView({ block: 'nearest' }); return; }
      const body = { ...requestBody(), phone: p, password: secret.password };
      if (phoneVerification) body.otp_code = secret.otp;
      if (S.person.email.trim()) body.email = S.person.email.trim();
      busy(submit, () => send('/auth/signup', body, 'phone'));
    },
  },
  h('div', h('h1', t('su.account_title')), h('p.muted', t(phoneVerification ? 'su.account_text' : 'su.account_text_nocode'))),
  summary(),
  googleOn ? googleBox(err) : null,
  err,
  h('fieldset.fieldset', h('legend', t('su.phone')),
    h('div.stack-sm',
      h('div.su-phone', { dir: 'ltr' }, prefix, local),
      preview,
      phoneVerification ? [sendBtn, sendInfo, codeField] : null)),
  h('fieldset.fieldset', h('legend', t('su.password')),
    h('div.form-grid',
      field(t('su.password'), h('div.su-pw', pw, showPw)),
      field(t('su.password2'), pw2)),
    meter, match),
  h('div.small.muted', t('su.terms')),
  nav('person', submit));
  mount(app, shell(form));
}

/** "Sign up with Google" — reuses the login flow: id token → /auth/google → 404 google_signup_required → signup_token. */
function googleBox(errBox) {
  const holder = h('div.google-btn', { style: { display: 'flex', justifyContent: 'center', minHeight: '44px' } });
  const box = h('div.stack-sm.su-google', h('div.small.muted', { style: { textAlign: 'center' } }, t('su.google_text')), holder,
    h('div.row', h('span.grow', { style: { borderTop: '1px solid var(--border)' } }), h('span.small.muted', t('su.or_phone')), h('span.grow', { style: { borderTop: '1px solid var(--border)' } })));
  const onToken = async (idToken) => {
    mount(errBox);
    try {
      await api('/auth/google', { method: 'POST', auth: false, body: { id_token: idToken } });
      // an account already exists for this Google identity
      mount(errBox, alertBox('info', t('su.google_has_account'), ' ', h('a', { href: './#/login' }, t('su.login'))));
    } catch (e) {
      if (e.code === 'google_signup_required' && e.details?.signup_token) {
        S.google = { signup_token: e.details.signup_token, email: e.details.email || '', full_name: e.details.full_name || '', at: Date.now() };
        if (!S.person.full_name.trim()) S.person.full_name = S.google.full_name;
        save();
        drawAccount();
      } else if (e.code === 'choose_institution') {
        mount(errBox, alertBox('info', t('su.google_has_account'), ' ', h('a', { href: './#/login' }, t('su.login'))));
      } else mount(errBox, errorBox(e));
    }
  };
  loadGsi().then(() => {
    window.google.accounts.id.initialize({ client_id: config.googleClientId, callback: (resp) => onToken(resp.credential) });
    window.google.accounts.id.renderButton(holder, { theme: 'outline', size: 'large', shape: 'pill', text: 'signup_with', locale: getLang(), width: 300 });
  }).catch(() => { box.hidden = true; });
  return box;
}

// ------------------------------------------------------------------ 5. proof documents
function uploadProof(kind, files, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('kind', kind);
    for (const f of files) fd.append('files', f);
    const x = new XMLHttpRequest();
    x.open('POST', '/api/auth/signup/proof');
    x.setRequestHeader('X-Signup-Token', S.result.proof_upload_token);
    x.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total); };
    x.onload = () => {
      let d = null;
      try { d = JSON.parse(x.responseText); } catch { /* not JSON */ }
      if (x.status >= 200 && x.status < 300) resolve(d || []);
      else { const er = d?.error || {}; reject(new ApiError(x.status, er.code || `http_${x.status}`, er.message, er.details)); }
    };
    x.onerror = () => reject(new ApiError(0, 'network_error'));
    x.send(fd);
  });
}

function drawProof() {
  const kinds = [...(PROOF_KINDS[S.role] || []), 'other'];
  const err = h('div');
  const listBox = h('div');
  const rows = h('div.su-kinds');
  const navBox = h('div.stack-sm');
  const drawNav = () => mount(navBox,
    h('div.su-nav', h('span'),
      h(`button.btn.btn-lg${S.uploads.length ? '.btn-primary' : ''}`, { type: 'button', dataset: { act: 'finish' }, onclick: () => go('done') },
        S.uploads.length ? t('su.finish') : t('su.skip'), icon('chevron', 'flip-rtl'))),
    S.uploads.length ? null : h('div.small.muted', { style: { textAlign: 'end' } }, t('su.skip_note')));
  const drawList = () => {
    drawNav();
    mount(listBox, S.uploads.length
      ? h('div.stack-sm', h('h2.su-h2', t('su.uploaded', { n: fmtNum(S.uploads.length) })), h('div.files', S.uploads.map((f) => h('div.file-item',
        icon(f.mime_type === 'application/pdf' ? 'file' : 'paperclip'),
        h('span.name', { title: f.original_name }, f.original_name),
        badge(tv('proof_kind', f.kind), 'outline plain'),
        h('span.small.muted', fmtBytes(f.size_bytes)),
        h('span.su-ok', icon('check'))))))
      : h('div.small.muted', t('su.none_uploaded')));
    drawRows();
  };
  const drawRows = () => mount(rows, kinds.map((k) => {
    const n = S.uploads.filter((f) => f.kind === k).length;
    const picker = h('input', { type: 'file', multiple: true, accept: 'image/jpeg,image/png,image/webp,image/heic,application/pdf', hidden: true, dataset: { kind: k } });
    const prog = h('div.su-prog');
    const btn = h('button.btn', { type: 'button', onclick: () => picker.click(), disabled: !proofOpen() }, icon('upload'), n ? t('su.add_more') : t('su.choose_files'));
    picker.addEventListener('change', async () => {
      const files = [...picker.files];
      picker.value = '';
      mount(err);
      if (!files.length) return;
      if (files.length > 5) { mount(err, alertBox('danger', t('su.err.too_many_per_upload'))); return; }
      if (S.uploads.length + files.length > MAX_DOCS) { mount(err, alertBox('danger', t('su.err.too_many_files'))); return; }
      const badType = files.find((f) => f.type && !OK_TYPES.includes(f.type));
      if (badType) { mount(err, alertBox('danger', `${badType.name}: ${t('su.err.file_type_not_allowed')}`)); return; }
      const big = files.find((f) => f.size > MAX_FILE);
      if (big) { mount(err, alertBox('danger', `${big.name}: ${t('su.err.file_too_large')}`)); return; }
      btn.disabled = true;
      const bar = h('span.bar-fill', { style: { width: '0%' } });
      const pct = h('span.small', '0%');
      mount(prog, h('div.row.nowrap-row', h('div.bar-track.grow', bar), pct), h('div.small.muted', files.map((f) => f.name).join('، ')));
      try {
        const saved = await uploadProof(k, files, (r) => { const v = Math.round(r * 100); bar.style.width = `${v}%`; pct.textContent = `${fmtNum(v)}%`; });
        // show the names as picked: the server may store non-Latin file names garbled (multer latin1 decoding)
        S.uploads.push(...saved.map((f, i) => ({ id: f.id, original_name: files[i]?.name || f.original_name, mime_type: f.mime_type, size_bytes: f.size_bytes, kind: f.kind })));
        save();
        drawList();
      } catch (e) {
        mount(prog);
        btn.disabled = false;
        mount(err, errorBox(e));
        err.scrollIntoView({ block: 'nearest' });
        if (e.code === 'signup_expired' || e.code === 'request_not_pending') { S.result.proof_upload_token = null; save(); drawRows(); }
      }
    });
    return h('div.su-kind', { class: n ? 'has' : null, dataset: { kind: k } },
      h('span.su-kind-icon', icon(n ? 'check' : k === 'other' ? 'paperclip' : 'file')),
      h('div.grow',
        h('strong', tv('proof_kind', k)), n ? h('span.small.su-ok', ` · ${t('su.n_files', { n: fmtNum(n) })}`) : null,
        h('div.small.muted', t(`su.kind_hint.${k}`)),
        prog),
      btn, picker);
  }));
  const open = proofOpen();
  mount(app, shell(h('div.card.card-pad.stack',
    alertBox('success', h('strong', t('su.sent_title')), h('div', t(S.result.waiting_for === 'platform' ? 'su.sent_text_platform' : 'su.sent_text', { inst: S.result.institution?.name || '' }))),
    h('div', h('h1', t('su.proof_upload_title')), h('p.muted', t(`su.proof_upload_text.${S.role}`))),
    open ? h('div.small.muted', icon('clock'), ' ', t('su.proof_until', { time: fmtDateTime(proofExpiresAt()) }), ' · ', t('su.proof_types'))
      : alertBox('warning', t('su.proof_closed')),
    err,
    rows,
    listBox,
    navBox)));
  drawList();
}

// ------------------------------------------------------------------ 6. pending
function drawDone() {
  const r = S.result;
  const platform = r.waiting_for === 'platform';
  const kids = r.child_links || [];
  const instName = r.institution?.name || '';
  mount(app, shell(h('div.card.card-pad.stack.su-done',
    h('div.su-done-head',
      h('div.done-icon', icon('clock')),
      h('h1', t('su.done_title')),
      h('p', t(platform ? 'su.done_platform' : 'su.done_inst', { inst: instName }))),
    h('dl.su-facts',
      h('dt', t('su.fact_role')), h('dd', tv('role', r.role)),
      h('dt', t(platform ? 'su.fact_new_inst' : 'su.fact_inst')), h('dd', instName, ' ', badge(tv('inst_type', r.institution?.type), 'outline plain')),
      r.phone ? [h('dt', t('su.phone')), h('dd', h('span.ltr', r.phone))] : null,
      r.method === 'google' ? [h('dt', t('su.fact_google')), h('dd', h('span.ltr', r.email || ''))] : null,
      h('dt', t('su.fact_proofs')), h('dd', S.uploads.length ? t('su.n_files', { n: fmtNum(S.uploads.length) }) : h('span.su-warn', t('su.no_proofs')))),
    kids.length ? h('div.stack-sm', h('h2.su-h2', t('su.children')),
      kids.map((c) => h('div.su-kid-res', h('span.code', c.student_no),
        c.found ? badge(t('su.child_found'), 'success') : badge(t('su.child_not_found'), 'warning'))),
      h('div.small.muted', t(kids.some((c) => !c.found) ? 'su.children_not_found_note' : 'su.children_found_note'))) : null,
    r.student_no_taken ? alertBox('warning', t('su.student_no_taken')) : null,
    h('div.stack-sm', h('h2.su-h2', t('su.next_title')),
      h('ol.su-next',
        h('li', t(platform ? 'su.next_1_platform' : 'su.next_1', { inst: instName })),
        h('li', t('su.next_2')),
        h('li', r.method === 'google' ? t('su.next_3_google') : t('su.next_3', { phone: r.phone || '' })),
        platform ? h('li', t('su.next_4_platform')) : null)),
    h('div.su-nav',
      proofOpen() ? h('button.btn', { type: 'button', onclick: () => go('proof') }, icon('upload'), t('su.more_proofs')) : h('span'),
      h('a.btn.btn-primary.btn-lg', { href: './#/login' }, icon('enter', 'flip-rtl'), t('su.go_login'))),
    h('div.small.muted', { style: { textAlign: 'center' } },
      h('button.btn-link', { type: 'button', onclick: restart }, t('su.new_request'))))));
}

// whether the SMS code step is on (it is off until an SMS provider is connected)
let phoneVerification = true;
initLang(params.get('lang') || navigator.language?.slice(0, 2));
api('/auth/signup/options', { auth: false })
  .then((o) => { phoneVerification = o.phone_verification !== false; })
  .catch(() => {})
  .finally(draw);
