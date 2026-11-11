// Exams: list, question builder, publish, attempts, manual grading, publish results.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDateTime, fmtNum, t, tv } from '../i18n.js';
import { can, isAdmin, lookups, myId } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, confirmDialog, emptyState, field, fileLink, formError, formModal, input,
  isoToLocal, load, localToIso, pageHead, select, statusBadge, table, textarea, toast, toastError,
} from '../ui.js';
import { sectionSubjectPicker, teachingOptions } from './homework.js';

const QTYPES = ['mcq', 'true_false', 'text', 'file'];

export async function list(el) {
  document.title = `${t('nav.exams')} · ${t('app.name')}`;
  const canCreate = can('exams.create');
  const sections = await lookups.sections();
  let sectionId = '';
  const box = h('div');
  const reload = () => load(box, async () => {
    let rows = await api('/exams');
    if (sectionId) rows = rows.filter((e) => e.section_id === sectionId);
    return table([
      { label: t('exam.title'), render: (e) => cellTitle(e.title, `${e.subject_name} · ${e.section_name}`) },
      { label: t('exam.window'), render: (e) => cellTitle(fmtDateTime(e.starts_at), `→ ${fmtDateTime(e.ends_at)}`) },
      { label: t('exam.duration'), render: (e) => t('exam.minutes', { n: e.duration_minutes }) },
      { label: t('users.status'), render: (e) => h('div.chips', statusBadge(e.status, 'exam_status'), e.results_published_at ? badge(t('exam.results_published'), 'success plain') : null) },
      { label: '', class: 'actions', render: (e) => h('a.btn.btn-sm', { href: `#/exams/${e.id}` }, t('common.details')) },
    ], rows, { onRow: (e) => { location.hash = `#/exams/${e.id}`; }, empty: emptyState(t('exam.empty'), { iconName: 'file', action: canCreate ? h('a.btn.btn-primary', { href: '#/exams/new' }, icon('plus'), t('exam.create')) : null }) });
  });
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { placeholder: t('common.all_sections') });
  secSel.onchange = () => { sectionId = secSel.value; reload(); };
  mount(el,
    pageHead(t('nav.exams'), { sub: t('exam.sub'), actions: canCreate ? h('a.btn.btn-primary', { href: '#/exams/new' }, icon('plus'), t('exam.create')) : null }),
    card(h('div.filters', field(t('common.section'), secSel)), box));
  await reload();
}

