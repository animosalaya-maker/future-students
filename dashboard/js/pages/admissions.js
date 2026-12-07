// Admissions: applications from the public form, status workflow with history, interviews, documents,
// and enrolling an accepted child (student account in a section + guardian's parent account or an existing parent).
import { api, uploadFiles } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateTime, fmtNum, fmtRelative, t, tv } from '../i18n.js';
import { lookups, state } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, drawer, emptyState, field, fileList, formModal, input,
  isoToLocal, load, localToIso, modal, pageHead, searchInput, secretBox, select, table, tabs, textarea, toast, toastError,
} from '../ui.js';

const STATUSES = ['submitted', 'under_review', 'interview_scheduled', 'accepted', 'waitlisted', 'rejected', 'enrolled'];
const TRANSITIONS = {
  submitted: ['under_review', 'accepted', 'rejected', 'waitlisted'],
  under_review: ['accepted', 'rejected', 'waitlisted'],
  interview_scheduled: ['under_review', 'accepted', 'rejected', 'waitlisted'],
  waitlisted: ['under_review', 'accepted', 'rejected'],
  accepted: ['rejected', 'waitlisted'],
  rejected: ['under_review'],
  enrolled: [],
};
const TONE = { submitted: 'info', under_review: 'violet', interview_scheduled: 'primary', accepted: 'success', waitlisted: 'warning', rejected: 'danger', enrolled: 'success' };
const DOC_KINDS = ['birth_certificate', 'id_card', 'previous_report', 'photo', 'medical', 'other'];
export const appBadge = (s) => badge(tv('adm.status', s), TONE[s] ?? '');

const ui = { tab: 'open', q: '', class_id: '' };

export async function render(el, ctx) {
  document.title = `${t('nav.admissions')} · ${t('app.name')}`;
  const classes = await lookups.classes().catch(() => []);
  const tabsBox = h('div'); const listBox = h('div');
  const cls = select(classes.map((c) => [c.id, c.name]), { value: ui.class_id, placeholder: t('adm.all_classes') });
  cls.onchange = () => { ui.class_id = cls.value; reload(); };
  const code = state.me.institution?.code || '';
  const formUrl = `${location.origin}${location.pathname.replace(/[^/]*$/, '')}apply.html?code=${encodeURIComponent(code)}`;
  const apiUrl = `${location.origin}/api/public/institutions/${encodeURIComponent(code)}/admissions`;
  const copy = (txt) => async () => { try { await navigator.clipboard.writeText(txt); toast(t('common.copied'), 'success'); } catch { /* ignore */ } };
  const reload = () => load(listBox, async () => {
    const [summary, rows] = await Promise.all([
      api('/admissions/summary'),
      api('/admissions', { query: { q: ui.q, class_id: ui.class_id, status: ui.tab === 'open' ? 'submitted,under_review,interview_scheduled,waitlisted,accepted' : ui.tab === 'all' ? undefined : ui.tab } }),
    ]);
    const n = (s) => summary.find((x) => x.status === s)?.n || 0;
    mount(tabsBox, tabs([
      { id: 'open', label: t('adm.tab_open'), count: ['submitted', 'under_review', 'interview_scheduled', 'waitlisted', 'accepted'].reduce((a, s) => a + n(s), 0), hot: true },
      ...['submitted', 'interview_scheduled', 'accepted', 'enrolled', 'rejected'].map((s) => ({ id: s, label: tv('adm.status', s), count: n(s), hot: s === 'submitted' })),
      { id: 'all', label: t('common.all'), count: summary.reduce((a, x) => a + x.n, 0) },
    ], ui.tab, (id) => { ui.tab = id; reload(); }));
    return table([
      { label: t('adm.number'), render: (a) => h('span.code', a.number) },
      { label: t('adm.child'), render: (a) => cellTitle(a.child_name, [a.date_of_birth ? fmtDate(a.date_of_birth) : null, a.gender ? tv('adm.gender', a.gender) : null].filter(Boolean).join(' · ')) },
      { label: t('adm.desired'), render: (a) => a.desired_class_name || a.desired_stage_name || a.desired_level || '—' },
      { label: t('adm.guardian'), render: (a) => cellTitle(a.guardian_name, h('span.ltr', a.guardian_phone)) },
      { label: t('adm.received'), render: (a) => h('span', { title: fmtDateTime(a.created_at) }, fmtRelative(a.created_at)) },
      { label: t('abs.status'), render: (a) => h('div', appBadge(a.status), a.status === 'interview_scheduled' && a.interview_at ? h('div.cell-sub', fmtDateTime(a.interview_at)) : null) },
    ], rows, { onRow: (a) => openApp(a.id, reload), empty: emptyState(t('adm.none'), { iconName: 'inbox', text: t('adm.none_hint') }) });
  });
  mount(el,
    pageHead(t('nav.admissions'), { sub: t('adm.sub') }),
    card(h('div.card-body.public-link',
      h('div.qs-icon', icon('link')),
      h('div.grow', h('strong', t('adm.public_title')), h('div.small.muted', t('adm.public_text')),
        h('div.link-line', h('a.code', { href: formUrl, target: '_blank', rel: 'noopener' }, formUrl), h('button.btn.btn-sm', { type: 'button', onclick: copy(formUrl) }, icon('copy'), t('common.copy'))),
        h('div.small.muted', t('adm.api_hint'), ' ', h('span.code', `POST ${apiUrl}`))))),
    h('div.mt'),
    card(
      h('div.filters', h('div.field.wide', h('label', t('common.search')), searchInput({ value: ui.q, placeholder: t('adm.search_ph'), onInput: (v) => { ui.q = v; reload(); } })), field(t('struct.f_class_id'), cls)),
      tabsBox, listBox));
  await reload();
  if (ctx.query.id) openApp(ctx.query.id, reload);
}

