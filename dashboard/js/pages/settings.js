// Institution profile + settings (principal / president).
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { t, tv } from '../i18n.js';
import { loadMe } from '../state.js';
import { alertBox, busy, card, cardHead, checkbox, field, formError, input, load, pageHead, select, toast } from '../ui.js';
import { REASONS } from './absence.js';

const NOTIF_TYPES = ['assignment_created', 'assignment_updated', 'assignment_due_soon', 'assignment_graded', 'timetable_changed', 'announcement',
  'absence_recorded', 'absence_request_decided', 'absence_request_reopened', 'absence_approved_info', 'exam_scheduled', 'exam_results', 'grade_published', 'admin_message', 'message'];

export async function render(el) {
  document.title = `${t('nav.settings')} · ${t('app.name')}`;
  await load(el, async () => {
    const inst = await api('/institution');
    const s = inst.settings || {};
    const v = (x) => x ?? '';
    const p = {
      name: input({ value: v(inst.name) }), address: input({ value: v(inst.address) }), city: input({ value: v(inst.city) }),
      country: input({ value: v(inst.country) }), phone: input({ value: v(inst.phone), dir: 'ltr' }), email: input({ type: 'email', value: v(inst.email), dir: 'ltr' }),
    };
    let zones = [];
    try { zones = Intl.supportedValuesOf('timeZone'); } catch { zones = ['UTC', 'Asia/Damascus', 'Europe/Istanbul', 'Asia/Riyadh', 'Africa/Cairo']; }
    if (s.timezone && !zones.includes(s.timezone)) zones.unshift(s.timezone);
    const tz = select(zones.map((z) => [z, z]), { value: s.timezone || 'UTC' });
    const locale = select([['ar', 'العربية'], ['en', 'English'], ['tr', 'Türkçe']], { value: s.default_locale || 'ar' });
    const lead = input({ type: 'number', min: 0, max: 30, value: s.absence_lead_days ?? 1 });
    const consent = input({ type: 'number', min: 0, max: 21, value: s.require_parental_consent_under ?? '' });
    const cb = (key) => checkbox(t(`set.${key}`), { checked: Boolean(s[key]), dataset: { key } });
    const bools = ['allow_emergency_absence', 'allow_student_absence_requests', 'admin_can_override_decision', 'notify_parents_on_absence', 'notify_parents_on_late', 'allow_self_registration'];
    const boolEls = Object.fromEntries(bools.map((k) => [k, cb(k)]));
    const docReasons = REASONS.map((r) => ({ r, el: checkbox(tv('reason', r), { checked: (s.document_required_reasons || []).includes(r) }) }));
    const mandatory = NOTIF_TYPES.map((n) => ({ n, el: checkbox(tv('notif_type', n), { checked: (s.mandatory_notification_types || []).includes(n) }) }));
    const err = h('div');
    const save = h('button.btn.btn-primary.btn-lg', { type: 'button' }, icon('check'), t('common.save'));
    save.onclick = () => busy(save, async () => {
      mount(err);
      const checked = (x) => x.querySelector('input').checked;
      const profile = {};
      for (const [k, inp] of Object.entries(p)) { const val = inp.value.trim(); if (val !== v(inst[k])) { if (val) profile[k] = val; } }
      const settings = {
        timezone: tz.value, default_locale: locale.value, absence_lead_days: Number(lead.value),
        ...Object.fromEntries(bools.map((k) => [k, checked(boolEls[k])])),
        document_required_reasons: docReasons.filter((x) => checked(x.el)).map((x) => x.r),
        mandatory_notification_types: mandatory.filter((x) => checked(x.el)).map((x) => x.n),
      };
      if (consent.value !== '') settings.require_parental_consent_under = Number(consent.value);
      try {
        await api('/institution', { method: 'PATCH', body: { ...profile, settings } });
        await loadMe();
        toast(t('set.saved'), 'success');
      } catch (e) { mount(err, formError(e)); err.scrollIntoView({ block: 'center' }); }
    });
    return [
      pageHead(t('nav.settings'), { sub: `${inst.name} · ${inst.code} · ${tv('inst_type', inst.type)}`, actions: save }),
      err,
      h('div.grid.grid-2',
        card(cardHead(t('set.profile')), h('div.card-body.form-grid',
          field(t('set.name'), p.name, { full: true }), field(t('set.address'), p.address, { full: true }),
          field(t('set.city'), p.city), field(t('set.country'), p.country), field(t('set.phone'), p.phone), field(t('set.email'), p.email))),
        card(cardHead(t('set.general')), h('div.card-body.form-grid',
          field(t('set.timezone'), tz, { full: true, hint: t('set.timezone_hint') }),
          field(t('set.default_locale'), locale),
          field(t('set.parental_consent'), consent, { hint: t('set.parental_consent_hint') }),
          h('div.full', boolEls.allow_self_registration), h('div.full.small.muted', t('set.self_reg_hint'))))),
      card(cardHead(t('set.absence')), h('div.card-body.stack',
        h('div.form-grid',
          field(t('set.lead_days'), lead, { hint: t('set.lead_days_hint') }),
          h('div.stack-sm', boolEls.allow_emergency_absence, h('div.small.muted', t('set.emergency_hint')))),
        h('div.stack-sm', boolEls.allow_student_absence_requests, h('div.small.muted', t('set.student_requests_hint'))),
        h('div.stack-sm', boolEls.admin_can_override_decision, h('div.small.muted', t('set.override_hint'))),
        h('fieldset.fieldset', h('legend', t('set.doc_required')), h('div.switch-list', docReasons.map((x) => x.el)), h('div.small.muted.mt', t('set.doc_required_hint'))))),
      card(cardHead(t('set.notifications')), h('div.card-body.stack',
        h('div.switch-list', boolEls.notify_parents_on_absence, boolEls.notify_parents_on_late),
        h('fieldset.fieldset', h('legend', t('set.mandatory')), h('div.switch-list', mandatory.map((x) => x.el)), h('div.small.muted.mt', t('set.mandatory_hint'))))),
      alertBox('info', t('set.audit_hint')),
      h('div.row', h('span.spacer'), save.cloneNode(true)),
    ].map((n, i) => { if (i > 1 && n?.classList) n.classList.add('mt'); return n; });
  });
  // the duplicate bottom save button forwards to the main one
  const btns = el.querySelectorAll('.row > .btn-primary.btn-lg');
  btns.forEach((b) => { if (!b.onclick) b.addEventListener('click', () => el.querySelector('.page-actions .btn-primary').click()); });
}
