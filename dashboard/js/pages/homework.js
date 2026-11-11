// Homework: list (filter by section), create with attachments, detail with submissions and grading.
import { api, uploadFiles } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtBytes, fmtDateTime, fmtNum, fmtRelative, t } from '../i18n.js';
import { can, isAdmin, lookups, myId } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, fileLink, fileList, formModal,
  input, isoToLocal, load, localToIso, pageHead, progress, select, statusBadge, table, textarea, toast, toastError,
} from '../ui.js';

/** Sections + subjects the current teacher may use (admins: every section × subject). */
export async function teachingOptions() {
  if (can('assignments.create', 'exams.create', 'grades.enter') && !isAdmin()) {
    const mine = await lookups.myTeaching();
    return mine.map((a) => ({ section_id: a.section_id, section_name: a.section_name, subject_id: a.subject_id, subject_name: a.subject_name }));
  }
  const [sections, subjects] = await Promise.all([lookups.sections(), lookups.subjects()]);
  return sections.flatMap((s) => subjects.map((sb) => ({ section_id: s.id, section_name: s.display_name, subject_id: sb.id, subject_name: sb.name })));
}

/** <select> pair section → subject, limited to the teacher's assignments. */
export function sectionSubjectPicker(options, { section, subject } = {}) {
  const secs = [...new Map(options.map((o) => [o.section_id, o.section_name])).entries()];
  const sec = select(secs, { value: section || '', placeholder: t('common.choose') });
  const sub = select([], { placeholder: t('common.choose') });
  const fill = () => {
    const subs = options.filter((o) => o.section_id === sec.value);
    mount(sub, h('option', { value: '' }, t('common.choose')), subs.map((o) => h('option', { value: o.subject_id }, o.subject_name)));
    if (subs.length === 1) sub.value = subs[0].subject_id;
    if (subject && subs.some((o) => o.subject_id === subject)) sub.value = subject;
  };
  sec.addEventListener('change', fill);
  fill();
  return { sec, sub };
}

/** File input + "selected files" list; returns { el, upload() → file_ids }. */
export function filePicker({ multiple = true, accept = 'image/*,.pdf,.doc,.docx,.xlsx' } = {}) {
  const inp = h('input.input', { type: 'file', multiple, accept });
  const listEl = h('div.small.muted');
  inp.onchange = () => mount(listEl, [...inp.files].map((f) => h('div', icon('paperclip'), ` ${f.name} (${fmtBytes(f.size)})`)));
  return {
    el: h('div.stack-sm', inp, listEl),
    async upload() { return (await uploadFiles([...inp.files])).map((f) => f.id); },
  };
}

function createDialog(onDone) {
  return teachingOptions().then((opts) => {
    if (!opts.length) { toast(t('hw.no_teaching'), 'error'); return; }
    const { sec, sub } = sectionSubjectPicker(opts);
    const title = input({ required: true, maxlength: 200 });
    const desc = textarea({ rows: 4 });
    const instr = textarea({ rows: 2 });
    const d = new Date(Date.now() + 3 * 86400000); d.setHours(20, 0, 0, 0);
    const due = input({ type: 'datetime-local', value: isoToLocal(d), required: true });
    const max = input({ type: 'number', min: 1, max: 1000, value: 100 });
    const files = filePicker();
    formModal({
      title: t('hw.create'), size: 'lg', submitLabel: t('hw.publish'),
      body: [
        h('div.form-grid',
          field(t('common.section'), sec, { required: true }), field(t('common.subject'), sub, { required: true }),
          field(t('hw.title'), title, { required: true, full: true }),
          field(t('hw.description'), desc, { full: true }),
          field(t('hw.instructions'), instr, { full: true }),
          field(t('hw.due'), due, { required: true }), field(t('hw.max_score'), max),
          field(t('hw.attachments'), files.el, { full: true, hint: t('hw.attachments_hint') })),
        alertBox('info', t('hw.notify_hint')),
      ],
      onSubmit: async () => {
        if (!sec.value || !sub.value || !title.value.trim()) throw { code: 'required_fields' };
        const file_ids = await files.upload();
        const a = await api('/assignments', {
          method: 'POST',
          body: { section_id: sec.value, subject_id: sub.value, title: title.value.trim(), description: desc.value || undefined, instructions: instr.value || undefined, due_at: localToIso(due.value), max_score: Number(max.value) || 100, file_ids: file_ids.length ? file_ids : undefined },
        });
        toast(t('hw.created'), 'success');
        onDone?.(a);
      },
    });
  });
}

