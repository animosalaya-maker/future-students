// School transport: buses, routes with ordered stops, riders (student → route + stop), daily trips with
// boarded / absent / dropped-off records and delay messages to parents.
import { api } from '../api.js';
import { h, icon, mount } from '../dom.js';
import { fmtDateLong, fmtDateTime, fmtNum, fmtTime, t, tv } from '../i18n.js';
import { can, lookups } from '../state.js';
import {
  alertBox, badge, busy, card, cardHead, cellTitle, confirmDialog, drawer, emptyState, field, formModal, input, load,
  pageHead, progress, select, table, tabs, textarea, toast, toastError, today,
} from '../ui.js';

const REC_TONE = { boarded: 'success', absent: 'danger', dropped_off: 'info' };

export async function render(el, ctx) {
  document.title = `${t('nav.transport')} · ${t('app.name')}`;
  const TABS = [
    { id: 'routes', label: t('bus.tab_routes'), icon: 'map' },
    { id: 'buses', label: t('bus.tab_buses'), icon: 'bus' },
    { id: 'trips', label: t('bus.tab_trips'), icon: 'activity' },
  ];
  let tab = TABS.some((x) => x.id === ctx.query.tab) ? ctx.query.tab : 'routes';
  const tabsBox = h('div'); const body = h('div');
  const draw = () => {
    mount(tabsBox, tabs(TABS, tab, (id) => { tab = id; history.replaceState(null, '', `#/transport?tab=${id}`); draw(); }));
    if (tab === 'routes') routesTab(body);
    else if (tab === 'buses') busesTab(body);
    else tripsTab(body);
  };
  mount(el, pageHead(t('nav.transport'), { sub: t('bus.sub') }), card(tabsBox, body));
  draw();
}

// ------------------------------------------------------------------ buses
async function busesTab(el) {
  const box = h('div');
  const edit = async (b) => {
    const staff = await api('/users', { query: { role: 'staff' } }).catch(() => []);
    const name = input({ value: b?.name || '', required: true, placeholder: t('bus.name_ph') });
    const plate = input({ value: b?.plate || '', required: true, dir: 'ltr' });
    const cap = input({ type: 'number', min: 1, max: 100, value: b?.capacity ?? 30, required: true, dir: 'ltr' });
    const dn = input({ value: b?.driver_name || '' });
    const dp = input({ value: b?.driver_phone || '', dir: 'ltr', placeholder: '+963…' });
    const esc = select(staff.map((u) => [u.id, u.full_name]), { value: b?.escort_user_id || '', placeholder: t('common.none') });
    const escName = input({ value: b?.escort_name || '' });
    formModal({
      title: b ? t('bus.edit_bus') : t('bus.add_bus'),
      body: h('div.form-grid', field(t('bus.bus_name'), name, { required: true }), field(t('bus.plate'), plate, { required: true }), field(t('bus.capacity'), cap, { required: true }),
        field(t('bus.driver'), dn), field(t('bus.driver_phone'), dp), field(t('bus.escort_user'), esc, { hint: t('bus.escort_hint') }), field(t('bus.escort_name'), escName)),
      onSubmit: async () => {
        const body = { name: name.value.trim(), plate: plate.value.trim(), capacity: Number(cap.value), driver_name: dn.value.trim() || null, driver_phone: dp.value.trim() || null, escort_user_id: esc.value || null, escort_name: escName.value.trim() || null };
        if (!b) for (const k of Object.keys(body)) if (body[k] === null) delete body[k];
        await api(b ? `/transport/buses/${b.id}` : '/transport/buses', { method: b ? 'PATCH' : 'POST', body });
        toast(t('common.saved'), 'success'); reload();
      },
    });
  };
  const remove = async (b) => {
    if (!(await confirmDialog(t('struct.delete_confirm', { name: b.name }), { danger: true, okLabel: t('common.delete') }))) return;
    try { await api(`/transport/buses/${b.id}`, { method: 'DELETE' }); toast(t('common.deleted'), 'success'); reload(); } catch (e) { toastError(e); }
  };
  const reload = () => load(box, async () => table([
    { label: t('bus.bus_name'), render: (b) => cellTitle(b.name, b.plate) },
    { label: t('bus.seats'), render: (b) => h('div', h('div.small', t('bus.riders_of', { n: fmtNum(b.riders), c: fmtNum(b.capacity) })), progress(b.capacity ? Math.round((b.riders / b.capacity) * 100) : 0, { tone: b.riders >= b.capacity ? 'danger' : b.riders / b.capacity > 0.85 ? 'warning' : '' })) },
    { label: t('bus.driver'), render: (b) => cellTitle(b.driver_name || '—', b.driver_phone ? h('span.ltr', b.driver_phone) : null) },
    { label: t('bus.escort'), render: (b) => b.escort_user_name || b.escort_name || '—' },
    { label: '', class: 'actions', render: (b) => h('div.row.nowrap-row', { style: { justifyContent: 'flex-end' } }, h('button.btn.btn-sm', { type: 'button', onclick: () => edit(b) }, icon('edit')), h('button.btn.btn-sm', { type: 'button', onclick: () => remove(b) }, icon('trash'))) },
  ], await api('/transport/buses'), { empty: emptyState(t('bus.no_buses'), { iconName: 'bus' }) }));
  mount(el, h('div.card-head', h('h3', t('bus.tab_buses')), h('button.btn.btn-primary', { type: 'button', onclick: () => edit(null) }, icon('plus'), t('bus.add_bus'))), box);
  await reload();
}

