// Room & lab bookings: day availability per room (bookings + timetable lessons), booking with conflicts shown,
// approval / rejection / cancellation, settings.
import { refreshBadges } from '../app.js';
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDate, fmtDateLong, fmtNum, fmtTime, t, tv } from '../i18n.js';
import { can, myId } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, checkbox, confirmDialog, emptyState, field, formModal, input, load,
  pageHead, select, table, tabs, textarea, toast, toastError, today,
} from '../ui.js';

const TONE = { pending: 'warning', approved: 'success', rejected: 'danger', cancelled: '' };
const DAY_START = 7 * 60; const DAY_END = 18 * 60;
const mins = (hm) => { const [a, b] = String(hm).split(':').map(Number); return a * 60 + b; };
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const bookingBadge = (s) => badge(tv('book.status', s), TONE[s] ?? '');

export async function render(el, ctx) {
  document.title = `${t('nav.bookings')} · ${t('app.name')}`;
  const manage = can('bookings.manage');
  let tab = ['day', 'requests', 'mine', 'settings'].includes(ctx.query.tab) ? ctx.query.tab : 'day';
  let date = /^\d{4}-\d{2}-\d{2}$/.test(ctx.query.date || '') ? ctx.query.date : today();
  const tabsBox = h('div'); const body = h('div');
  const draw = () => {
    mount(tabsBox, tabs([
      { id: 'day', label: t('book.tab_day'), icon: 'calendar' },
      manage ? { id: 'requests', label: t('book.tab_requests'), icon: 'inbox' } : null,
      { id: 'mine', label: t('book.tab_mine'), icon: 'user' },
      can('institution.settings') ? { id: 'settings', label: t('nav.settings'), icon: 'settings' } : null,
    ].filter(Boolean), tab, (id) => { tab = id; history.replaceState(null, '', `#/bookings?tab=${id}`); draw(); }));
    if (tab === 'day') dayTab(body, () => date, (d) => { date = d; });
    else if (tab === 'requests') listTab(body, { status: 'pending' });
    else if (tab === 'mine') listTab(body, { mine: 'true', from: today() });
    else settingsTab(body);
  };
  mount(el, pageHead(t('nav.bookings'), {
    sub: t('book.sub'),
    actions: h('button.btn.btn-primary', { type: 'button', onclick: () => bookDialog({ date }, draw) }, icon('plus'), t('book.new')),
  }), card(tabsBox, body));
  draw();
}