function openApp(id, after) {
  const d = drawer({ title: t('adm.application') });
  const draw = async () => {
    let a;
    try { a = await api(`/admissions/${id}`); } catch (e) { d.setBody(alertBox('danger', e.message)); return; }
    d.setHead(`${a.child_name}`, h('div.row', appBadge(a.status), h('span.code.small', a.number)));
    const notes = textarea({ rows: 3, value: a.staff_notes || '', placeholder: t('adm.notes_ph') });
    const allowed = TRANSITIONS[a.status] || [];
    d.setBody(
      a.status === 'enrolled' ? alertBox('success', t('adm.enrolled_as', { name: a.student_name || '', parent: a.parent_name || '—' }), ' ', a.student_user_id ? h('a', { href: `#/users/${a.student_user_id}`, onclick: () => d.close() }, t('adm.open_student')) : null) : null,
      h('div', h('div.section-title', t('adm.child')), h('dl.dl',
        h('dt', t('adm.child_name')), h('dd', a.child_name),
        h('dt', t('users.dob')), h('dd', fmtDate(a.date_of_birth)),
        h('dt', t('adm.gender_l')), h('dd', a.gender ? tv('adm.gender', a.gender) : '—'),
        h('dt', t('adm.desired')), h('dd', a.desired_class_name || a.desired_stage_name || a.desired_level || '—'),
        h('dt', t('adm.previous_school')), h('dd', a.previous_school || '—'),
        a.applicant_notes ? [h('dt', t('adm.applicant_notes')), h('dd.pre', a.applicant_notes)] : null)),
      h('div', h('div.section-title', t('adm.guardian')), h('dl.dl',
        h('dt', t('users.full_name')), h('dd', `${a.guardian_name} (${tv('adm.rel', a.guardian_relation)})`),
        h('dt', t('users.phone')), h('dd', h('a.ltr', { href: `tel:${a.guardian_phone}` }, a.guardian_phone)),
        h('dt', t('users.email')), h('dd', a.guardian_email ? h('span.ltr', a.guardian_email) : '—'))),
      a.interview_at ? alertBox('info', t('adm.interview_on', { at: fmtDateTime(a.interview_at), where: a.interview_location || '—' })) : null,
      h('div', h('div.section-title', t('adm.documents')), fileList((a.documents || []).map((x) => ({ id: x.file_id, original_name: `${tv('adm.doc', x.kind)} · ${x.original_name}`, size_bytes: x.size_bytes })))),
      h('div.field', h('div.label', t('adm.staff_notes')), notes, h('div', h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api(`/admissions/${id}`, { method: 'PATCH', body: { staff_notes: notes.value.trim() || null } }); toast(t('common.saved'), 'success'); } catch (er) { toastError(er); } }) }, icon('check'), t('common.save')))),
      h('div', h('div.section-title', t('adm.history')), h('ul.timeline', (a.events || []).map((ev) => h('li',
        h('span.tl-dot', { class: ev.to_status === 'rejected' ? 'danger' : ev.to_status === 'accepted' || ev.to_status === 'enrolled' ? 'success' : 'info' }),
        h('div.tl-title', ev.to_status ? tv('adm.status', ev.to_status) : tv('adm.action', ev.action)),
        ev.note ? h('div.tl-note', ev.note) : null,
        h('div.tl-meta', `${ev.actor_name || t('adm.public_form')} · ${fmtDateTime(ev.created_at)}`))))));
    d.setFoot(
      allowed.map((s) => h(`button.btn.btn-sm${s === 'accepted' ? '.btn-success' : s === 'rejected' ? '.btn-danger' : ''}`, { type: 'button', onclick: () => statusDialog(a, s, done) }, tv('adm.to', s))),
      !['enrolled', 'rejected'].includes(a.status) ? h('button.btn.btn-sm', { type: 'button', onclick: () => interviewDialog(a, done) }, icon('calendar'), t('adm.schedule_interview')) : null,
      a.status !== 'enrolled' ? h('button.btn.btn-sm', { type: 'button', onclick: () => docsDialog(a, done) }, icon('paperclip'), t('adm.add_documents')) : null,
      h('span.spacer'),
      a.status === 'accepted' ? h('button.btn.btn-primary', { type: 'button', onclick: () => enrollDialog(a, done) }, icon('user'), t('adm.enroll')) : null);
  };
  const done = () => { draw(); after(); };
  draw();
}

