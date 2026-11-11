// Attendance sheet: section + date (+ optional lecture period), quick "all present", approved absences locked.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDateLong, fmtDateTime, fmtNum, fmtTime, t, tv } from '../i18n.js';
import { can, isAdmin, lookups } from '../state.js';
import { alertBox, badge, busy, card, cardHead, emptyState, field, input, load, pageHead, select, statusBadge, toast, toastError, today } from '../ui.js';

const STATUSES = ['present', 'absent', 'late', 'excused', 'unexcused'];

export async function render(el, ctx) {
  document.title = `${t('nav.attendance')} · ${t('app.name')}`;
  const canRecord = can('attendance.record');
  const sections = await lookups.sections();
  let sectionId = ctx.query.section || sections[0]?.id || '';
  let date = ctx.query.date || today();
  let periodId = ctx.query.period || '';
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { value: sectionId });
  const dateIn = input({ type: 'date', value: date, max: today() });
  const periodSel = select([], {});
  const body = h('div');

  const loadPeriods = async () => {
    mount(periodSel, h('option', { value: '' }, t('att.full_day')));
    if (!sectionId) return;
    const periods = await api(`/timetables/section/${sectionId}`).catch(() => []);
    const dow = new Date(`${date}T12:00:00`).getDay();
    const todays = periods.filter((p) => (p.specific_date ? p.specific_date === date : p.day_of_week === dow));
    for (const p of todays) periodSel.append(h('option', { value: p.id }, `${t('abs.period_n', { n: p.period_no })} · ${p.subject_name} (${fmtTime(p.starts_at)})`));
    periodSel.value = todays.some((p) => p.id === periodId) ? periodId : '';
    periodId = periodSel.value;
  };
  secSel.onchange = async () => { sectionId = secSel.value; periodId = ''; await loadPeriods(); draw(); };
  dateIn.onchange = async () => { date = dateIn.value || today(); await loadPeriods(); draw(); };
  periodSel.onchange = () => { periodId = periodSel.value; draw(); };

  const draw = () => load(body, async () => {
    if (!sectionId) return emptyState(t('tt.no_sections'), { iconName: 'users' });
    const rows = await api(`/attendance/section/${sectionId}`, { query: { date, timetable_period_id: periodId || undefined } });
    if (!rows.length) return card(emptyState(t('grades.no_students'), { iconName: 'users' }));
    const admin = isAdmin();
    const state = rows.map((r) => {
      const approved = r.status === 'excused_approved' || r.absence_request_status === 'approved';
      return { r, status: r.status && r.status !== 'excused_approved' ? r.status : null, locked: approved, override: false, original: r.status };
    });
    const tbody = h('tbody');
    const summary = h('div.legend');
    const saveBtn = h('button.btn.btn-primary', { type: 'button', disabled: !canRecord }, icon('check'), t('att.save'));
    const drawSummary = () => {
      const c = Object.fromEntries([...STATUSES, 'excused_approved', 'none'].map((s) => [s, 0]));
      for (const s of state) { if (s.locked && !s.override) c.excused_approved++; else c[s.status || 'none']++; }
      mount(summary, [...STATUSES, 'excused_approved'].map((s) => h('span', `${tv('att', s)}: `, h('strong', fmtNum(c[s])))), c.none ? h('span', { style: { color: 'var(--warning)' } }, `${t('att.unmarked')}: `, h('strong', fmtNum(c.none))) : null);
    };
    const drawRows = () => {
      mount(tbody, state.map((s) => {
        const r = s.r;
        const readOnly = !canRecord || (s.locked && !s.override);
        const opts = h('div.att-opts', STATUSES.map((st) => h('button.att-opt', {
          type: 'button', class: `${st}${s.status === st && !(s.locked && !s.override) ? ' on' : ''}`, disabled: readOnly,
          onclick: () => { s.status = st; drawRows(); drawSummary(); },
        }, tv('att', st))));
        return h('tr', { class: s.status !== (s.original === 'excused_approved' ? null : s.original) && !(s.locked && !s.override) ? 'changed' : null },
          h('td', h('div.cell-title', r.full_name), r.recorded_at ? h('div.cell-sub', `${r.recorded_by_name || ''} · ${fmtDateTime(r.recorded_at)}`) : null),
          h('td', s.locked
            ? h('div.stack-sm', h('div.row', badge(t('att.approved_absence'), 'primary'), r.absence_reason ? h('span.small.muted', tv('reason', r.absence_reason)) : null,
              r.absence_request_id && can('absence.review') ? h('a.small', { href: `#/absence-requests/${r.absence_request_id}` }, t('common.details')) : null),
              admin && canRecord ? h('label.check.small', h('input', { type: 'checkbox', checked: s.override, onchange: (e) => { s.override = e.target.checked; if (s.override && !s.status) s.status = 'present'; drawRows(); drawSummary(); } }), h('span', t('att.override'))) : h('span.small.muted', icon('lock'), ' ', t('att.locked_hint')),
              s.override ? opts : null)
            : h('div.stack-sm', opts, r.absence_request_status && r.absence_request_status !== 'approved' ? h('div.small', statusBadge(r.absence_request_status), ' ', t('att.has_request'), r.absence_request_id && can('absence.review') ? [' ', h('a', { href: `#/absence-requests/${r.absence_request_id}` }, t('common.details'))] : null) : null)),
          h('td', r.status ? statusBadge(r.status, 'att') : h('span.muted.small', t('att.unmarked'))));
      }));
    };
    drawRows(); drawSummary();
    const allPresent = h('button.btn', { type: 'button', disabled: !canRecord }, icon('checkSquare'), t('att.all_present'));
    const markRest = h('button.btn', { type: 'button', disabled: !canRecord, onclick: () => { for (const s of state) if (!(s.locked && !s.override) && !s.status) s.status = 'present'; drawRows(); drawSummary(); } }, t('att.rest_present'));
    allPresent.onclick = () => { for (const s of state) if (!(s.locked && !s.override)) s.status = 'present'; drawRows(); drawSummary(); };
    saveBtn.onclick = () => busy(saveBtn, async () => {
      const records = state.filter((s) => s.status && !(s.locked && !s.override)).map((s) => ({ student_user_id: s.r.student_user_id, status: s.status }));
      if (!records.length) { toast(t('att.nothing'), 'error'); return; }
      try {
        const res = await api('/attendance', { method: 'POST', body: { section_id: sectionId, date, timetable_period_id: periodId || null, records } });
        const kept = res.filter((x) => x.kept === 'approved_absence').length;
        toast(kept ? t('att.saved_kept', { n: records.length - kept, k: kept }) : t('att.saved', { n: records.length }), 'success');
        draw();
      } catch (e) { toastError(e); }
    });
    return card(
      cardHead(h('div', h('h2', fmtDateLong(date)), h('div.small.muted', periodId ? periodSel.selectedOptions[0]?.textContent : t('att.full_day'))), allPresent, markRest, saveBtn),
      !canRecord ? h('div.card-body', alertBox('info', t('att.read_only'))) : null,
      h('div.card-body', { style: { paddingBottom: 0 } }, summary),
      h('div.table-wrap', h('table.table', h('thead', h('tr', h('th', t('abs.student')), h('th', t('att.mark')), h('th', t('att.saved_status')))), tbody)));
  });

  mount(el,
    pageHead(t('nav.attendance'), { sub: t('att.sub') }),
    card(h('div.filters', { style: { borderRadius: 'var(--radius)', borderBottom: 'none' } }, field(t('common.section'), secSel), field(t('tt.date'), dateIn), field(t('att.session'), periodSel))),
    h('div.mt', body));
  await loadPeriods();
  await draw();
}
