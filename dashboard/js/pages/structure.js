// Academic structure: generic CRUD tabs + sections (homeroom teacher) + teacher assignments.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtNum, t, tv } from '../i18n.js';
import { can, invalidate, isUniversity, lookups } from '../state.js';
import { alertBox, badge, busy, card, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load, pageHead, select, table, tabs, toast, toastError } from '../ui.js';

/** Field types: text | number | date | bool | ref (select from another entity). */
function entities() {
  const uni = isUniversity();
  const E = {
    'academic-years': { label: t('struct.years'), icon: 'calendar', fields: [['name', 'text', true], ['starts_on', 'date', true], ['ends_on', 'date', true], ['is_current', 'bool']] },
    semesters: { label: t('struct.semesters'), icon: 'calendar', fields: [['academic_year_id', 'ref:academic-years', true], ['name', 'text', true], ['starts_on', 'date', true], ['ends_on', 'date', true]] },
    holidays: { label: t('struct.holidays'), icon: 'calendar', fields: [['name', 'text', true], ['starts_on', 'date', true], ['ends_on', 'date', true]] },
  };
  if (uni) {
    E.colleges = { label: t('struct.colleges'), icon: 'building', fields: [['name', 'text', true]] };
    E.departments = { label: t('struct.departments'), icon: 'layers', fields: [['name', 'text', true], ['college_id', 'ref:colleges']] };
  } else {
    E.stages = { label: t('struct.stages'), icon: 'layers', fields: [['name', 'text', true], ['kind', 'enum:kindergarten,primary,basic,middle,secondary,baccalaureate,other', true, 'other'], ['sort', 'number']] };
  }
  E.classes = {
    label: uni ? t('struct.levels') : t('struct.classes'), icon: 'grid',
    fields: [['name', 'text', true], ['level', 'number', true], uni ? ['department_id', 'ref:departments'] : ['stage_id', 'ref:stages'], uni ? null : ['track', 'enum:general,scientific,literary,vocational,technical']].filter(Boolean),
  };
  E.sections = { label: t('struct.sections'), icon: 'users', custom: true };
  E.subjects = { label: t('struct.subjects'), icon: 'book', fields: [['name', 'text', true], ['code', 'text'], uni ? ['department_id', 'ref:departments'] : null, uni ? ['credits', 'number'] : null].filter(Boolean) };
  E.rooms = { label: t('struct.rooms'), icon: 'door', fields: [['name', 'text', true], ['kind', 'enum:classroom,hall,lab,other', true], ['capacity', 'number']] };
  E.courses = { label: t('struct.courses'), icon: 'file', fields: [['subject_id', 'ref:subjects', true], ['class_id', 'ref:classes'], ['semester_id', 'ref:semesters'], ['title', 'text']] };
  E.assignments = { label: t('struct.teacher_assignments'), icon: 'clipboard', custom: true };
  if (can('enrollment.manage')) E.promotion = { label: t('struct.promotion'), icon: 'award', custom: true };
  return E;
}

const refCache = {};
async function refRows(path) {
  if (!refCache[path]) refCache[path] = api(`/structure/${path}`);
  return refCache[path];
}
const refLabel = (row) => row?.display_name || row?.title || row?.name || '—';

export async function render(el, ctx) {
  document.title = `${t('nav.structure')} · ${t('app.name')}`;
  for (const k of Object.keys(refCache)) delete refCache[k];
  const E = entities();
  const tab = E[ctx.params.tab] ? ctx.params.tab : 'academic-years';
  const body = h('div');
  mount(el,
    pageHead(t('nav.structure'), { sub: isUniversity() ? t('struct.sub_university') : t('struct.sub_school') }),
    card(tabs(Object.entries(E).map(([id, d]) => ({ id, label: d.label, icon: d.icon })), tab, (id) => { location.hash = `#/structure/${id}`; }), body));
  if (tab === 'sections') await sectionsTab(body);
  else if (tab === 'assignments') await assignmentsTab(body);
  else if (tab === 'promotion') await promotionTab(body);
  else await crudTab(body, tab, E[tab]);
}

