// Self sign-ups (website signup.html or the mobile app, phone+password or Google): pending accounts of an
// institution and applications for NEW institutions (platform admin), with the applicant's proof.
// All API data goes in through h().
import { refreshBadges } from '../app.js';
import { api, openFile } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtBytes, fmtDate, fmtDateTime, fmtNum, fmtRelative, t, tv } from '../i18n.js';
import { can } from '../state.js';
import {
  alertBox, badge, busy, card, cellTitle, confirmDialog, drawer, emptyState, field, formModal, input, load, loading, pageHead,
  roleBadges, table, tabs, textarea, toast, toastError,
} from '../ui.js';

// ------------------------------------------------------------------ proof (shared by both pages)
const PROOF_KEYS = ['national_id', 'employee_no', 'job_title'];

/** Facts list: [[label, value|Node], …] (empty values skipped). */
function facts(pairs) {
  const rows = pairs.filter(([, v]) => v != null && v !== '' && v !== false);
  return h('dl.proof-facts', rows.map(([k, v]) => [h('dt', k), h('dd', v)]));
}

/** Typed proof details the applicant entered ({national_id, employee_no, job_title, note}, licence number). */
function proofFacts(note = {}) {
  const p = note.proof || {};
  return [
    ...PROOF_KEYS.map((k) => [t(`signup.proof.${k}`), p[k] ? h('span', { dir: 'auto' }, p[k]) : null]),
    [t('signup.license_no'), note.license_no ? h('span.code', note.license_no) : null],
    [t('signup.proof.note'), p.note ? h('div.quote', p.note) : null],
  ];
}

function typedProof(note) {
  const dl = facts(proofFacts(note));
  return dl.childNodes.length ? dl : h('div.small.muted', t('signup.no_typed_proof'));
}

function methodFacts(person, note = {}) {
  return [
    [t('signup.method'), note.method ? badge(tv('signup.method', note.method), 'outline plain') : null],
    [t('users.phone'), person.phone ? h('span.row', h('span.ltr', person.phone), person.phone_verified_at ? badge(t('signup.phone_verified'), 'success') : badge(t('signup.phone_unverified'), 'warning')) : null],
    [t('users.email'), person.email ? h('span.ltr', person.email) : null],
    [t('signup.date'), person.created_at ? fmtDateTime(person.created_at) : null],
  ];
}

/**
 * Grid of proof documents. Each doc: {kind, original_name, mime_type, size_bytes, file_id, link?}.
 * `link` (platform) is a ready 5-minute URL; otherwise a link is asked for with GET /files/:id/link.
 */
function docsGrid(docs) {
  if (!docs.length) return alertBox('warning', h('strong', t('signup.no_proofs')), h('div', t('signup.no_proofs_hint')));
  return h('div.proof-docs', docs.map((d) => {
    const isImg = String(d.mime_type || '').startsWith('image/');
    const thumb = h('div.proof-thumb', icon(isImg ? 'paperclip' : 'file'));
    if (isImg) {
      const show = (url) => { if (url) mount(thumb, h('img', { src: `${url}&inline=1`, alt: d.original_name, loading: 'lazy' })); };
      if (d.link) show(d.link);
      else api(`/files/${d.file_id}/link`).then((l) => show(l.url)).catch(() => {});
    }
    const open = d.link
      ? h('a.btn.btn-sm', { href: d.link, download: d.original_name || '', rel: 'noopener noreferrer' }, icon('download'), t('common.open'))
      : h('button.btn.btn-sm', { type: 'button', onclick: (e) => busy(e.currentTarget, () => openFile(d.file_id).catch(toastError)) }, icon('download'), t('common.open'));
    return h('div.proof-doc', { dataset: { kind: d.kind } },
      thumb,
      badge(tv('proof_kind', d.kind), 'info plain'),
      h('div.name', { title: d.original_name }, d.original_name),
      h('div.row.nowrap-row', h('span.small.muted.grow', fmtBytes(d.size_bytes)), open));
  }));
}

function proofCell(u, onOpen) {
  const note = u.signup_note || {};
  const p = note.proof || {};
  const n = u.proof_count || 0;
  const typed = PROOF_KEYS.filter((k) => p[k]).map((k) => h('div.small', h('span.muted', `${t(`signup.proof.${k}`)}: `), h('span', { dir: 'auto' }, p[k])));
  return h('div.proof-cell',
    h('div.chips',
      note.method ? badge(tv('signup.method', note.method), 'outline plain') : null,
      u.phone_verified_at ? badge(t('signup.phone_verified'), 'success') : null),
    typed,
    h('button.btn.btn-sm', { type: 'button', dataset: { act: 'proofs' }, onclick: onOpen }, icon('paperclip'), t('signup.proofs_n', { n: fmtNum(n) })),
    n ? null : badge(t('signup.no_proofs'), 'warning'));
}

