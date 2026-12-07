// Weekly timetable grid per section + one-off date changes. Clashes (409) are shown in the dialog.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { dayName, fmtDate, fmtDateLong, fmtNum, fmtTime, t } from '../i18n.js';
import { can, isTeacher, lookups } from '../state.js';
import { hue } from './autoschedule.js';
import { periodMarks, subBadge } from './substitutions.js';
import { alertBox, badge, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load, pageHead, select, table, toast, toastError, today } from '../ui.js';

const DEFAULT_TIMES = ['08:00', '08:50', '09:40', '10:40', '11:30', '12:20', '13:10', '14:00'];
const addMin = (hm, m) => { const [a, b] = hm.split(':').map(Number); const x = a * 60 + b + m; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };

export async function render(el, ctx) {
  document.title = `${t('nav.timetable')} · ${t('app.name')}`;
  const manage = can('timetable.manage');
  const sections = await lookups.sections();
  let sectionId = ctx.query.section || sections[0]?.id || '';
  let weekend = false;
  // optional date: mark that weekday's lessons with substitutions / one-off changes of the date
  const qDate = /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date || '') ? ctx.query.date : '';
  const seeSubs = can('timetable.manage', 'monitoring.view');
  const dateIn = input({ type: 'date', value: qDate, 'aria-label': t('tt.show_date') });
  dateIn.onchange = () => draw();
  const secSel = select(sections.map((s) => [s.id, s.display_name]), { value: sectionId, placeholder: sections.length ? null : t('common.none') });
  const body = h('div.stack');
  const weekendCb = checkbox(t('tt.show_weekend'), { onchange: (e) => { weekend = e.target.checked; draw(); } });
  secSel.onchange = () => { sectionId = secSel.value; history.replaceState(null, '', `#/timetable?section=${sectionId}`); draw(); };

  let refs = null;
  const getRefs = async () => {
    if (!refs) {
      const [subjects, teachers, rooms] = await Promise.all([lookups.subjects(), lookups.teachers().catch(() => []), lookups.rooms().catch(() => [])]);
      refs = { subjects, teachers, rooms };
    }
    return refs;
  };

  const periodDialog = async (p, preset = {}) => {
    const { subjects, teachers, rooms } = await getRefs();
    const oneOff = Boolean(p?.specific_date || preset.specific_date !== undefined);
    const day = select([0, 1, 2, 3, 4, 5, 6].map((d) => [d, dayName(d)]), { value: String(p?.day_of_week ?? preset.day_of_week ?? 0) });
    const date = input({ type: 'date', value: p?.specific_date || preset.specific_date || today(1), min: today() });
    const no = input({ type: 'number', min: 1, max: 20, value: p?.period_no ?? preset.period_no ?? 1, required: true });
    const subj = select(subjects.map((s) => [s.id, s.name]), { value: p?.subject_id || '', placeholder: t('common.choose') });
    const teacher = select(teachers.map((u) => [u.id, u.full_name]), { value: p?.teacher_user_id || '', placeholder: t('common.none') });
    const room = select(rooms.map((r) => [r.id, r.name]), { value: p?.room_id || '', placeholder: t('common.none') });
    const start = input({ type: 'time', value: fmtTime(p?.starts_at) || DEFAULT_TIMES[(Number(no.value) - 1) % 8] || '08:00', required: true });
    const end = input({ type: 'time', value: fmtTime(p?.ends_at) || addMin(start.value, 45), required: true });
    no.onchange = () => { if (!p) { start.value = DEFAULT_TIMES[(Number(no.value) - 1) % 8] || start.value; end.value = addMin(start.value, 45); } };
    const m = formModal({
      title: p ? t('tt.edit_period') : oneOff ? t('tt.add_change') : t('tt.add_period'),
      body: [
        oneOff ? alertBox('info', t('tt.one_off_hint')) : null,
        h('div.form-grid',
          oneOff ? field(t('tt.date'), date, { required: true }) : field(t('tt.day'), day, { required: true }),
          field(t('tt.period'), no, { required: true }),
          field(t('tt.subject'), subj, { required: true }),
          field(t('tt.teacher'), teacher),
          field(t('tt.room'), room),
          h('div.row', field(t('tt.starts'), start), field(t('tt.ends'), end))),
        p?.locked ? alertBox('info', icon('lock'), ' ', t('tt.locked_hint')) : null,
        p ? h('div.row', h('button.btn.btn-sm', { type: 'button', style: { color: 'var(--danger)' }, onclick: () => { m.close(); removePeriod(p); } }, icon('trash'), t('tt.delete_period'))) : null,
      ],
      onSubmit: async () => {
        if (!subj.value) throw { code: 'required_fields' };
        const body = {
          period_no: Number(no.value), subject_id: subj.value, teacher_user_id: teacher.value || null, room_id: room.value || null,
          starts_at: start.value, ends_at: end.value,
          ...(oneOff ? { specific_date: date.value, day_of_week: null } : { day_of_week: Number(day.value), specific_date: null }),
        };
        // 409 teacher_clash / room_clash / period_exists are shown inside the dialog (with the clashing class)
        if (p) await api(`/timetables/periods/${p.id}`, { method: 'PATCH', body });
        else await api(`/timetables/section/${sectionId}/periods`, { method: 'POST', body });
        toast(t('tt.saved_notified'), 'success');
        draw();
      },
    });
  };

  const removePeriod = async (p) => {
    if (!(await confirmDialog(t('tt.delete_confirm', { n: p.period_no, subject: p.subject_name }), { danger: true, okLabel: t('common.delete') }))) return;
    try { await api(`/timetables/periods/${p.id}`, { method: 'DELETE' }); toast(t('common.deleted'), 'success'); draw(); } catch (e) { toastError(e); }
  };

  const draw = () => load(body, async () => {
    if (!sectionId) return emptyState(t('tt.no_sections'), { iconName: 'calendar' });
    const onDate = dateIn.value || '';
    const [periods, subs] = await Promise.all([
      api(`/timetables/section/${sectionId}`),
      onDate && seeSubs ? api('/substitutions', { query: { date: onDate } }).catch(() => []) : [],
    ]);
    const onDow = onDate ? new Date(`${onDate}T12:00:00`).getDay() : null;
    const subOf = (p) => subs.find((x) => x.timetable_period_id === p.id && x.status !== 'cancelled');
    const changedOn = (n) => periods.find((x) => x.specific_date === onDate && (x.period_no === n || x.replaces_day));
    const weekly = periods.filter((p) => !p.specific_date);
    const changes = periods.filter((p) => p.specific_date).sort((a, b) => a.specific_date.localeCompare(b.specific_date) || a.period_no - b.period_no);
    const days = weekend || weekly.some((p) => p.day_of_week > 4) ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4];
    const maxNo = Math.max(7, ...weekly.map((p) => p.period_no));
    const grid = h('div.tt', { style: { gridTemplateColumns: `56px repeat(${days.length}, minmax(120px, 1fr))` } },
      h('div'), days.map((d) => h('div.tt-h', { class: d === onDow ? 'on-date' : null }, dayName(d), d === onDow ? h('div.small', fmtDate(onDate)) : null)));
    for (let n = 1; n <= maxNo; n++) {
      grid.append(h('div.tt-p', n));
      for (const d of days) {
        const p = weekly.find((x) => x.day_of_week === d && x.period_no === n);
        if (p) {
          const sub = d === onDow ? subOf(p) : null;
          const changed = d === onDow ? changedOn(n) : null;
          grid.append(h('button.tt-cell.filled', {
            type: 'button', class: [manage ? 'can-edit' : '', p.locked ? 'locked' : '', d === onDow ? 'on-date' : '', changed ? 'replaced' : ''].filter(Boolean).join(' ') || null,
            title: manage ? t('common.edit') : '', style: `--subj-hue: ${hue(p.subject_name)}`,
            onclick: manage ? () => periodDialog(p) : null,
          }, h('span.subj', p.subject_name, p.locked ? h('span.lock-ic', { title: t('tt.locked') }, icon('lock')) : null),
          h('span', p.teacher_name || h('span.muted', t('tt.no_teacher'))), h('span.small.muted', p.room_name || ''), h('span.time', `${fmtTime(p.starts_at)} – ${fmtTime(p.ends_at)}`),
          sub ? h('span.tt-sub', subBadge(sub.status), sub.substitute_name ? h('span.small', sub.substitute_name) : null) : null,
          changed ? h('span.tt-sub', h('span.badge.violet', t('tt.changed_on_date', { subject: changed.subject_name }))) : null));
        } else {
          grid.append(manage
            ? h('button.tt-cell.can-edit.empty-cell', { type: 'button', 'aria-label': t('tt.add_period'), onclick: () => periodDialog(null, { day_of_week: d, period_no: n }) }, h('span.tt-add', icon('plus')))
            : h('div.tt-cell.empty-cell'));
        }
      }
    }
    return [
      onDate && seeSubs && subs.length ? alertBox('info', t('tt.subs_on_date', { n: fmtNum(subs.filter((x) => x.status !== 'cancelled').length), date: fmtDateLong(onDate) }), ' ', h('a', { href: `#/substitutions?date=${onDate}` }, t('nav.substitutions'))) : null,
      card(cardHead(t('tt.weekly'), weekendCb, manage ? h('button.btn.btn-primary.btn-sm', { type: 'button', onclick: () => periodDialog(null) }, icon('plus'), t('tt.add_period')) : null),
        h('div.card-body', weekly.length || manage ? h('div.tt-wrap', grid) : emptyState(t('tt.empty'), { iconName: 'calendar' }),
          h('div.row.mt.small.muted', manage ? h('span', icon('info'), ' ', t('tt.notify_hint')) : null, weekly.some((x) => x.locked) ? h('span', icon('lock'), ' ', t('tt.locked_legend')) : null))),
      card(cardHead(t('tt.changes'), manage ? h('button.btn.btn-sm', { type: 'button', onclick: () => periodDialog(null, { specific_date: today(1) }) }, icon('plus'), t('tt.add_change')) : null),
        table([
          { label: t('tt.date'), render: (p) => h('strong', fmtDateLong(p.specific_date)) },
          { label: t('tt.period'), render: (p) => p.period_no },
          { label: t('tt.time'), render: (p) => h('span.ltr', `${fmtTime(p.starts_at)}–${fmtTime(p.ends_at)}`) },
          { label: t('tt.subject'), render: (p) => cellTitle(p.subject_name, p.teacher_name) },
          { label: t('tt.room'), render: (p) => p.room_name || '—' },
          { label: '', render: (p) => (p.specific_date < today() ? badge(t('tt.past'), '') : badge(t('tt.upcoming'), 'info')) },
          manage ? { label: '', class: 'actions', render: (p) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } }, h('button.btn.btn-sm', { type: 'button', onclick: () => periodDialog(p) }, icon('edit')), h('button.btn.btn-sm', { type: 'button', onclick: () => removePeriod(p) }, icon('trash'))) } : null,
        ].filter(Boolean), changes, { empty: emptyState(t('tt.no_changes'), { iconName: 'calendar', text: t('tt.one_off_hint') }) })),
      manage && weekly.length ? h('div.row', h('span.spacer'), h('span.small.muted', t('tt.delete_hint'))) : null,
    ];
  });

  const myDay = isTeacher() ? h('div') : null;
  mount(el,
    pageHead(t('nav.timetable'), {
      sub: manage ? t('tt.sub_manage') : t('tt.sub_view'),
      actions: [
        manage ? h('a.btn', { href: '#/autoschedule', style: { alignSelf: 'flex-end' } }, icon('zap'), t('nav.autoschedule')) : null,
        field(t('tt.show_date'), dateIn, { hint: t('tt.show_date_hint') }),
        field(t('common.section'), secSel),
      ],
    }),
    myDay, body);
  if (myDay) myDayCard(myDay, qDate || today());
  await draw();
}

/** A teacher's own day (/timetables/my): own lessons, covers for colleagues, own lessons taken by a substitute. */
export function myDayCard(el, date) {
  const dateIn = input({ type: 'date', value: date, 'aria-label': t('tt.date') });
  const box = h('div');
  const draw = () => load(box, async () => {
    const my = await api('/timetables/my', { query: { date: dateIn.value || today() } });
    return table([
      { label: t('tt.period'), render: (p) => h('div', h('strong', p.period_no), h('div.cell-sub', h('span.ltr', `${fmtTime(p.starts_at)}–${fmtTime(p.ends_at)}`))) },
      { label: t('tt.subject'), render: (p) => cellTitle(p.subject_name, p.section_name) },
      { label: t('tt.room'), render: (p) => p.room_name || '—' },
      { label: '', render: (p) => periodMarks(p) },
    ], my.periods, { rowClass: (p) => (p.is_substitution ? 'row-cover' : p.teacher_absent ? 'row-muted' : ''), empty: emptyState(t('overview.no_periods'), { iconName: 'calendar' }) });
  });
  dateIn.onchange = draw;
  mount(el, card(cardHead(t('tt.my_day'), dateIn), box));
  return draw();
}