function statusDialog(a, status, after) {
  const note = textarea({ rows: 3, placeholder: status === 'rejected' ? t('adm.reject_ph') : t('adm.note_ph') });
  formModal({
    title: `${tv('adm.to', status)} · ${a.child_name}`, size: 'sm', submitLabel: tv('adm.to', status), submitClass: status === 'rejected' ? 'btn-danger' : status === 'accepted' ? 'btn-success' : 'btn-primary',
    body: [field(t('adm.note'), note, { required: status === 'rejected' }), h('div.small.muted', t('adm.status_hint'))],
    onSubmit: async () => {
      if (status === 'rejected' && !note.value.trim()) throw { code: 'note_required' };
      await api(`/admissions/${a.id}/status`, { method: 'POST', body: { status, note: note.value.trim() || undefined } });
      toast(t('common.saved'), 'success'); after();
    },
  });
}

function interviewDialog(a, after) {
  const d = new Date(Date.now() + 3 * 86400000); d.setHours(10, 0, 0, 0);
  const at = input({ type: 'datetime-local', value: a.interview_at ? isoToLocal(a.interview_at) : isoToLocal(d.toISOString()), required: true });
  const loc = input({ value: a.interview_location || '', placeholder: t('adm.location_ph') });
  const note = textarea({ rows: 2 });
  formModal({
    title: t('adm.schedule_interview'), size: 'sm',
    body: [field(t('adm.interview_at'), at, { required: true }), field(t('adm.location'), loc), field(t('adm.note'), note)],
    onSubmit: async () => {
      await api(`/admissions/${a.id}/interview`, { method: 'POST', body: { interview_at: localToIso(at.value), location: loc.value.trim() || undefined, note: note.value.trim() || undefined } });
      toast(t('adm.interview_saved'), 'success'); after();
    },
  });
}

function docsDialog(a, after) {
  const file = h('input.input', { type: 'file', multiple: true });
  const kind = select(DOC_KINDS.map((k) => [k, tv('adm.doc', k)]));
  formModal({
    title: t('adm.add_documents'), size: 'sm',
    body: [field(t('adm.doc_kind'), kind), field(t('adm.files'), file, { required: true, hint: t('adm.files_hint') })],
    onSubmit: async () => {
      if (!file.files.length) throw { code: 'required_fields' };
      const up = await uploadFiles([...file.files], { sensitive: true });
      await api(`/admissions/${a.id}/documents`, { method: 'POST', body: { file_ids: up.map((f) => f.id), kind: kind.value } });
      toast(t('common.saved'), 'success'); after();
    },
  });
}