async function dayTab(el, getDate, setDate) {
  const dateIn = input({ type: 'date', value: getDate() });
  const kind = select(['classroom', 'lab', 'hall', 'other'].map((k) => [k, tv('struct.kind', k)]), { placeholder: t('book.all_rooms') });
  const box = h('div'); const listBox = h('div');
  const reload = () => load(box, async () => {
    setDate(dateIn.value || today());
    const [av, list] = await Promise.all([
      api('/bookings/availability', { query: { date: dateIn.value || today(), kind: kind.value } }),
      api('/bookings', { query: { date: dateIn.value || today(), status: 'pending,approved' } }),
    ]);
    mount(listBox, bookingTable(list, reload));
    if (!av.rooms.length) return emptyState(t('book.no_rooms'), { iconName: 'door', action: h('a.btn', { href: '#/structure/rooms' }, t('struct.rooms')) });
    const hours = []; for (let m = DAY_START; m <= DAY_END; m += 60) hours.push(m);
    const span = DAY_END - DAY_START;
    const pos = (s, e) => {
      const a = Math.max(DAY_START, mins(s)); const b = Math.min(DAY_END, mins(e));
      return { insetInlineStart: `${((a - DAY_START) / span) * 100}%`, width: `${Math.max(0.8, ((b - a) / span) * 100)}%` };
    };
    return h('div.rt-wrap', h('div.rt',
      h('div.rt-row.rt-head', h('div.rt-room'), h('div.rt-track', hours.map((m) => h('span.rt-hour', { style: { insetInlineStart: `${((m - DAY_START) / span) * 100}%` } }, hhmm(m))))),
      av.rooms.map((r) => h('div.rt-row',
        h('div.rt-room', h('strong', r.name), h('div.small.muted', `${tv('struct.kind', r.kind)}${r.capacity ? ` · ${fmtNum(r.capacity)}` : ''}`)),
        h('div.rt-track', {
          title: t('book.click_to_book'),
          onclick: (e) => {
            if (e.target.closest('.rt-busy')) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
            const frac = rtl ? (rect.right - e.clientX) / rect.width : (e.clientX - rect.left) / rect.width;
            const start = Math.round((DAY_START + frac * span) / 30) * 30;
            bookDialog({ room_id: r.id, date: dateIn.value, starts_at: hhmm(start), ends_at: hhmm(start + 60) }, reload);
          },
        }, r.busy.map((b) => h(`div.rt-busy.${b.source === 'timetable' ? 'lesson' : b.status}`, { style: pos(b.starts_at, b.ends_at), title: `${b.starts_at}–${b.ends_at} · ${b.source === 'timetable' ? b.subject_name : `${b.purpose} (${b.booked_by_name})`}` },
          h('span', b.source === 'timetable' ? b.subject_name : b.purpose))))))),
    h('div.legend.mt', h('span', h('i', { style: { background: '#cbd5e1' } }), t('book.lesson')), h('span', h('i', { style: { background: '#0f766e' } }), tv('book.status', 'approved')), h('span', h('i', { style: { background: '#f59e0b' } }), tv('book.status', 'pending')), h('span.muted', t('book.click_to_book'))));
  });
  dateIn.onchange = reload; kind.onchange = reload;
  const shift = (n) => { const d = new Date(`${dateIn.value || today()}T12:00:00`); d.setDate(d.getDate() + n); dateIn.value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; reload(); };
  mount(el,
    h('div.filters', h('button.btn.btn-icon', { type: 'button', 'aria-label': t('sub.prev_day'), onclick: () => shift(-1) }, icon('back', 'flip-rtl')), field(t('tt.date'), dateIn), h('button.btn.btn-icon', { type: 'button', 'aria-label': t('sub.next_day'), onclick: () => shift(1) }, icon('chevron', 'flip-rtl')), field(t('struct.f_kind'), kind)),
    h('div.card-body', box),
    h('div.card-head', h('h3', t('book.day_bookings'))), listBox);
  await reload();
}

function bookingTable(rows, after) {
  const manage = can('bookings.manage');
  const act = (b, what) => async () => {
    let note;
    if (what === 'reject') {
      const n = textarea({ rows: 2 });
      return formModal({
        title: `${t('book.reject')} · ${b.room_name}`, size: 'sm', submitClass: 'btn-danger', submitLabel: t('book.reject'), body: [field(t('adm.note'), n, { required: true })],
        onSubmit: async () => { if (n.value.trim().length < 2) throw { code: 'note_required' }; await api(`/bookings/${b.id}/reject`, { method: 'POST', body: { note: n.value.trim() } }); after(); refreshBadges(); },
      });
    }
    if (what === 'cancel' && !(await confirmDialog(t('book.cancel_confirm'), { danger: true, okLabel: t('book.cancel') }))) return null;
    try { await api(`/bookings/${b.id}/${what}`, { method: 'POST', body: note ? { note } : {} }); toast(t('common.saved'), 'success'); after(); refreshBadges(); } catch (e) { toastError(e); }
    return null;
  };
  return table([
    { label: t('book.room'), render: (b) => cellTitle(b.room_name, tv('struct.kind', b.room_kind)) },
    { label: t('tt.date'), render: (b) => h('div', fmtDate(b.booking_date), h('div.cell-sub', h('span.ltr', `${fmtTime(b.starts_at)}–${fmtTime(b.ends_at)}`))) },
    { label: t('book.purpose'), render: (b) => b.purpose },
    { label: t('book.by'), render: (b) => b.booked_by_name },
    { label: t('abs.status'), render: (b) => h('div', bookingBadge(b.status), b.decision_note ? h('div.cell-sub', b.decision_note) : null) },
    {
      label: '', class: 'actions', render: (b) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } },
        manage && b.status === 'pending' ? [h('button.btn.btn-sm.btn-success', { type: 'button', onclick: act(b, 'approve') }, icon('check'), t('book.approve')), h('button.btn.btn-sm.btn-danger', { type: 'button', onclick: act(b, 'reject') }, icon('x'), t('book.reject'))] : null,
        ['pending', 'approved'].includes(b.status) && (manage || b.booked_by === myId()) ? h('button.btn.btn-sm', { type: 'button', onclick: act(b, 'cancel') }, icon('ban'), t('book.cancel')) : null),
    },
  ], rows, { empty: emptyState(t('book.none'), { iconName: 'door' }) });
}