// ------------------------------------------------------------------ institution: sign-up requests
/** The role the person picked in the app (signup_note.role), e.g. "teacher" even if it became "professor". */
function requestedRole(u) {
  const r = u.signup_note?.role;
  if (!r) return roleBadges(u.roles);
  const real = u.roles?.find((x) => x !== r);
  return h('div.chips', badge(tv('role', r), 'outline plain'), real && !u.roles.includes(r) ? h('span.small.muted', `→ ${tv('role', real)}`) : null);
}

/** Children the parent named in the app, each with the matching unverified parent link (if a student was found). */
function childrenOf(u, links) {
  const mine = links.filter((l) => l.parent_user_id === u.id);
  const named = u.signup_note?.children || [];
  const used = new Set();
  const rows = named.map((c) => {
    const link = mine.find((l) => !used.has(l.id) && l.student_no === c.student_no);
    if (link) used.add(link.id);
    return { c, link };
  });
  // links that exist without being named (e.g. requested later with POST /parent-links/request)
  for (const l of mine) if (!used.has(l.id)) rows.push({ c: { student_no: l.student_no, relation: l.relation }, link: l });
  return rows;
}

function childrenCell(rows) {
  if (!rows.length) return h('span.muted', '—');
  return h('div.stack-sm', rows.map(({ c, link }) => h('div.signup-child',
    h('div.row.nowrap-row',
      h('span.code', c.student_no || '—'),
      c.date_of_birth ? h('span.small.muted', fmtDate(c.date_of_birth)) : null,
      c.relation ? h('span.small.muted', tv('rel', c.relation)) : null),
    link
      ? h('div.row', badge(t('signup.child_found'), 'success'), h('a.small', { href: `#/users/${link.student_user_id}` }, link.student_name))
      : h('div', badge(t('signup.child_not_found'), 'warning')))));
}

function detailsCell(u) {
  const note = u.signup_note || {};
  const bits = [];
  if (note.student_no || u.student_no) {
    bits.push(h('div', h('span.small.muted', `${t('users.student_no')}: `), h('span.code', note.student_no || u.student_no)));
    if (note.student_no && !u.student_no) bits.push(h('div', badge(t('signup.student_no_taken'), 'warning')));
  }
  if (u.phone) bits.push(h('div.small', h('span.ltr', u.phone)));
  return bits.length ? h('div.stack-sm', bits) : h('span.muted', '—');
}

/** After approving a parent: verify the child links they asked for, right here. */
function verifyLinksDialog(u, links, after) {
  const boxes = links.map((l) => ({ l, cb: h('input', { type: 'checkbox', checked: true }) }));
  formModal({
    title: t('signup.verify_children_title'),
    submitLabel: t('signup.verify_selected'),
    submitClass: 'btn-success',
    body: [
      alertBox('success', t('signup.approved_parent', { name: u.full_name })),
      h('p', t('signup.verify_children_text')),
      h('div.stack-sm', boxes.map(({ l, cb }) => h('label.check.signup-link', cb,
        h('span', h('strong', l.student_name), ' ', h('span.code', l.student_no || ''), ' · ', tv('rel', l.relation))))),
      h('div.small.muted', t('signup.verify_later')),
    ],
    onSubmit: async () => {
      const chosen = boxes.filter((x) => x.cb.checked).map((x) => x.l);
      for (const l of chosen) await api(`/parent-links/${l.id}/verify`, { method: 'POST' });
      if (chosen.length) toast(t('signup.links_verified', { n: fmtNum(chosen.length) }), 'success');
      after?.();
    },
  });
}

