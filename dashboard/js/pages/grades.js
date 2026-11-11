// Grade sheet per section + subject, bulk entry, inline edit.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtNum, t, tv } from '../i18n.js';
import { can, isAdmin, lookups, myId } from '../state.js';
import { alertBox, card, cardHead, checkbox, emptyState, field, formModal, input, load, pageHead, select, toast } from '../ui.js';
import { teachingOptions } from './homework.js';

export async function render(el, ctx) {
  document.title = `${t('nav.grades')} · ${t('app.name')}`;
  const enter = can('grades.enter');
  const opts = can('grades.view_all') && !enter ? await viewAllOptions() : await teachingOptions();
  const secs = [...new Map(opts.map((o) => [o.section_id, o.section_name])).entries()];
  let sectionId = ctx.query.section || secs[0]?.[0] || '';
  let subjectId = ctx.query.subject || '';
  const secSel = select(secs, { value: sectionId, placeholder: secs.length ? null : t('common.none') });
  const subSel = select([]);
  const body = h('div');
  const fillSubjects = () => {
    const subs = opts.filter((o) => o.section_id === sectionId);
    mount(subSel, subs.map((o) => h('option', { value: o.subject_id }, o.subject_name)));
    if (!subs.some((o) => o.subject_id === subjectId)) subjectId = subs[0]?.subject_id || '';
    subSel.value = subjectId;
  };
  secSel.onchange = () => { sectionId = secSel.value; fillSubjects(); draw(); };
  subSel.onchange = () => { subjectId = subSel.value; draw(); };
  fillSubjects();

  const draw = () => load(body, async () => {
    if (!sectionId || !subjectId) return emptyState(t('grades.pick'), { iconName: 'award' });
    const [section, grades] = await Promise.all([api(`/structure/sections/${sectionId}`), api(`/grades/section/${sectionId}`, { query: { subject_id: subjectId } })]);
    // columns: one per assessment (source + source_id or title + date)
    const colKey = (g) => `${g.source}|${g.source_id || `${g.title}|${g.max_score}|${String(g.created_at).slice(0, 10)}`}`;
    const cols = [];
    for (const g of grades) if (!cols.some((c) => c.key === colKey(g))) cols.push({ key: colKey(g), title: g.title, source: g.source, max: g.max_score, date: g.created_at });
    const cell = (sid, c) => grades.find((g) => g.student_user_id === sid && colKey(g) === c.key);
    const avg = (sid) => {
      const mine = grades.filter((g) => g.student_user_id === sid);
      const s = mine.reduce((a, g) => a + Number(g.score), 0); const m = mine.reduce((a, g) => a + Number(g.max_score), 0);
      return m ? Math.round((s / m) * 1000) / 10 : null;
    };
    const editCell = (g, name) => {
      const score = input({ type: 'number', min: 0, max: g.max_score, step: '0.5', value: g.score, autofocus: true });
      const comment = input({ value: g.comment || '' });
      formModal({
        title: `${g.title} · ${name}`, size: 'sm',
        body: [field(t('grades.score_of', { max: g.max_score }), score), field(t('grades.comment'), comment)],
        onSubmit: async () => { await api(`/grades/${g.id}`, { method: 'PATCH', body: { score: Number(score.value), comment: comment.value || null } }); toast(t('common.saved'), 'success'); draw(); },
      });
    };
    const sheet = section.students.length ? h('div.table-wrap', h('table.table',
      h('thead', h('tr', h('th', t('abs.student')), cols.map((c) => h('th.num', { title: `${tv('gsource', c.source)} · ${fmtDate(c.date)}` }, h('div', c.title), h('div.cell-sub', `/${fmtNum(c.max)} · ${tv('gsource', c.source)}`))), h('th.num', t('grades.average')))),
      h('tbody', section.students.map((s) => h('tr',
        h('td', h('div.cell-title', s.full_name), s.student_no ? h('div.cell-sub', `#${s.student_no}`) : null),
        cols.map((c) => {
          const g = cell(s.id, c);
          if (!g) return h('td.num.muted', '—');
          const editable = enter && (g.entered_by === myId() || isAdmin()) && ['manual', 'evaluation', 'term_report'].includes(g.source);
          return h('td.num', editable ? h('button.btn.btn-sm.btn-ghost', { type: 'button', title: g.comment || t('common.edit'), onclick: () => editCell(g, s.full_name) }, fmtNum(g.score)) : h('span', { title: g.comment || '' }, fmtNum(g.score)));
        }),
        h('td.num', (() => { const a = avg(s.id); return a == null ? '—' : h('strong', { style: { color: a < 50 ? 'var(--danger)' : null } }, `${fmtNum(a)}%`); })()))))))
      : emptyState(t('grades.no_students'), { iconName: 'users' });
    return card(cardHead(`${section.display_name} · ${subSel.selectedOptions[0]?.textContent || ''}`,
      enter ? h('button.btn.btn-primary', { type: 'button', disabled: !section.students.length, onclick: () => bulkEntry(section, draw) }, icon('plus'), t('grades.bulk')) : null),
    cols.length ? null : h('div.card-body', alertBox('info', t('grades.empty_sheet'))), sheet);
  });

  const bulkEntry = async (section, after) => {
    const semesters = await lookups.semesters().catch(() => []);
    const title = input({ required: true, placeholder: t('grades.title_ph') });
    const source = select(['manual', 'evaluation', 'term_report'].map((s) => [s, tv('gsource', s)]));
    const max = input({ type: 'number', min: 1, max: 1000, value: 20 });
    const sem = select(semesters.map((s) => [s.id, s.name]), { placeholder: t('common.none') });
    const visible = checkbox(t('grades.visible_to_parent'), { checked: true });
    const rows = section.students.map((s) => ({ s, score: input({ type: 'number', min: 0, step: '0.5', style: { width: '100px' } }), comment: input({ placeholder: t('grades.comment') }) }));
    const fillAll = input({ type: 'number', min: 0, step: '0.5', placeholder: t('grades.fill_all'), style: { width: '130px' } });
    fillAll.oninput = () => { for (const r of rows) r.score.value = fillAll.value; };
    formModal({
      title: t('grades.bulk'), size: 'lg', submitLabel: t('grades.save'),
      body: [
        h('div.form-grid', field(t('grades.assessment'), title, { required: true }), field(t('grades.source'), source), field(t('grades.max'), max, { required: true }), field(t('grades.semester'), sem), h('div.full', visible)),
        h('div.row', h('strong.grow', t('grades.scores')), fillAll),
        h('div.table-wrap', h('table.table', h('tbody', rows.map((r) => h('tr', h('td', r.s.full_name), h('td', r.score), h('td', r.comment)))))),
        h('div.small.muted', t('grades.blank_skipped')),
      ],
      onSubmit: async () => {
        const entries = rows.filter((r) => r.score.value !== '').map((r) => ({ student_user_id: r.s.id, score: Number(r.score.value), comment: r.comment.value || undefined }));
        if (!title.value.trim() || !entries.length) throw { code: 'required_fields' };
        const m = Number(max.value);
        if (entries.some((e) => e.score > m)) throw { code: 'score_above_max' };
        await api('/grades', { method: 'POST', body: { section_id: section.id, subject_id: subjectId, source: source.value, title: title.value.trim(), max_score: m, semester_id: sem.value || undefined, visible_to_parent: visible.querySelector('input').checked, entries } });
        toast(t('grades.saved', { n: entries.length }), 'success');
        after();
      },
    });
  };

  mount(el,
    pageHead(t('nav.grades'), { sub: t('grades.sub') }),
    card(h('div.filters', { style: { borderRadius: 'var(--radius)', borderBottom: 'none' } }, field(t('common.section'), secSel), field(t('common.subject'), subSel))),
    h('div.mt', body));
  await draw();
}

async function viewAllOptions() {
  const [sections, assignments] = await Promise.all([lookups.sections(), api('/teacher-assignments')]);
  const names = Object.fromEntries(sections.map((s) => [s.id, s.display_name]));
  const seen = new Set();
  return assignments.filter((a) => !seen.has(`${a.section_id}${a.subject_id}`) && seen.add(`${a.section_id}${a.subject_id}`))
    .map((a) => ({ section_id: a.section_id, section_name: names[a.section_id] || a.section_name, subject_id: a.subject_id, subject_name: a.subject_name }));
}