async function listTab(el, query) {
  const box = h('div');
  const reload = () => load(box, async () => bookingTable(await api('/bookings', { query }), reload));
  mount(el, box);
  await reload();
}

async function bookDialog(preset, after) {
  const rooms = await api('/structure/rooms').catch(() => []);
  const room = select(rooms.map((r) => [r.id, `${r.name} · ${tv('struct.kind', r.kind)}`]), { value: preset.room_id || '', placeholder: t('common.choose') });
  const date = input({ type: 'date', value: preset.date || today(), min: today(), required: true });
  const st = input({ type: 'time', value: preset.starts_at || '10:00', required: true });
  const en = input({ type: 'time', value: preset.ends_at || '11:00', required: true });
  const purpose = input({ required: true, placeholder: t('book.purpose_ph') });
  const conflictBox = h('div');
  formModal({
    title: t('book.new'),
    body: [conflictBox, h('div.form-grid', field(t('book.room'), room, { required: true, full: true }), field(t('tt.date'), date, { required: true }),
      h('div.row', field(t('tt.starts'), st), field(t('tt.ends'), en)), field(t('book.purpose'), purpose, { required: true, full: true }))],
    onSubmit: async () => {
      if (!room.value || purpose.value.trim().length < 2) throw { code: 'required_fields' };
      mount(conflictBox);
      try {
        const b = await api('/bookings', { method: 'POST', body: { room_id: room.value, date: date.value, starts_at: st.value, ends_at: en.value, purpose: purpose.value.trim() } });
        toast(b.status === 'pending' ? t('book.sent_for_approval') : t('book.booked'), 'success');
        after?.(); refreshBadges();
        return true;
      } catch (e) {
        const d = e.details || {};
        if (e.code === 'booking_conflict' || e.code === 'room_in_use_by_timetable') {
          mount(conflictBox, alertBox('danger', h('strong', t(`err.${e.code}`)), h('ul', [...(d.conflicts || []).map((c) => h('li', `${c.starts_at}–${c.ends_at} · ${c.booked_by_name} (${tv('book.status', c.status)})`)),
            ...(d.lessons || []).map((l) => h('li', `${l.starts_at}–${l.ends_at} · ${l.subject_name}`))])));
          return false;
        }
        throw e;
      }
    },
  });
}

async function settingsTab(el) {
  await load(el, async () => {
    const s = await api('/bookings/settings');
    const cb = checkbox(t('book.need_approval'), { checked: s.bookings_need_approval });
    return h('div.card-body.stack', { style: { maxWidth: '560px' } }, cb, h('div.small.muted', t('book.need_approval_hint')),
      h('div', h('button.btn.btn-primary', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { await api('/bookings/settings', { method: 'PATCH', body: { bookings_need_approval: cb.querySelector('input').checked } }); toast(t('common.saved'), 'success'); } catch (er) { toastError(er); } }) }, icon('check'), t('common.save'))));
  });
}
void fmtDateLong; void cardHead;