export async function signupRequests(el, ctx) {
  document.title = `${t('nav.signup_requests')} · ${t('app.name')}`;
  const canLinks = can('enrollment.manage');
  const highlight = ctx.query.user || null;
  const box = h('div');
  const countEl = h('span');
  const reload = () => load(box, async () => {
    const [rows, links] = await Promise.all([
      api('/users', { query: { status: 'pending' } }),
      canLinks ? api('/parent-links', { query: { pending: 'true' } }).catch(() => []) : [],
    ]);
    countEl.textContent = t('signup.count', { n: fmtNum(rows.length) });
    const approve = async (u, btn) => {
      if (!(await confirmDialog(t('users.approve_confirm', { name: u.full_name }), { okLabel: t('users.approve') }))) return;
      await busy(btn, async () => {
        try {
          await api(`/users/${u.id}`, { method: 'PATCH', body: { status: 'active' } });
          toast(t('signup.approved', { name: u.full_name }), 'success');
          refreshBadges();
          const pendingLinks = childrenOf(u, links).map((x) => x.link).filter(Boolean);
          if (canLinks && pendingLinks.length) verifyLinksDialog(u, pendingLinks, reload);
          reload();
        } catch (e) { toastError(e); }
      });
    };
    const refuse = async (u, btn) => {
      if (!(await confirmDialog(t('signup.refuse_confirm', { name: u.full_name }), { okLabel: t('signup.refuse'), danger: true }))) return;
      await busy(btn, async () => {
        try {
          await api(`/users/${u.id}`, { method: 'PATCH', body: { status: 'suspended' } });
          toast(t('signup.refused', { name: u.full_name }), 'info');
          refreshBadges();
          reload();
        } catch (e) { toastError(e); }
      });
    };
    /** Everything the applicant told us + their documents, with approve / refuse at the bottom. */
    const review = (u) => {
      const dr = drawer({ title: u.full_name, sub: requestedRole(u) });
      const docsBox = h('div', loading());
      const note = u.signup_note || {};
      const kids = u.roles?.includes('parent') ? childrenOf(u, links) : [];
      dr.setBody(h('div.stack',
        h('section.stack-sm', h('h3', t('signup.identity')), facts([...methodFacts(u, note),
          [t('users.student_no'), note.student_no || u.student_no ? h('span.code', note.student_no || u.student_no) : null]])),
        h('section.stack-sm', h('h3', t('signup.typed_proof')), typedProof(note)),
        kids.length ? h('section.stack-sm', h('h3', t('signup.children')), childrenCell(kids)) : null,
        h('section.stack-sm', h('h3', t('signup.proofs')), docsBox)));
      dr.setFoot(
        h('button.btn.btn-success', { type: 'button', onclick: (e) => { dr.close(); approve(u, e.currentTarget); } }, icon('check'), t('users.approve')),
        h('button.btn.btn-danger', { type: 'button', onclick: (e) => { dr.close(); refuse(u, e.currentTarget); } }, icon('x'), t('signup.refuse')));
      load(docsBox, async () => docsGrid(await api(`/users/${u.id}/signup-documents`)));
    };
    return table([
      { label: t('signup.applicant'), render: (u) => cellTitle(h('a', { href: `#/users/${u.id}` }, u.full_name), u.email ? h('span.ltr', u.email) : null) },
      { label: t('signup.requested_role'), render: requestedRole },
      { label: t('signup.details'), render: detailsCell },
      { label: t('signup.proofs'), render: (u) => proofCell(u, () => review(u)) },
      { label: t('signup.children'), render: (u) => (u.roles?.includes('parent') ? childrenCell(childrenOf(u, links)) : h('span.muted', '—')) },
      { label: t('signup.date'), render: (u) => h('span.small', { title: fmtDateTime(u.created_at) }, fmtRelative(u.created_at)) },
      {
        label: '', class: 'actions', render: (u) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          h('button.btn.btn-sm.btn-success', { type: 'button', dataset: { act: 'approve' }, onclick: (e) => approve(u, e.currentTarget) }, icon('check'), t('users.approve')),
          h('button.btn.btn-sm.btn-danger', { type: 'button', dataset: { act: 'refuse' }, onclick: (e) => refuse(u, e.currentTarget) }, icon('x'), t('signup.refuse'))),
      },
    ], rows, {
      onRow: (u) => review(u),
      rowClass: (u) => (u.id === highlight ? 'selected' : ''),
      empty: emptyState(t('signup.empty'), { iconName: 'check', text: t('signup.empty_hint') }),
    });
  });
  mount(el,
    pageHead(t('nav.signup_requests'), {
      sub: [countEl, ' · ', t('signup.sub')],
      actions: [
        canLinks ? h('a.btn', { href: '#/parent-links' }, icon('link'), t('nav.parent_links')) : null,
        h('button.btn', { type: 'button', onclick: () => reload() }, icon('refresh'), t('common.refresh')),
      ],
    }),
    card(box));
  await reload();
}

// ------------------------------------------------------------------ platform: new institution applications
export const CODE_RE = /^[a-z0-9-]{2,40}$/;