async function enrollDialog(a, after) {
  const [sections, parents] = await Promise.all([lookups.sections(), api('/users', { query: { role: 'parent' } }).catch(() => [])]);
  const sameClass = sections.filter((s) => !a.desired_class_id || s.class_id === a.desired_class_id);
  const sec = select((sameClass.length ? sameClass : sections).map((s) => [s.id, `${s.display_name} (${fmtNum(s.student_count)})`]), { placeholder: t('common.choose') });
  const sno = input({ dir: 'ltr' });
  const semail = input({ type: 'email', dir: 'ltr' });
  const sphone = input({ type: 'tel', dir: 'ltr', placeholder: '+963…' });
  let mode = 'new';
  const match = parents.find((p) => (a.guardian_phone && p.phone === a.guardian_phone) || (a.guardian_email && p.email && p.email.toLowerCase() === a.guardian_email.toLowerCase()));
  if (match) mode = 'existing';
  const psel = select(parents.map((p) => [p.id, `${p.full_name}${p.phone ? ` · ${p.phone}` : ''}`]), { value: match?.id || '', placeholder: t('common.choose') });
  const pemail = input({ type: 'email', dir: 'ltr', value: a.guardian_email || '' });
  const pphone = input({ dir: 'ltr', value: a.guardian_phone || '' });
  const modeBox = h('div'); const parentBox = h('div');
  const drawMode = () => {
    mount(modeBox, h('div.segmented', ['new', 'existing', 'none'].map((m) => h('button', { type: 'button', class: mode === m ? 'on' : null, onclick: () => { mode = m; drawMode(); } }, t(`adm.parent_${m}`)))));
    mount(parentBox, mode === 'new' ? h('div.form-grid', field(t('users.phone'), pphone), field(t('users.email'), pemail), h('div.full.small.muted', t('adm.parent_new_hint', { name: a.guardian_name })))
      : mode === 'existing' ? [field(t('adm.existing_parent'), psel), match ? h('div.small.text-success', t('adm.parent_match', { name: match.full_name })) : h('div.small.muted', t('adm.sibling_hint'))]
        : h('div.small.muted', t('adm.parent_none_hint')));
  };
  drawMode();
  formModal({
    title: `${t('adm.enroll')} · ${a.child_name}`, size: 'lg', submitLabel: t('adm.enroll'),
    body: [
      alertBox('info', t('adm.enroll_hint')),
      h('div.form-grid', field(t('common.section'), sec, { required: true }), field(t('users.student_no'), sno), field(t('adm.student_email'), semail, { hint: t('adm.student_email_hint') }), field(t('adm.student_phone'), sphone)),
      h('div.field', h('div.label', t('adm.parent_account')), modeBox, parentBox),
    ],
    onSubmit: async () => {
      if (!sec.value) throw { code: 'required_fields' };
      // the backend needs a login identifier for the student account (email or phone)
      if (!semail.value.trim() && !sphone.value.trim()) throw { code: 'email_or_phone_required' };
      const body = { section_id: sec.value, student_no: sno.value.trim() || undefined, student_email: semail.value.trim() || undefined, student_phone: sphone.value.trim() || undefined };
      if (mode === 'existing') { if (!psel.value) throw { code: 'required_fields' }; body.parent_user_id = psel.value; }
      else if (mode === 'none') body.create_parent = false;
      else { body.create_parent = true; body.parent_email = pemail.value.trim() || undefined; body.parent_phone = pphone.value.trim() || undefined; }
      const r = await api(`/admissions/${a.id}/enroll`, { method: 'POST', body });
      modal({
        title: t('adm.enrolled_title'),
        body: [
          alertBox('success', t('adm.enrolled_text', { name: r.student.user.full_name })),
          r.student.temporary_password ? [h('div.section-title', t('adm.student_password')), secretBox(r.student.temporary_password)] : null,
          r.parent?.user ? h('div', h('div.section-title', r.parent.existing ? t('adm.parent_linked', { name: r.parent.user.full_name }) : t('adm.parent_created', { name: r.parent.user.full_name })),
            r.parent.temporary_password ? secretBox(r.parent.temporary_password) : null) : null,
        ],
      });
      after();
    },
  });
}
void checkbox; void cardHead;