// ------------------------------------------------------------------ routes
async function routesTab(el) {
  const box = h('div');
  const reload = () => load(box, async () => table([
    { label: t('bus.route'), render: (r) => h('strong', r.name) },
    { label: t('bus.bus'), render: (r) => (r.bus_name ? cellTitle(r.bus_name, r.plate) : h('span.text-warning', t('bus.no_bus'))) },
    { label: t('bus.stops'), num: true, render: (r) => fmtNum(r.stops_count) },
    { label: t('bus.riders'), num: true, render: (r) => (r.capacity ? `${fmtNum(r.students_count)} / ${fmtNum(r.capacity)}` : fmtNum(r.students_count)) },
    { label: '', class: 'actions', render: (r) => h('button.btn.btn-sm', { type: 'button', onclick: () => routeDrawer(r.id, reload) }, icon('eye'), t('common.open')) },
  ], await api('/transport/routes'), { onRow: (r) => routeDrawer(r.id, reload), empty: emptyState(t('bus.no_routes'), { iconName: 'map' }) }));
  mount(el, h('div.card-head', h('h3', t('bus.tab_routes')), h('button.btn.btn-primary', { type: 'button', onclick: () => routeDialog(null, reload) }, icon('plus'), t('bus.add_route'))), box);
  await reload();
}

function stopRow(s, onRemove) {
  const name = input({ value: s.name || '', placeholder: t('bus.stop_name') });
  const pu = input({ type: 'time', value: fmtTime(s.pickup_time) || '' });
  const dr = input({ type: 'time', value: fmtTime(s.dropoff_time) || '' });
  name.oninput = () => { s.name = name.value; }; pu.onchange = () => { s.pickup_time = pu.value; }; dr.onchange = () => { s.dropoff_time = dr.value; };
  return h('div.stop-row', h('span.stop-dot'), name, h('label.small.muted', t('bus.pickup')), pu, h('label.small.muted', t('bus.dropoff')), dr, h('button.btn.btn-sm', { type: 'button', onclick: onRemove, title: t('common.delete') }, icon('trash')));
}

async function routeDialog(route, after) {
  const buses = await api('/transport/buses').catch(() => []);
  const name = input({ value: route?.name || '', required: true, placeholder: t('bus.route_ph') });
  const bus = select(buses.map((b) => [b.id, `${b.name} · ${b.plate} (${fmtNum(b.riders)}/${fmtNum(b.capacity)})`]), { value: route?.bus_id || '', placeholder: t('common.none') });
  const stops = route ? null : [{ name: '', pickup_time: '07:00', dropoff_time: '14:00' }];
  const stopsBox = h('div.stack-sm');
  const drawStops = () => mount(stopsBox, stops.map((s, i) => stopRow(s, () => { stops.splice(i, 1); drawStops(); })),
    h('div', h('button.btn.btn-sm', { type: 'button', onclick: () => { stops.push({ name: '', pickup_time: '', dropoff_time: '' }); drawStops(); } }, icon('plus'), t('bus.add_stop'))));
  if (stops) drawStops();
  formModal({
    title: route ? t('bus.edit_route') : t('bus.add_route'), size: route ? '' : 'lg',
    body: [h('div.form-grid', field(t('bus.route'), name, { required: true }), field(t('bus.bus'), bus)),
      stops ? h('div.field', h('div.label', t('bus.stops_in_order')), stopsBox) : null],
    onSubmit: async () => {
      if (!name.value.trim()) throw { code: 'required_fields' };
      if (route) await api(`/transport/routes/${route.id}`, { method: 'PATCH', body: { name: name.value.trim(), bus_id: bus.value || null } });
      else await api('/transport/routes', { method: 'POST', body: { name: name.value.trim(), bus_id: bus.value || undefined, stops: stops.filter((s) => s.name.trim()).map((s) => ({ name: s.name.trim(), pickup_time: s.pickup_time || null, dropoff_time: s.dropoff_time || null })) } });
      toast(t('common.saved'), 'success'); after();
    },
  });
}