/** Approve an application; lets the admin set the final institution code. */
export function approveInstitutionDialog(inst, after) {
  const code = input({ value: inst.code || '', dir: 'ltr', autocomplete: 'off', spellcheck: 'false', maxlength: 40, autofocus: true });
  const codeErr = h('div.field-error', { role: 'alert', hidden: true });
  const note = textarea({ rows: 2, maxlength: 1000, placeholder: t('plat.approve_note_ph') });
  const setErr = (msg) => { codeErr.hidden = !msg; codeErr.textContent = msg || ''; code.classList.toggle('invalid', Boolean(msg)); };
  code.addEventListener('input', () => {
    const v = code.value.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    if (v !== code.value) code.value = v;
    setErr(null);
  });
  const m = formModal({
    title: t('plat.approve_title'),
    submitLabel: t('plat.approve'),
    submitClass: 'btn-success',
    body: [
      h('div.quote', h('strong', inst.name), h('div.small.muted', [tv('inst_type', inst.type), inst.city, inst.principal_name].filter(Boolean).join(' · '))),
      h('div.field', h('label', { for: 'appr-code' }, t('plat.code'), h('span.req', '*')), Object.assign(code, { id: 'appr-code' }), codeErr, h('div.hint', t('plat.approve_code_hint'))),
      field(t('plat.approve_note'), note),
      alertBox('info', t('plat.approve_info')),
    ],
    onSubmit: async () => {
      const v = code.value.trim();
      if (!CODE_RE.test(v)) { setErr(t('plat.code_invalid')); code.focus(); return false; }
      try {
        await api(`/platform/institutions/${inst.id}/approve`, { method: 'POST', body: { code: v !== inst.code ? v : undefined, note: note.value.trim() || undefined } });
      } catch (e) {
        if (e.code === 'duplicate_code') { setErr(t('plat.code_taken', { code: v })); code.focus(); code.select(); return false; }
        throw e;
      }
      toast(t('plat.approved_done', { name: inst.name, code: v }), 'success');
      refreshBadges();
      after?.();
      return true;
    },
  });
  return m;
}

export function rejectInstitutionDialog(inst, after) {
  const note = textarea({ rows: 3, maxlength: 1000, required: true, autofocus: true, placeholder: t('plat.reject_reason_ph') });
  formModal({
    title: t('plat.reject_title'),
    submitLabel: t('plat.reject'),
    submitClass: 'btn-danger',
    body: [
      h('div.quote', h('strong', inst.name), h('div.small.muted', [tv('inst_type', inst.type), inst.city, inst.principal_name].filter(Boolean).join(' · '))),
      field(t('plat.reject_reason'), note, { required: true, hint: t('plat.reject_hint') }),
    ],
    onSubmit: async () => {
      if (note.value.trim().length < 3) { note.classList.add('invalid'); note.focus(); throw { code: 'note_required' }; }
      await api(`/platform/institutions/${inst.id}/reject`, { method: 'POST', body: { note: note.value.trim() } });
      toast(t('plat.rejected_done', { name: inst.name }), 'info');
      refreshBadges();
      after?.();
    },
  });
}

/** Review an institution application: applicant, the school's details, typed proof and documents (5-minute links). */
export function reviewApplicationDrawer(inst, after) {
  const dr = drawer({ title: inst.name, sub: h('div.chips', badge(tv('inst_type', inst.type), inst.type === 'university' ? 'violet plain' : 'info plain'), approvalBadge(inst)) });
  const pending = inst.approval_status === 'pending';
  const body = h('div');
  const fill = () => load(body, async () => {
    const { applicant, documents } = await api(`/platform/institutions/${inst.id}/signup-documents`);
    const note = applicant?.signup_note || {};
    return h('div.stack',
      h('section.stack-sm', h('h3', t('plat.applicant')),
        applicant ? facts([[t('users.full_name'), applicant.full_name], ...methodFacts(applicant, note)]) : h('div.muted', '—')),
      h('section.stack-sm', h('h3', t('signup.inst_details')), facts([
        [t('plat.institution'), inst.name],
        [t('plat.type'), tv('inst_type', inst.type)],
        [t('set.city'), [inst.city, inst.country].filter(Boolean).join('، ')],
        [t('users.phone'), inst.phone ? h('span.ltr', inst.phone) : null],
        [t('signup.address'), inst.address],
        [t('plat.code'), h('span.code', inst.code)],
      ])),
      h('section.stack-sm', h('h3', t('signup.typed_proof')), typedProof(note)),
      h('section.stack-sm', h('div.row', h('h3.grow', t('signup.proofs')), documents.length ? h('span.small.muted', t('signup.links_valid')) : null), docsGrid(documents)));
  });
  dr.setBody(body);
  dr.setFoot(
    h('button.btn', { type: 'button', onclick: fill }, icon('refresh'), t('common.refresh')),
    h('span.grow'),
    pending ? h('button.btn.btn-success', { type: 'button', dataset: { act: 'approve' }, onclick: () => { dr.close(); approveInstitutionDialog(inst, after); } }, icon('check'), t('plat.approve')) : null,
    pending ? h('button.btn.btn-danger', { type: 'button', dataset: { act: 'reject' }, onclick: () => { dr.close(); rejectInstitutionDialog(inst, after); } }, icon('x'), t('plat.reject')) : null);
  fill();
  return dr;
}