async function crudTab(el, path, def) {
  const manage = can('structure.manage');
  const refs = {};
  for (const [, type] of def.fields) if (type.startsWith('ref:')) refs[type.slice(4)] = await refRows(type.slice(4)).catch(() => []);
  const show = (row, key, type) => {
    const v = row[key];
    if (type === 'bool') return v ? badge(t('common.yes'), 'success') : h('span.muted', '—');
    if (type === 'date') return fmtDate(v);
    if (type.startsWith('ref:')) return v ? refLabel(refs[type.slice(4)].find((r) => r.id === v)) : h('span.muted', '—');
    if (type.startsWith('enum:')) return v == null || v === '' ? h('span.muted', '—') : tv(`struct.${key}`, v);
    if (key === 'level' && v === 0) return h('span', '0 ', h('span.muted.small', `(${t('struct.level_zero')})`));
    return v ?? '—';
  };
  const reload = () => load(el, async () => {
    const rows = await api(`/structure/${path}`);
    return [
      h('div.card-head', h('h3', `${def.label} (${fmtNum(rows.length)})`), manage ? h('button.btn.btn-primary', { type: 'button', onclick: () => edit(null) }, icon('plus'), t('common.add')) : null),
      table([
        ...def.fields.map(([key, type]) => ({ label: t(`struct.f_${key}`), render: (r) => show(r, key, type) })),
        manage ? {
          label: '', class: 'actions', render: (r) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
            h('button.btn.btn-sm', { type: 'button', title: t('common.edit'), onclick: () => edit(r) }, icon('edit')),
            h('button.btn.btn-sm', { type: 'button', title: t('common.delete'), onclick: () => remove(r) }, icon('trash'))),
        } : null,
      ].filter(Boolean), rows, { empty: emptyState(t('struct.empty'), { iconName: def.icon }) }),
    ];
  });
  const remove = async (r) => {
    if (!(await confirmDialog(t('struct.delete_confirm', { name: refLabel(r) }), { danger: true, okLabel: t('common.delete') }))) return;
    try { await api(`/structure/${path}/${r.id}`, { method: 'DELETE' }); invalidate(); toast(t('common.deleted'), 'success'); reload(); } catch (e) { toastError(e); }
  };
  const edit = (row) => {
    const controls = {};
    const fields = def.fields.map(([key, type, required, dflt]) => {
      let c;
      const v = row?.[key];
      if (type === 'bool') { c = checkbox(t(`struct.f_${key}`), { checked: v }); controls[key] = () => c.querySelector('input').checked; return h('div.full', c); }
      if (type.startsWith('ref:')) c = select(refs[type.slice(4)].map((r) => [r.id, refLabel(r)]), { value: v || '', placeholder: required ? t('common.choose') : t('common.none') });
      else if (type.startsWith('enum:')) {
        const opts = type.slice(5).split(',');
        c = select(opts.map((x) => [x, tv(`struct.${key}`, x)]), required ? { value: v || dflt || opts[0] } : { value: v || '', placeholder: t('common.none') });
      } else c = input({ type: type === 'number' ? 'number' : type === 'date' ? 'date' : 'text', value: v ?? '', required: Boolean(required), min: key === 'level' ? 0 : null });
      controls[key] = () => {
        const raw = c.value;
        if (type === 'number') return raw === '' ? (required ? undefined : null) : Number(raw);
        if (type.startsWith('ref:') || type.startsWith('enum:')) return raw || null;
        return raw === '' ? (row ? null : undefined) : raw;
      };
      return field(t(`struct.f_${key}`), c, { required, hint: key === 'level' && path === 'classes' && !isUniversity() ? t('struct.level_hint') : null });
    });
    formModal({
      title: row ? `${t('common.edit')} · ${def.label}` : `${t('common.add')} · ${def.label}`,
      body: h('div.form-grid', fields),
      onSubmit: async () => {
        const body = {};
        for (const [key] of def.fields) { const v = controls[key](); if (v !== undefined) body[key] = v; }
        // nullable text columns: send null only on edit
        for (const k of Object.keys(body)) if (body[k] === null && def.fields.find((f) => f[0] === k)?.[2]) delete body[k];
        await api(row ? `/structure/${path}/${row.id}` : `/structure/${path}`, { method: row ? 'PATCH' : 'POST', body });
        invalidate();
        delete refCache[path];
        toast(t('common.saved'), 'success');
        reload();
      },
    });
  };
  await reload();
}