export async function list(el, ctx) {
  document.title = `${t('nav.homework')} · ${t('app.name')}`;
  const canCreate = can('assignments.create');
  const sections = await lookups.sections();
  const f = { section_id: ctx.query.section || '', mine: canCreate && !isAdmin() ? 'true' : '' };
  const box = h('div');
  const reload = () => load(box, async () => {
    const rows = await api('/assignments', { query: f });
    return table([
      { label: t('hw.title'), render: (a) => cellTitle(a.title, `${a.subject_name} · ${a.section_name}`) },
      { label: t('hw.teacher'), render: (a) => a.teacher_name },
      { label: t('hw.published'), render: (a) => h('span.small', fmtDateTime(a.published_at)) },
      { label: t('hw.due'), render: (a) => cellTitle(fmtDateTime(a.due_at), new Date(a.due_at) < new Date() ? t('hw.closed') : fmtRelative(a.due_at)) },
      { label: t('hw.submissions'), render: (a) => h('div', { style: { minWidth: '140px' } }, progress(a.students_count ? Math.round((a.submissions_count / a.students_count) * 100) : 0, { tone: 'info' }), h('div.small.muted', `${fmtNum(a.submissions_count)} / ${fmtNum(a.students_count)}`)) },
      { label: '', class: 'actions', render: (a) => h('a.btn.btn-sm', { href: `#/homework/${a.id}` }, t('common.details')) },
    ], rows, { onRow: (a) => { location.hash = `#/homework/${a.id}`; }, empty: emptyState(t('hw.empty'), { iconName: 'book', action: canCreate ? h('button.btn.btn-primary', { type: 'button', onclick: () => createDialog(reload) }, icon('plus'), t('hw.create')) : null }) });
  });
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { value: f.section_id, placeholder: t('common.all_sections') });
  secSel.onchange = () => { f.section_id = secSel.value; reload(); };
  mount(el,
    pageHead(t('nav.homework'), { sub: t('hw.sub'), actions: canCreate ? h('button.btn.btn-primary', { type: 'button', onclick: () => createDialog((a) => { location.hash = `#/homework/${a.id}`; }) }, icon('plus'), t('hw.create')) : null }),
    card(h('div.filters', field(t('common.section'), secSel),
      canCreate ? checkbox(t('hw.mine_only'), { checked: f.mine === 'true', onchange: (e) => { f.mine = e.target.checked ? 'true' : ''; reload(); } }) : null),
    box));
  await reload();
}

function gradeDialog(a, s, after) {
  const score = input({ type: 'number', min: 0, max: a.max_score, step: '0.5', value: s.score ?? '', required: true, autofocus: true });
  const feedback = textarea({ rows: 3, value: s.feedback || '' });
  formModal({
    title: t('hw.grade_title', { name: s.full_name }),
    body: [
      h('div.row', statusBadge(s.status), h('span.small.muted', fmtDateTime(s.submitted_at))),
      s.files?.length ? h('div.stack-sm', s.files.map((f) => fileLink(f))) : null,
      field(t('hw.score_of', { max: a.max_score }), score, { required: true }),
      field(t('hw.feedback'), feedback),
      alertBox('info', t('hw.grade_hint')),
    ],
    submitLabel: t('hw.save_grade'),
    onSubmit: async () => {
      if (score.value === '') throw { code: 'missing_score' };
      await api(`/assignments/${a.id}/submissions/${s.submission_id}/grade`, { method: 'POST', body: { score: Number(score.value), feedback: feedback.value || undefined } });
      toast(t('hw.graded'), 'success');
      after();
    },
  });
}

function editDialog(a, after) {
  const title = input({ value: a.title });
  const due = input({ type: 'datetime-local', value: isoToLocal(a.due_at) });
  const max = input({ type: 'number', value: a.max_score });
  const desc = textarea({ rows: 4, value: a.description || '' });
  formModal({
    title: t('hw.edit'),
    body: h('div.form-grid', field(t('hw.title'), title, { full: true }), field(t('hw.due'), due, { hint: t('hw.due_change_hint') }), field(t('hw.max_score'), max), field(t('hw.description'), desc, { full: true })),
    onSubmit: async () => {
      const body = {};
      if (title.value.trim() !== a.title) body.title = title.value.trim();
      if (localToIso(due.value) !== new Date(a.due_at).toISOString()) body.due_at = localToIso(due.value);
      if (Number(max.value) !== Number(a.max_score)) body.max_score = Number(max.value);
      if ((desc.value || '') !== (a.description || '')) body.description = desc.value;
      await api(`/assignments/${a.id}`, { method: 'PATCH', body });
      toast(t('common.saved'), 'success');
      after();
    },
  });
}