// ------------------------------------------------------------------ builder
export async function builder(el) {
  document.title = `${t('exam.create')} · ${t('app.name')}`;
  if (!can('exams.create')) { mount(el, emptyState(t('common.no_access'), { iconName: 'lock' })); return; }
  const opts = await teachingOptions();
  if (!opts.length) { mount(el, pageHead(t('exam.create'), { back: { href: '#/exams', label: t('nav.exams') } }), emptyState(t('hw.no_teaching'), { iconName: 'clipboard' })); return; }
  const { sec, sub } = sectionSubjectPicker(opts);
  const title = input({ maxlength: 200 });
  const instr = textarea({ rows: 2 });
  const start = new Date(Date.now() + 86400000); start.setHours(9, 0, 0, 0);
  const end = new Date(start.getTime() + 2 * 3600000);
  const startsAt = input({ type: 'datetime-local', value: isoToLocal(start) });
  const endsAt = input({ type: 'datetime-local', value: isoToLocal(end) });
  const duration = input({ type: 'number', min: 1, max: 600, value: 45 });
  const attempts = input({ type: 'number', min: 1, max: 10, value: 1 });
  const vis = select([['after_publish', t('exam.vis_after_publish')], ['immediate', t('exam.vis_immediate')]], { value: 'after_publish' });

  const questions = [];
  const qBox = h('div.stack');
  const totalEl = h('strong');
  const err = h('div');
  const newQ = (type) => ({ type, prompt: '', options: ['', ''], correct_answer: type === 'true_false' ? true : 0, points: 1 });
  const drawQs = () => {
    totalEl.textContent = t('exam.total_points', { n: fmtNum(questions.reduce((a, q) => a + (Number(q.points) || 0), 0)) });
    mount(qBox, questions.length ? questions.map((q, i) => {
      const prompt = textarea({ rows: 2, value: q.prompt, placeholder: t('exam.prompt') });
      prompt.oninput = () => { q.prompt = prompt.value; };
      const pts = input({ type: 'number', min: 0.5, step: '0.5', value: q.points, style: { width: '90px' } });
      pts.oninput = () => { q.points = Number(pts.value); drawTotal(); };
      const typeSel = select(QTYPES.map((x) => [x, tv('qtype', x)]), { value: q.type, style: { width: 'auto' } });
      typeSel.onchange = () => { Object.assign(q, newQ(typeSel.value), { prompt: q.prompt, points: q.points }); drawQs(); };
      let answer = null;
      if (q.type === 'mcq') {
        const name = `q${i}-${Math.random().toString(36).slice(2, 6)}`;
        answer = h('div.stack-sm',
          h('div.small.muted', t('exam.mark_correct')),
          q.options.map((o, oi) => {
            const radio = h('input', { type: 'radio', name, checked: q.correct_answer === oi, title: t('exam.correct') });
            radio.onchange = () => { q.correct_answer = oi; };
            const oin = input({ value: o, placeholder: t('exam.option_n', { n: oi + 1 }) });
            oin.oninput = () => { q.options[oi] = oin.value; };
            return h('div.opt-row', radio, oin, q.options.length > 2 ? h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => { q.options.splice(oi, 1); if (q.correct_answer >= q.options.length) q.correct_answer = 0; drawQs(); } }, icon('x')) : null);
          }),
          q.options.length < 10 ? h('button.btn.btn-sm', { type: 'button', onclick: () => { q.options.push(''); drawQs(); } }, icon('plus'), t('exam.add_option')) : null);
      } else if (q.type === 'true_false') {
        const name = `q${i}-tf`;
        answer = h('div.row', h('span.small.muted', t('exam.correct')), [true, false].map((v) => {
          const r = h('input', { type: 'radio', name, checked: q.correct_answer === v });
          r.onchange = () => { q.correct_answer = v; };
          return h('label.check', r, h('span', v ? t('exam.true') : t('exam.false')));
        }));
      } else {
        answer = h('div.small.muted', q.type === 'text' ? t('exam.text_hint') : t('exam.file_hint'));
      }
      return h('div.q-card',
        h('div.q-head', h('span.q-num', i + 1), typeSel, h('span.spacer'), h('label.row', { style: { gap: '.4rem' } }, h('span.small', t('exam.points')), pts),
          h('button.btn.btn-sm.btn-ghost', { type: 'button', title: t('exam.move_up'), disabled: i === 0, onclick: () => { [questions[i - 1], questions[i]] = [questions[i], questions[i - 1]]; drawQs(); } }, '↑'),
          h('button.btn.btn-sm.btn-ghost', { type: 'button', title: t('common.delete'), onclick: () => { questions.splice(i, 1); drawQs(); } }, icon('trash'))),
        prompt, answer);
    }) : emptyState(t('exam.no_questions'), { iconName: 'list' }));
  };
  const drawTotal = () => { totalEl.textContent = t('exam.total_points', { n: fmtNum(questions.reduce((a, q) => a + (Number(q.points) || 0), 0)) }); };
  questions.push(newQ('mcq'));
  drawQs();

  const save = h('button.btn.btn-primary', { type: 'button' }, icon('check'), t('exam.save_draft'));
  save.onclick = () => busy(save, async () => {
    mount(err);
    try {
      if (!sec.value || !sub.value || title.value.trim().length < 2) throw { code: 'required_fields' };
      const qs = questions.map((q) => {
        const base = { type: q.type, prompt: q.prompt.trim(), points: Number(q.points) || 1 };
        if (q.type === 'mcq') return { ...base, options: q.options.map((o) => o.trim()), correct_answer: q.correct_answer };
        if (q.type === 'true_false') return { ...base, correct_answer: q.correct_answer };
        return base;
      });
      if (!qs.length || qs.some((q) => !q.prompt || (q.options && q.options.some((o) => !o)))) throw { code: 'incomplete_questions' };
      const e = await api('/exams', {
        method: 'POST',
        body: {
          section_id: sec.value, subject_id: sub.value, title: title.value.trim(), instructions: instr.value || undefined,
          duration_minutes: Number(duration.value), starts_at: localToIso(startsAt.value), ends_at: localToIso(endsAt.value),
          max_attempts: Number(attempts.value) || 1, results_visibility: vis.value, questions: qs,
        },
      });
      toast(t('exam.saved_draft'), 'success');
      location.hash = `#/exams/${e.id}`;
    } catch (e2) { mount(err, formError(e2)); err.scrollIntoView({ block: 'center' }); }
  });

  mount(el,
    pageHead(t('exam.create'), { back: { href: '#/exams', label: t('nav.exams') }, sub: t('exam.builder_sub') }),
    h('div.stack',
      err,
      card(cardHead(t('exam.settings')), h('div.card-body', h('div.form-grid',
        field(t('common.section'), sec, { required: true }), field(t('common.subject'), sub, { required: true }),
        field(t('exam.title'), title, { required: true, full: true }),
        field(t('exam.instructions'), instr, { full: true }),
        field(t('exam.starts'), startsAt, { required: true }), field(t('exam.ends'), endsAt, { required: true }),
        field(t('exam.duration_min'), duration, { required: true }), field(t('exam.max_attempts'), attempts),
        field(t('exam.visibility'), vis, { full: true, hint: t('exam.visibility_hint') })))),
      card(cardHead(t('exam.questions'), totalEl), h('div.card-body.stack', qBox,
        h('div.row', QTYPES.map((type) => h('button.btn', { type: 'button', onclick: () => { questions.push(newQ(type)); drawQs(); } }, icon('plus'), tv('qtype', type)))))),
      h('div.row', h('span.spacer'), h('a.btn', { href: '#/exams' }, t('common.cancel')), save)));
}