function routeDrawer(id, after) {
  const d = drawer({ title: t('bus.route') });
  const draw = async () => {
    try {
      const r = await api(`/transport/routes/${id}`);
      d.setHead(r.name, h('div.row', r.bus_name ? badge(`${r.bus_name} · ${r.plate}`, 'info plain') : badge(t('bus.no_bus'), 'warning'), r.capacity ? badge(t('bus.riders_of', { n: fmtNum(r.students?.length || 0), c: fmtNum(r.capacity) }), 'outline plain') : null));
      const addStop = () => {
        const s = { name: '', pickup_time: '', dropoff_time: '' };
        const seq = input({ type: 'number', min: 1, value: (r.stops.length || 0) + 1, dir: 'ltr' });
        formModal({
          title: t('bus.add_stop'), body: [stopRow(s, () => {}), field(t('bus.position'), seq, { hint: t('bus.position_hint') })],
          onSubmit: async () => {
            if (!s.name.trim()) throw { code: 'required_fields' };
            await api(`/transport/routes/${id}/stops`, { method: 'POST', body: { name: s.name.trim(), pickup_time: s.pickup_time || null, dropoff_time: s.dropoff_time || null, seq: Number(seq.value) || undefined } });
            draw(); after();
          },
        });
      };
      const delStop = async (s) => { try { await api(`/transport/stops/${s.id}`, { method: 'DELETE' }); draw(); after(); } catch (e) { toastError(e); } };
      const unassign = async (x) => { try { await api(`/transport/assignments/${x.assignment_id}`, { method: 'DELETE' }); draw(); after(); } catch (e) { toastError(e); } };
      d.setBody(
        h('div', h('div.row', h('div.section-title.grow', t('bus.stops_in_order')), h('button.btn.btn-sm', { type: 'button', onclick: addStop }, icon('plus'), t('bus.add_stop'))),
          r.stops.length ? h('ol.stops', r.stops.map((s) => h('li',
            h('div.grow', h('strong', s.name), h('div.small.muted', [s.pickup_time ? `${t('bus.pickup')} ${fmtTime(s.pickup_time)}` : null, s.dropoff_time ? `${t('bus.dropoff')} ${fmtTime(s.dropoff_time)}` : null].filter(Boolean).join(' · '))),
            h('span.small.muted', t('bus.n_riders', { n: fmtNum(r.students.filter((x) => x.stop_id === s.id).length) })),
            h('button.btn.btn-sm.btn-ghost', { type: 'button', title: t('common.delete'), onclick: () => delStop(s) }, icon('trash'))))) : emptyState(t('bus.no_stops'), { iconName: 'map' })),
        h('div', h('div.row', h('div.section-title.grow', t('bus.riders')), h('button.btn.btn-sm.btn-primary', { type: 'button', disabled: !r.stops.length || !r.bus_id, onclick: () => assignDialog(r, () => { draw(); after(); }) }, icon('plus'), t('bus.assign_students'))),
          !r.bus_id ? alertBox('warning', t('bus.need_bus')) : null,
          table([
            { label: t('abs.student'), render: (x) => cellTitle(x.full_name, x.student_no ? `#${x.student_no}` : null) },
            { label: t('bus.stop'), render: (x) => x.stop_name },
            { label: '', class: 'actions', render: (x) => h('button.btn.btn-sm', { type: 'button', onclick: () => unassign(x) }, icon('x')) },
          ], r.students || [], { empty: emptyState(t('bus.no_riders'), { iconName: 'users' }) })));
      d.setFoot(
        h('button.btn.btn-danger', { type: 'button', onclick: async () => { if (await confirmDialog(t('struct.delete_confirm', { name: r.name }), { danger: true, okLabel: t('common.delete') })) { try { await api(`/transport/routes/${id}`, { method: 'DELETE' }); d.close(); after(); } catch (e) { toastError(e); } } } }, icon('trash'), t('common.delete')),
        h('span.spacer'),
        h('button.btn', { type: 'button', onclick: () => routeDialog(r, () => { draw(); after(); }) }, icon('edit'), t('common.edit')));
    } catch (e) { d.setBody(alertBox('danger', e.message)); }
  };
  draw();
}

