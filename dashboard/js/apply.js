// Public admission form (no login): a family applies to an institution by its code (?code=…).
// Everything from the server is inserted as text through h().
import { api } from './api.js';
import { h, icon, mount } from './dom.js';
import { errorText, initLang, LANGS, getLang, setLang, t } from './i18n.js';
import { alertBox, field, input, select, textarea } from './ui.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
let code = (params.get('code') || '').trim();
let sent = null;

function langSwitch() {
  return h('div.lang-switch', Object.entries(LANGS).map(([c, d]) => h('button', { type: 'button', class: c === getLang() ? 'on' : null, title: d.name, onclick: () => { setLang(c); draw(); } }, d.short)));
}

function shell(...kids) {
  return h('div.apply-page',
    h('header.apply-top', h('div.brand-logo', icon('school')), h('div.grow', h('div.apply-brand', t('app.name')), h('div.small.muted', t('apply.tagline'))), langSwitch()),
    h('main.apply-main', kids),
    h('footer.apply-foot.small.muted', t('apply.privacy')));
}

async function draw() {
  document.title = `${t('apply.title')} · ${t('app.name')}`;
  if (!code) { drawCode(); return; }
  mount(app, shell(h('div.card.card-pad', h('div.loading', h('div.spinner.sm'), t('common.loading')))));
  let info;
  try { info = await api(`/public/institutions/${encodeURIComponent(code)}/admissions`, { auth: false }); } catch (e) {
    drawCode(e.status === 404 ? t('apply.not_found') : errorText(e));
    return;
  }
  document.title = `${t('apply.title')} · ${info.institution.name}`;
  if (sent) { drawDone(info); return; }
  if (!info.open) {
    mount(app, shell(h('div.card.card-pad.stack', h('h1', info.institution.name), alertBox('warning', t('apply.closed')))));
    return;
  }
  drawForm(info);
}

function drawCode(err) {
  const c = input({ value: code, dir: 'ltr', placeholder: 'demo-school', autofocus: true });
  const form = h('form.card.card-pad.stack', {
    onsubmit: (e) => { e.preventDefault(); code = c.value.trim().toLowerCase(); if (!code) return; history.replaceState(null, '', `?code=${encodeURIComponent(code)}`); draw(); },
  }, h('h1', t('apply.title')), h('p.muted', t('apply.code_text')), err ? alertBox('danger', err) : null, field(t('apply.code'), c), h('button.btn.btn-primary.btn-lg', { type: 'submit' }, t('apply.continue')));
  mount(app, shell(form));
}

function drawForm(info) {
  const errBox = h('div');
  const child = input({ required: true, autocomplete: 'off' });
  const dob = input({ type: 'date', required: true, max: new Date().toISOString().slice(0, 10) });
  const gender = select([['male', t('adm.gender.male')], ['female', t('adm.gender.female')]], { placeholder: t('common.choose') });
  const cls = select(info.classes.map((c) => [c.id, [c.stage_name || c.department_name, c.name].filter(Boolean).join(' · ')]), { placeholder: t('apply.not_sure') });
  const prev = input();
  const gname = input({ required: true, autocomplete: 'name' });
  const rel = select([['father', t('adm.rel.father')], ['mother', t('adm.rel.mother')], ['guardian', t('adm.rel.guardian')]], { value: 'father' });
  const phone = input({ type: 'tel', required: true, dir: 'ltr', placeholder: '+963912345678', autocomplete: 'tel' });
  const email = input({ type: 'email', dir: 'ltr', autocomplete: 'email' });
  const notes = textarea({ rows: 3, placeholder: t('apply.notes_ph') });
  const btn = h('button.btn.btn-primary.btn-lg', { type: 'submit' }, icon('send'), t('apply.submit'));
  const mark = (el, bad) => { el.classList.toggle('invalid', bad); return bad; };
  const form = h('form.card.card-pad.stack', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    mount(errBox);
    const ph = phone.value.replace(/[\s-]/g, '');
    const bad = [mark(child, child.value.trim().length < 3), mark(dob, !dob.value), mark(gname, gname.value.trim().length < 3),
      mark(phone, !/^\+[1-9]\d{7,14}$/.test(ph)), mark(email, Boolean(email.value) && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value))].some(Boolean);
    if (bad) { mount(errBox, alertBox('danger', t('apply.fix_fields'), h('div.small', t('apply.phone_hint')))); errBox.scrollIntoView({ block: 'nearest' }); return; }
    btn.disabled = true; btn.classList.add('loading-btn');
    try {
      sent = await api(`/public/institutions/${encodeURIComponent(code)}/admissions`, {
        auth: false, method: 'POST',
        body: {
          child_name: child.value.trim(), date_of_birth: dob.value, gender: gender.value || undefined, desired_class_id: cls.value || undefined,
          previous_school: prev.value.trim() || undefined, guardian_name: gname.value.trim(), guardian_relation: rel.value, guardian_phone: ph,
          guardian_email: email.value.trim() || undefined, applicant_notes: notes.value.trim() || undefined,
        },
      });
      sent.child = child.value.trim();
      drawDone(info);
    } catch (er) {
      mount(errBox, alertBox('danger', er.code && LANGS.ar.strings[`apply.err.${er.code}`] ? t(`apply.err.${er.code}`) : errorText(er)));
      errBox.scrollIntoView({ block: 'nearest' });
    } finally { btn.disabled = false; btn.classList.remove('loading-btn'); }
  } },
  h('div', h('h1', info.institution.name), h('p.muted', t('apply.intro'))),
  errBox,
  h('fieldset.fieldset', h('legend', t('apply.child')), h('div.form-grid',
    field(t('adm.child_name'), child, { required: true, full: true }), field(t('users.dob'), dob, { required: true }), field(t('adm.gender_l'), gender),
    field(t('apply.class'), cls), field(t('adm.previous_school'), prev))),
  h('fieldset.fieldset', h('legend', t('apply.guardian')), h('div.form-grid',
    field(t('users.full_name'), gname, { required: true }), field(t('apply.relation'), rel),
    field(t('users.phone'), phone, { required: true, hint: t('apply.phone_hint') }), field(t('users.email'), email))),
  field(t('adm.applicant_notes'), notes),
  h('div.small.muted', t('apply.docs_note')),
  btn);
  mount(app, shell(form));
}

function drawDone(info) {
  mount(app, shell(h('div.card.card-pad.stack.apply-done',
    h('div.done-icon', icon('check')),
    h('h1', t('apply.done_title')),
    h('p', t('apply.done_text', { name: sent.child || '', inst: info.institution.name })),
    h('div.apply-number', h('span.small.muted', t('apply.number')), h('strong.code', sent.number)),
    h('p.muted', t('apply.done_next')),
    h('button.btn', { type: 'button', onclick: () => { sent = null; draw(); } }, t('apply.another')))));
}

initLang(params.get('lang') || navigator.language?.slice(0, 2));
draw();