// ------------------------------------------------------------------ detail
function answerView(q, value) {
  if (value === undefined || value === null || value === '') return h('span.muted', t('exam.no_answer'));
  if (q.type === 'mcq') return h('span', (q.options || [])[value] ?? String(value));
  if (q.type === 'true_false') return h('span', value === true ? t('exam.true') : value === false ? t('exam.false') : String(value));
  if (q.type === 'file') return value?.file_id ? fileLink({ id: value.file_id, name: t('exam.answer_file') }) : h('span', String(value));
  return h('div.pre', String(value));
}

function gradeAttempt(exam, attempt, after) {
  const manualQs = exam.questions.filter((q) => q.type === 'text' || q.type === 'file');
  const inputs = {};
  formModal({
    title: t('exam.grade_title', { name: attempt.student_name }), size: 'lg', submitLabel: t('exam.save_grades'),
    body: [
      h('div.row', statusBadge(attempt.status, 'attempt'), h('span.small.muted', `${t('exam.auto_score')}: ${fmtNum(attempt.auto_score ?? 0)}`)),
      exam.questions.map((q, i) => {
        const val = attempt.answers?.[q.id];
        const manual = q.type === 'text' || q.type === 'file';
        let control = null;
        if (manual) {
          inputs[q.id] = input({ type: 'number', min: 0, max: q.points, step: '0.5', value: attempt.question_scores?.[q.id] ?? '', style: { width: '110px' } });
          control = h('label.row', h('span.small', t('exam.points_of', { max: q.points })), inputs[q.id]);
        } else {
          const got = attempt.question_scores?.[q.id];
          control = badge(`${fmtNum(got ?? 0)} / ${fmtNum(q.points)}`, got ? 'success' : 'danger');
        }
        return h('div.q-card', h('div.q-head', h('span.q-num', i + 1), h('strong.grow', q.prompt), badge(tv('qtype', q.type), 'outline plain')),
          h('div.answer-box', answerView(q, val)),
          !manual ? h('div.small.muted', `${t('exam.correct')}: `, answerView(q, q.correct_answer)) : null,
          control);
      }),
      !manualQs.length ? alertBox('info', t('exam.all_auto')) : null,
    ],
    onSubmit: async () => {
      const scores = {};
      for (const q of manualQs) {
        const v = inputs[q.id].value;
        if (v === '') throw { code: 'missing_score' };
        scores[q.id] = Number(v);
      }
      await api(`/exams/attempts/${attempt.id}/grade`, { method: 'POST', body: { scores } });
      toast(t('exam.graded'), 'success');
      after();
    },
  });
}