async function assignDialog(route, after) {
  const [students, sections] = await Promise.all([api('/users', { query: { role: 'student' } }).catch(() => []), lookups.sections().catch(() => [])]);
  const stop = select(route.stops.map((s) => [s.id, `${s.seq}. ${s.name}${s.pickup_time ? ` · ${fmtTime(s.pickup_time)}` : ''}`]), { value: route.stops[0]?.id });
  const secF = select(sections.map((s) => [s.id, s.display_name]), { placeholder: t('common.all_sections') });
  const q = input({ type: 'search', placeholder: t('users.search_students') });
  const picked = new Set();
  const onRoute = new Set((route.students || []).map((x) => x.student_user_id));
  const listBox = h('div.check-list');
  const drawList = () => mount(listBox, students
    .filter((s) => (!secF.value || s.section_id === secF.value) && `${s.full_name} ${s.student_no || ''}`.toLowerCase().includes(q.value.toLowerCase()))
    .map((s) => h('label.check', h('input', { type: 'checkbox', checked: picked.has(s.id), onchange: (e) => { if (e.target.checked) picked.add(s.id); else picked.delete(s.id); } }),
      h('span', s.full_name), h('span.small.muted', ` ${s.section_name || ''}`), onRoute.has(s.id) ? badge(t('bus.on_route'), 'info plain') : null)));
  q.oninput = drawList; secF.onchange = drawList; drawList();
  formModal({
    title: `${t('bus.assign_students')} · ${route.name}`, size: 'lg', submitLabel: t('bus.assign_students'),
    body: [field(t('bus.stop'), stop, { required: true }), h('div.row', field(t('common.section'), secF), h('div.grow', field(t('common.search'), q))), listBox, h('div.small.muted', t('bus.assign_hint'))],
    onSubmit: async () => {
      if (!picked.size) throw { code: 'required_fields' };
      await api('/transport/assignments', { method: 'POST', body: { student_ids: [...picked], route_id: route.id, stop_id: stop.value } });
      toast(t('bus.assigned', { n: fmtNum(picked.size) }), 'success'); after();
    },
  });
}

// ------------------------------------------------------------------ trips
async function tripsTab(el) {
  const dateIn = input({ type: 'date', value: today() });
  const box = h('div');
  const reload = () => load(box, async () => table([
    { label: t('bus.route'), render: (x) => cellTitle(x.route_name, x.plate) },
    { label: t('bus.direction'), render: (x) => tv('bus.dir', x.direction) },
    { label: t('bus.started'), render: (x) => fmtDateTime(x.started_at) },
    { label: tv('bus.rec', 'boarded'), num: true, render: (x) => fmtNum(x.boarded) },
    { label: tv('bus.rec', 'absent'), num: true, render: (x) => fmtNum(x.absent) },
    { label: t('abs.status'), render: (x) => badge(tv('bus.trip_status', x.status), x.status === 'in_progress' ? 'warning' : 'success') },
    { label: '', class: 'actions', render: (x) => h('button.btn.btn-sm', { type: 'button', onclick: () => tripDrawer(x.id, reload) }, icon('eye'), t('common.open')) },
  ], await api('/transport/trips', { query: { date: dateIn.value } }), { onRow: (x) => tripDrawer(x.id, reload), empty: emptyState(t('bus.no_trips'), { iconName: 'activity', text: t('bus.no_trips_hint') }) }));
  dateIn.onchange = reload;
  const start = async () => {
    const routes = await api('/transport/routes');
    const route = select(routes.filter((r) => r.bus_id).map((r) => [r.id, `${r.name} · ${r.plate}`]), { placeholder: t('common.choose') });
    const dir = select([['to_school', tv('bus.dir', 'to_school')], ['from_school', tv('bus.dir', 'from_school')]]);
    const msg = input({ placeholder: t('bus.start_msg_ph') });
    formModal({
      title: t('bus.start_trip'), submitLabel: t('bus.start_trip'),
      body: [alertBox('info', t('bus.start_hint')), field(t('bus.route'), route, { required: true }), field(t('bus.direction'), dir), field(t('bus.message'), msg)],
      onSubmit: async () => {
        if (!route.value) throw { code: 'required_fields' };
        const tr = await api('/transport/trips', { method: 'POST', body: { route_id: route.value, direction: dir.value, message: msg.value.trim() || undefined } });
        dateIn.value = today(); reload(); tripDrawer(tr.id, reload);
      },
    });
  };
  mount(el, h('div.filters', field(t('tt.date'), dateIn), h('span.spacer'), h('button.btn.btn-primary', { type: 'button', onclick: start }, icon('play'), t('bus.start_trip'))), box);
  await reload();
}