/** Badge for institutions.approval_status (approved institutions show active / suspended instead). */
export function approvalBadge(i) {
  if (i.approval_status === 'pending') return badge(t('plat.approval_pending'), 'warning');
  if (i.approval_status === 'rejected') return badge(t('plat.approval_rejected'), 'danger');
  return i.is_active ? badge(tv('status', 'active'), 'success') : badge(t('plat.suspended'), 'danger');
}

export async function applications(el, ctx) {
  document.title = `${t('nav.applications')} · ${t('app.name')}`;
  let status = ['pending', 'approved', 'rejected'].includes(ctx.query.status) ? ctx.query.status : 'pending';
  const highlight = ctx.query.id || null;
  let opened = false; // open the highlighted application (from a notification) once
  const tabBox = h('div');
  const box = h('div');
  const countEl = h('span');
  const reload = () => load(box, async () => {
    const rows = await api('/platform/institutions', { query: { approval_status: status } });
    if (status === 'pending') countEl.textContent = t('plat.applications_count', { n: fmtNum(rows.length) });
    const hl = !opened && highlight && rows.find((i) => i.id === highlight);
    if (hl) { opened = true; setTimeout(() => reviewApplicationDrawer(hl, reload), 0); }
    const cols = [
      { label: t('plat.institution'), render: (i) => cellTitle(i.name, h('span.code', i.code)) },
      { label: t('plat.type'), render: (i) => badge(tv('inst_type', i.type), i.type === 'university' ? 'violet plain' : 'info plain') },
      { label: t('set.city'), render: (i) => [i.city, i.country].filter(Boolean).join('، ') || '—' },
      { label: t('plat.applicant'), render: (i) => cellTitle(i.principal_name || '—', i.email ? h('span.ltr', i.email) : null) },
      { label: t('plat.applied_at'), render: (i) => h('span.small', { title: fmtDateTime(i.created_at) }, fmtDate(i.created_at)) },
    ];
    if (status === 'pending') {
      cols.push({
        label: '', class: 'actions', render: (i) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          h('button.btn.btn-sm.btn-primary', { type: 'button', dataset: { act: 'review' }, onclick: () => reviewApplicationDrawer(i, reload) }, icon('eye'), t('signup.review')),
          h('button.btn.btn-sm.btn-success', { type: 'button', dataset: { act: 'approve' }, onclick: () => approveInstitutionDialog(i, reload) }, icon('check'), t('plat.approve')),
          h('button.btn.btn-sm.btn-danger', { type: 'button', dataset: { act: 'reject' }, onclick: () => rejectInstitutionDialog(i, reload) }, icon('x'), t('plat.reject'))),
      });
    } else {
      cols.push({ label: t('users.status'), render: approvalBadge });
      cols.push({ label: t('plat.decision_note'), render: (i) => (i.approval_note ? h('div.small', { style: { maxWidth: '320px', whiteSpace: 'pre-wrap' } }, i.approval_note) : h('span.muted', '—')) });
      if (status === 'approved') cols.push({ label: t('plat.approved_at'), render: (i) => fmtDate(i.approved_at) });
    }
    return table(cols, rows, {
      onRow: (i) => reviewApplicationDrawer(i, reload),
      rowClass: (i) => (i.id === highlight ? 'selected' : ''),
      empty: emptyState(status === 'pending' ? t('plat.no_applications') : t('common.empty'), { iconName: status === 'pending' ? 'check' : 'building', text: status === 'pending' ? t('plat.no_applications_hint') : null }),
    });
  });
  const drawTabs = () => mount(tabBox, tabs([
    { id: 'pending', label: t('plat.approval_pending'), icon: 'clock' },
    { id: 'approved', label: tv('status', 'approved') },
    { id: 'rejected', label: tv('status', 'rejected') },
  ], status, (id) => { status = id; drawTabs(); reload(); }));
  drawTabs();
  mount(el,
    pageHead(t('nav.applications'), { sub: [countEl, ' · ', t('plat.applications_sub')], actions: h('a.btn', { href: '#/platform/institutions' }, icon('building'), t('nav.institutions')) }),
    card(tabBox, box));
  await reload();
}