export async function detail(el, ctx) {
  const id = ctx.params.id;
  const draw = () => load(el, async () => {
    const exam = await api(`/exams/${id}`);
    document.title = `${exam.title} · ${t('app.name')}`;
    const owner = exam.teacher_user_id === myId() || isAdmin();
    const attempts = await api(`/exams/${id}/attempts`).catch(() => []);
    const ungraded = attempts.filter((a) => a.status === 'submitted').length;
    const actions = [];
    if (owner && can('exams.create') && exam.status === 'draft') {
      actions.push(h('button.btn.btn-primary', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { if (!(await confirmDialog(t('exam.publish_confirm')))) return; try { await api(`/exams/${id}/publish`, { method: 'POST' }); toast(t('exam.published_done'), 'success'); draw(); } catch (er) { toastError(er); } }) }, icon('send'), t('exam.publish')));
    }
    if (owner && can('exams.create') && exam.status !== 'draft' && !exam.results_published_at) {
      actions.push(h('button.btn.btn-success', { type: 'button', disabled: !attempts.length, onclick: (e) => busy(e.currentTarget, async () => { if (!(await confirmDialog(t('exam.publish_results_confirm')))) return; try { const r = await api(`/exams/${id}/publish-results`, { method: 'POST' }); toast(t('exam.results_done', { n: r.published }), 'success'); draw(); } catch (er) { toastError(er); } }) }, icon('award'), t('exam.publish_results')));
    }
    return [
      pageHead(exam.title, { back: { href: '#/exams', label: t('nav.exams') }, sub: `${exam.subject_name} · ${exam.section_name}`, actions }),
      ungraded && owner ? alertBox('warning', t('exam.ungraded_hint', { n: ungraded })) : null,
      h('div.grid.grid-2',
        card(cardHead(t('exam.settings'), statusBadge(exam.status, 'exam_status')), h('div.card-body', h('dl.dl',
          h('dt', t('exam.starts')), h('dd', fmtDateTime(exam.starts_at)),
          h('dt', t('exam.ends')), h('dd', fmtDateTime(exam.ends_at)),
          h('dt', t('exam.duration')), h('dd', t('exam.minutes', { n: exam.duration_minutes })),
          h('dt', t('exam.max_attempts')), h('dd', exam.max_attempts),
          h('dt', t('exam.visibility')), h('dd', exam.results_visibility === 'immediate' ? t('exam.vis_immediate') : t('exam.vis_after_publish')),
          h('dt', t('exam.total')), h('dd', fmtNum(exam.total_points)),
          h('dt', t('exam.results')), h('dd', exam.results_published_at ? fmtDateTime(exam.results_published_at) : t('exam.not_published'))),
          exam.instructions ? h('div.quote.mt', exam.instructions) : null)),
        card(cardHead(`${t('exam.questions')} (${exam.questions.length})`), h('div.card-body.stack', exam.questions.map((q, i) => h('div.q-card',
          h('div.q-head', h('span.q-num', i + 1), h('strong.grow', q.prompt), badge(tv('qtype', q.type), 'outline plain'), badge(t('exam.pts', { n: q.points }), 'primary plain')),
          q.type === 'mcq' ? h('ol', { style: { margin: 0, paddingInlineStart: '1.2rem' } }, (q.options || []).map((o, oi) => h('li', { style: { fontWeight: oi === q.correct_answer ? 800 : 400, color: oi === q.correct_answer ? 'var(--success)' : null } }, o, oi === q.correct_answer ? ' ✓' : ''))) : null,
          q.type === 'true_false' ? h('div.small', `${t('exam.correct')}: `, q.correct_answer ? t('exam.true') : t('exam.false')) : null))))),
      card(cardHead(`${t('exam.attempts')} (${attempts.length})`), table([
        { label: t('abs.student'), render: (a) => a.student_name },
        { label: t('exam.attempt_no'), num: true, render: (a) => a.attempt_no },
        { label: t('users.status'), render: (a) => statusBadge(a.status, 'attempt') },
        { label: t('exam.submitted_at'), render: (a) => fmtDateTime(a.submitted_at) },
        { label: t('exam.auto_score'), num: true, render: (a) => fmtNum(a.auto_score) },
        { label: t('exam.manual_score'), num: true, render: (a) => fmtNum(a.manual_score) },
        { label: t('exam.total'), num: true, render: (a) => (a.total_score != null ? h('strong', `${fmtNum(a.total_score)} / ${fmtNum(exam.total_points)}`) : '—') },
        { label: '', class: 'actions', render: (a) => (can('grades.enter') && a.status !== 'in_progress' ? h('button.btn.btn-sm', { type: 'button', class: a.status === 'submitted' ? 'btn-primary' : null, onclick: () => gradeAttempt(exam, a, draw) }, icon('award'), a.status === 'submitted' ? t('exam.grade') : t('common.details')) : null) },
      ], attempts, { empty: emptyState(t('exam.no_attempts'), { iconName: 'users' }) })),
    ].map((n) => { if (n?.classList && !n.classList.contains('page-head')) n.classList.add('mt'); return n; });
  });
  await draw();
}