async function sectionsTab(el) {
  const manage = can('structure.manage');
  const [classes, teachers] = await Promise.all([refRows('classes'), lookups.teachers().catch(() => [])]);
  const reload = () => load(el, async () => {
    invalidate('sections');
    const rows = await lookups.sections();
    return [
      h('div.card-head', h('h3', `${t('struct.sections')} (${fmtNum(rows.length)})`), manage ? h('button.btn.btn-primary', { type: 'button', onclick: () => edit(null) }, icon('plus'), t('common.add')) : null),
      table([
        { label: t('struct.section'), render: (s) => cellTitle(s.display_name, s.stage_name || s.department_name) },
        { label: t('struct.homeroom'), render: (s) => s.homeroom_teacher_name || h('span.muted', '—') },
        { label: t('struct.students'), num: true, render: (s) => h('a', { href: `#/users?section_id=${s.id}&role=student` }, fmtNum(s.student_count)) },
        {
          label: '', class: 'actions', render: (s) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
            h('a.btn.btn-sm', { href: `#/timetable?section=${s.id}` }, icon('calendar'), t('nav.timetable')),
            manage ? h('button.btn.btn-sm', { type: 'button', onclick: () => edit(s) }, icon('edit')) : null,
            manage ? h('button.btn.btn-sm', { type: 'button', onclick: () => remove(s) }, icon('trash')) : null),
        },
      ], rows, { empty: emptyState(t('struct.empty'), { iconName: 'users' }) }),
    ];
  });
  const remove = async (s) => {
    if (!(await confirmDialog(t('struct.delete_confirm', { name: s.display_name }), { danger: true, okLabel: t('common.delete') }))) return;
    try { await api(`/structure/sections/${s.id}`, { method: 'DELETE' }); toast(t('common.deleted'), 'success'); reload(); } catch (e) { toastError(e); }
  };
  const edit = (s) => {
    const cls = select(classes.map((c) => [c.id, c.name]), { value: s?.class_id || '', placeholder: t('common.choose') });
    const name = input({ value: s?.name || '', placeholder: 'A' });
    const home = select(teachers.map((u) => [u.id, u.full_name]), { value: s?.homeroom_teacher_id || '', placeholder: t('common.none') });
    formModal({
      title: s ? t('struct.edit_section') : t('struct.add_section'),
      body: h('div.form-grid', field(isUniversity() ? t('struct.f_level') : t('struct.f_class_id'), cls, { required: true }), field(t('struct.f_name'), name, { required: true }), field(t('struct.homeroom'), home, { full: true })),
      onSubmit: async () => {
        const body = { class_id: cls.value, name: name.value.trim(), homeroom_teacher_id: home.value || null };
        await api(s ? `/structure/sections/${s.id}` : '/structure/sections', { method: s ? 'PATCH' : 'POST', body });
        toast(t('common.saved'), 'success');
        reload();
      },
    });
  };
  await reload();
}