function tripDrawer(id, after) {
  const d = drawer({ title: t('bus.trip') });
  const draw = async (tr) => {
    try {
      tr = tr || await api(`/transport/trips/${id}`);
      const live = tr.status === 'in_progress';
      d.setHead(`${tr.route_name} · ${tv('bus.dir', tr.direction)}`, h('div.row', badge(tv('bus.trip_status', tr.status), live ? 'warning' : 'success'), h('span.small.muted', `${tr.bus_name || ''} ${tr.plate || ''} · ${fmtDateLong(tr.trip_date)}`)));
      const mark = (sid, status) => async (e) => {
        await busy(e.currentTarget, async () => {
          try { draw(await api(`/transport/trips/${id}/records`, { method: 'POST', body: { records: [{ student_user_id: sid, status }] } })); after(); } catch (er) { toastError(er); }
        });
      };
      const counts = { boarded: 0, absent: 0, dropped_off: 0, none: 0 };
      for (const r of tr.records) counts[r.status || 'none']++;
      d.setBody(
        h('div.chips', ['boarded', 'absent', 'dropped_off'].map((s) => badge(`${tv('bus.rec', s)}: ${fmtNum(counts[s])}`, REC_TONE[s])), badge(`${t('bus.not_marked')}: ${fmtNum(counts.none)}`, 'outline plain')),
        tr.records.length ? h('div.trip-list', tr.records.map((r) => h('div.trip-row',
          h('div.grow', h('strong', r.full_name), h('div.small.muted', `${r.seq}. ${r.stop_name}`)),
          r.status ? badge(tv('bus.rec', r.status), REC_TONE[r.status]) : null,
          live ? h('div.att-opts', ['boarded', 'absent', 'dropped_off'].map((s) => h('button.att-opt', { type: 'button', class: r.status === s ? `on ${s === 'boarded' ? 'present' : s === 'absent' ? 'absent' : 'excused'}` : null, onclick: mark(r.student_user_id, s) }, tv('bus.rec', s)))) : null))) : emptyState(t('bus.no_riders'), { iconName: 'users' }),
        tr.events.length ? h('div', h('div.section-title', t('bus.events')), h('ul.timeline', tr.events.map((ev) => h('li', h('span.tl-dot', { class: ev.kind === 'delay' ? 'warning' : 'info' }),
          h('div.tl-title', ev.kind === 'delay' ? t('bus.delay_n', { n: fmtNum(ev.delay_minutes) }) : t('bus.message')), h('div.tl-note', ev.message), h('div.tl-meta', fmtDateTime(ev.created_at)))))) : null);
      d.setFoot(live ? [
        h('button.btn', { type: 'button', onclick: () => eventDialog('delay', draw) }, icon('clock'), t('bus.report_delay')),
        h('button.btn', { type: 'button', onclick: () => eventDialog('message', draw) }, icon('message'), t('bus.send_message')),
        h('span.spacer'),
        h('button.btn.btn-success', { type: 'button', onclick: (e) => busy(e.currentTarget, async () => { try { draw(await api(`/transport/trips/${id}/complete`, { method: 'POST' })); after(); } catch (er) { toastError(er); } }) }, icon('check'), t('bus.complete')),
      ] : null);
    } catch (e) { d.setBody(alertBox('danger', e.message)); }
  };
  const eventDialog = (kind, redraw) => {
    const mins = input({ type: 'number', min: 1, max: 240, value: 10, dir: 'ltr' });
    const msg = textarea({ rows: 2, required: true, placeholder: kind === 'delay' ? t('bus.delay_ph') : t('bus.message_ph') });
    formModal({
      title: kind === 'delay' ? t('bus.report_delay') : t('bus.send_message'), size: 'sm', submitLabel: t('bus.send'),
      body: [kind === 'delay' ? field(t('bus.delay_minutes'), mins) : null, field(t('bus.message'), msg, { required: true }), h('div.small.muted', t('bus.event_hint'))],
      onSubmit: async () => {
        if (!msg.value.trim()) throw { code: 'required_fields' };
        redraw(await api(`/transport/trips/${id}/events`, { method: 'POST', body: { kind, delay_minutes: kind === 'delay' ? Number(mins.value) : undefined, message: msg.value.trim() } }));
        toast(t('bus.sent'), 'success');
      },
    });
  };
  draw();
}