export async function detail(el, ctx) {
  const id = ctx.params.id;
  let filter = 'all';
  const draw = () => load(el, async () => {
    const a = await api(`/assignments/${id}`);
    document.title = `${a.title} · ${t('app.name')}`;
    const owner = a.teacher_user_id === myId() || isAdmin();
    const canGrade = can('grades.enter') && (a.teacher_user_id === myId() || isAdmin());
    const students = (a.students || []).map((s) => ({ ...s, status: s.status || 'not_submitted' }));
    const counts = { all: students.length, submitted: students.filter((s) => s.submission_id).length, not_submitted: students.filter((s) => !s.submission_id).length, ungraded: students.filter((s) => s.submission_id && s.status !== 'graded').length };
    const tableBox = h('div');
    const drawTable = () => {
      const rows = students.filter((s) => filter === 'all' || (filter === 'submitted' && s.submission_id) || (filter === 'not_submitted' && !s.submission_id) || (filter === 'ungraded' && s.submission_id && s.status !== 'graded'));
      mount(tableBox, table([
        { label: t('abs.student'), render: (s) => h('a', { href: `#/users/${s.student_id}` }, s.full_name) },
        { label: t('users.status'), render: (s) => statusBadge(s.status, 'sub') },
        { label: t('hw.submitted_at'), render: (s) => (s.submitted_at ? fmtDateTime(s.submitted_at) : '—') },
        { label: t('hw.files'), render: (s) => (s.files?.length ? h('div.stack-sm', s.files.map((f) => fileLink(f))) : '—') },
        { label: t('hw.score'), num: true, render: (s) => (s.score != null ? h('strong', `${fmtNum(s.score)} / ${fmtNum(a.max_score)}`) : '—') },
        { label: '', class: 'actions', render: (s) => (canGrade && s.submission_id ? h('button.btn.btn-sm', { type: 'button', class: s.status === 'graded' ? null : 'btn-primary', onclick: () => gradeDialog(a, s, draw) }, icon('award'), s.status === 'graded' ? t('hw.regrade') : t('hw.grade')) : null) },
      ], rows, { empty: emptyState(t('common.empty'), { iconName: 'users' }) }));
    };
    const filterTabs = h('div.tabs', [['all', t('common.all')], ['submitted', t('hw.f_submitted')], ['not_submitted', t('hw.f_not_submitted')], ['ungraded', t('hw.f_ungraded')]].map(([k, l]) => h('button.tab', {
      type: 'button', class: filter === k ? 'active' : null,
      onclick: (e) => { filter = k; for (const b of e.currentTarget.parentElement.children) b.classList.toggle('active', b === e.currentTarget); drawTable(); },
    }, l, h('span.count', { class: k === 'ungraded' && counts[k] ? 'hot' : null }, fmtNum(counts[k])))));
    drawTable();
    return [
      pageHead(a.title, {
        back: { href: '#/homework', label: t('nav.homework') },
        sub: `${a.subject_name} · ${a.section_name} · ${a.teacher_name}`,
        actions: owner && can('assignments.create') ? [
          h('button.btn', { type: 'button', onclick: () => editDialog(a, draw) }, icon('edit'), t('common.edit')),
          h('button.btn', { type: 'button', onclick: async () => { if (await confirmDialog(t('hw.delete_confirm'), { danger: true, okLabel: t('common.delete') })) { try { await api(`/assignments/${id}`, { method: 'DELETE' }); location.hash = '#/homework'; } catch (e) { toastError(e); } } } }, icon('trash'), t('common.delete')),
        ] : null,
      }),
      h('div.grid.grid-2',
        card(cardHead(t('hw.info')), h('div.card-body.stack', h('dl.dl',
          h('dt', t('hw.published')), h('dd', fmtDateTime(a.published_at)),
          h('dt', t('hw.due')), h('dd', fmtDateTime(a.due_at), ' ', new Date(a.due_at) < new Date() ? badge(t('hw.closed'), 'danger plain') : badge(fmtRelative(a.due_at), 'info plain')),
          h('dt', t('hw.max_score')), h('dd', fmtNum(a.max_score))),
          a.description ? h('div.quote', a.description) : null,
          a.instructions ? h('div', h('div.section-title', t('hw.instructions')), h('div.quote', a.instructions)) : null,
          h('div', h('div.section-title', t('hw.attachments')), fileList(a.attachments)))),
        card(cardHead(t('hw.progress')), h('div.card-body.stack',
          h('div.cards', { style: { gridTemplateColumns: 'repeat(3, minmax(0,1fr))' } },
            h('div', h('div.big-num', fmtNum(counts.submitted)), h('div.small.muted', t('hw.f_submitted'))),
            h('div', h('div.big-num', { style: { color: 'var(--danger)' } }, fmtNum(counts.not_submitted)), h('div.small.muted', t('hw.f_not_submitted'))),
            h('div', h('div.big-num', { style: { color: 'var(--warning)' } }, fmtNum(counts.ungraded)), h('div.small.muted', t('hw.f_ungraded')))),
          progress(counts.all ? Math.round((counts.submitted / counts.all) * 100) : 0, { tone: 'info' })))),
      a.students ? card(cardHead(t('hw.students')), filterTabs, tableBox) : null,
    ].map((n) => { if (n?.classList && !n.classList.contains('page-head')) n.classList.add('mt'); return n; });
  });
  await draw();
}