async function assignmentsTab(el) {
  const manage = can('enrollment.manage');
  const [teachers, sections, subjects] = await Promise.all([lookups.teachers().catch(() => []), lookups.sections(), lookups.subjects()]);
  let teacherFilter = '';
  const listBox = h('div');
  const reload = () => load(listBox, async () => {
    const rows = await api('/teacher-assignments', { query: { teacher_id: teacherFilter } });
    return table([
      { label: t('struct.teacher'), render: (r) => h('a', { href: `#/users/${r.teacher_user_id}` }, r.teacher_name) },
      { label: t('struct.section'), key: 'section_name' },
      { label: t('common.subject'), key: 'subject_name' },
      { label: t('struct.planned_assignments'), num: true, render: (r) => r.planned_assignments ?? '—' },
      { label: t('struct.planned_exams'), num: true, render: (r) => r.planned_exams ?? '—' },
      manage ? {
        label: '', class: 'actions', render: (r) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
          h('button.btn.btn-sm', { type: 'button', title: t('common.edit'), onclick: () => edit(r) }, icon('edit')),
          h('button.btn.btn-sm', { type: 'button', title: t('common.delete'), onclick: async () => { if (await confirmDialog(t('struct.unassign_confirm', { name: r.teacher_name, subject: r.subject_name, section: r.section_name }), { danger: true, okLabel: t('common.delete') })) { try { await api(`/teacher-assignments/${r.id}`, { method: 'DELETE' }); invalidate(); reload(); } catch (e) { toastError(e); } } } }, icon('trash'))),
      } : null,
    ].filter(Boolean), rows, { empty: emptyState(t('struct.no_assignments'), { iconName: 'clipboard' }) });
  });
  const edit = (r) => {
    const te = select(teachers.map((u) => [u.id, u.full_name]), { value: r?.teacher_user_id || teacherFilter || '', placeholder: t('common.choose'), disabled: Boolean(r) });
    const se = select(sections.map((s) => [s.id, s.display_name]), { value: r?.section_id || '', placeholder: t('common.choose'), disabled: Boolean(r) });
    const su = select(subjects.map((s) => [s.id, s.name]), { value: r?.subject_id || '', placeholder: t('common.choose'), disabled: Boolean(r) });
    const pa = input({ type: 'number', min: 0, value: r?.planned_assignments ?? '' });
    const pe = input({ type: 'number', min: 0, value: r?.planned_exams ?? '' });
    formModal({
      title: r ? t('struct.edit_assignment') : t('struct.add_assignment'),
      body: h('div.form-grid',
        field(t('struct.teacher'), te, { required: true, full: true }), field(t('struct.section'), se, { required: true }), field(t('common.subject'), su, { required: true }),
        field(t('struct.planned_assignments'), pa, { hint: t('struct.plan_hint') }), field(t('struct.planned_exams'), pe)),
      onSubmit: async () => {
        await api('/teacher-assignments', {
          method: 'POST',
          body: { teacher_user_id: te.value, section_id: se.value, subject_id: su.value, planned_assignments: pa.value === '' ? undefined : Number(pa.value), planned_exams: pe.value === '' ? undefined : Number(pe.value) },
        });
        invalidate();
        toast(t('common.saved'), 'success');
        reload();
      },
    });
  };
  const tf = select(teachers.map((u) => [u.id, u.full_name]), { placeholder: t('struct.all_teachers') });
  tf.onchange = () => { teacherFilter = tf.value; reload(); };
  mount(el,
    h('div.filters', field(t('struct.teacher'), tf), h('span.spacer'), manage ? h('button.btn.btn-primary', { type: 'button', onclick: () => edit(null) }, icon('plus'), t('struct.add_assignment')) : null),
    h('div.card-body.small.muted', icon('info'), ' ', t('struct.assignments_hint')),
    listBox);
  await reload();
}

// ------------------------------------------------------------------ end-of-year promotion
async function promotionTab(el) {
  const sections = await lookups.sections();
  const from = select(sections.map((s) => [s.id, `${s.display_name} (${fmtNum(s.student_count)})`]), { placeholder: t('common.choose') });
  const to = select(sections.map((s) => [s.id, s.display_name]), { placeholder: t('common.choose') });
  const grad = checkbox(t('struct.graduate'));
  const gradCb = grad.querySelector('input');
  gradCb.onchange = () => { to.disabled = gradCb.checked; drawSummary(); };
  const listBox = h('div');
  const summary = h('div');
  const result = h('div');
  let students = [];
  const held = new Set();
  const drawSummary = () => mount(summary, students.length ? alertBox('info', t(gradCb.checked ? 'struct.promo_summary_grad' : 'struct.promo_summary', {
    moved: fmtNum(students.length - held.size), held: fmtNum(held.size), to: to.selectedOptions[0]?.value ? to.selectedOptions[0].textContent : '…',
  })) : null);
  const drawList = () => mount(listBox, students.length ? h('div.table-wrap', h('table.table',
    h('thead', h('tr', h('th', t('abs.student')), h('th', t('users.student_no')), h('th', t('struct.hold_back')))),
    h('tbody', students.map((u) => h('tr', { class: held.has(u.id) ? 'row-warn' : null },
      h('td', h('strong', u.full_name)), h('td', u.student_no || '—'),
      h('td', h('label.check', h('input', { type: 'checkbox', checked: held.has(u.id), onchange: (e) => { if (e.target.checked) held.add(u.id); else held.delete(u.id); drawList(); drawSummary(); } }), h('span', t('struct.stays')))))))))
    : from.value ? emptyState(t('struct.no_students_section'), { iconName: 'users' }) : emptyState(t('struct.promo_pick'), { iconName: 'award' }));
  from.onchange = async () => {
    held.clear();
    mount(result);
    const sec = sections.find((s) => s.id === from.value);
    // suggest the same section letter in the next class level
    const next = sec && sections.find((s) => s.level === sec.level + 1 && s.name === sec.name) || (sec && sections.find((s) => s.level === sec.level + 1));
    if (next && !to.value) to.value = next.id;
    students = from.value ? await api('/users', { query: { role: 'student', section_id: from.value } }).catch(() => []) : [];
    drawList(); drawSummary();
  };
  to.onchange = drawSummary;
  const run = h('button.btn.btn-primary', {
    type: 'button',
    onclick: (e) => busy(e.currentTarget, async () => {
      if (!from.value || (!gradCb.checked && !to.value)) { toast(t('struct.promo_missing'), 'error'); return; }
      if (!gradCb.checked && to.value === from.value) { toast(t('struct.promo_same'), 'error'); return; }
      const msg = gradCb.checked ? t('struct.promo_confirm_grad', { n: fmtNum(students.length - held.size) }) : t('struct.promo_confirm', { n: fmtNum(students.length - held.size), to: to.selectedOptions[0].textContent });
      if (!(await confirmDialog(msg, { okLabel: t('struct.promote') }))) return;
      try {
        const r = await api('/structure/promote', { method: 'POST', body: { from_section_id: from.value, to_section_id: gradCb.checked ? undefined : to.value, graduate: gradCb.checked, hold_back: [...held] } });
        invalidate('sections');
        mount(result, alertBox('success', t('struct.promo_done', { moved: fmtNum(r.moved), held: fmtNum(r.held_back) })));
        toast(t('common.saved'), 'success');
        students = await api('/users', { query: { role: 'student', section_id: from.value } }).catch(() => []);
        held.clear(); drawList(); drawSummary();
      } catch (er) { toastError(er); }
    }),
  }, icon('award'), t('struct.promote'));
  mount(el,
    h('div.filters', field(t('struct.promo_from'), from), field(t('struct.promo_to'), to), h('div.field', { style: { justifyContent: 'flex-end' } }, grad), h('span.spacer'), run),
    h('div.card-body.stack', h('div.small.muted', icon('info'), ' ', t('struct.promo_hint')), result, summary, listBox));
  drawList();
}
