import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { PDF, as, dateIn, notificationsOf, q, request, setup, teardown, upload } from './helpers.js';

before(setup);
after(teardown);

const id = async (email) => (await q('SELECT id FROM users WHERE email = $1', [email]))[0].id;
const section = async (cls, name) => (await q('SELECT s.id FROM sections s JOIN classes c ON c.id = s.class_id WHERE c.name = $1 AND s.name = $2', [cls, name]))[0].id;
const classId = async (name) => (await q('SELECT id FROM classes WHERE name = $1', [name]))[0].id;
const school = async () => (await q("SELECT id FROM institutions WHERE code = 'demo-school'"))[0].id;
const sum = (xs) => Math.round(xs.reduce((s, x) => s + x * 100, 0)) / 100;

async function nextSchoolDay(minDays, days = [0, 1, 2, 3, 4]) {
  for (let i = minDays; i < minDays + 8; i++) {
    const d = await dateIn(i);
    if (days.includes(new Date(`${d}T12:00:00Z`).getUTCDay())) return d;
  }
  throw new Error('no school day');
}

describe('permissions of the service modules', () => {
  it('roles get the new permissions (staff = accountant, teachers can book and ask for leave)', async () => {
    const staff = (await (await as('staff@demo-school.test')).get('/api/me')).body.permissions;
    for (const p of ['fees.manage', 'fees.view', 'transport.manage', 'library.manage', 'admissions.manage', 'leave.request']) assert.ok(staff.includes(p), p);
    assert.ok(!staff.includes('staff.manage'));
    const teacher = (await (await as('teacher.math@demo-school.test')).get('/api/me')).body.permissions;
    assert.ok(teacher.includes('bookings.create') && teacher.includes('leave.request') && !teacher.includes('fees.view'));
    const parent = (await (await as('parent@demo-school.test')).get('/api/me')).body.permissions;
    assert.ok(!parent.some((p) => p.startsWith('fees.') || p.startsWith('leave.')));
  });
});

// =====================================================================================================
describe('fees, invoices and payments', () => {
  let principal; let staff; let parent; let parent2; let teacher;
  let s1; let s2; let s3; let tuition; let books; let plan; let inv1; let inv2; let s2inv;
  before(async () => {
    principal = await as('principal@demo-school.test');
    staff = await as('staff@demo-school.test');
    parent = await as('parent@demo-school.test');
    parent2 = await as('parent2@demo-school.test');
    teacher = await as('teacher.math@demo-school.test');
    s1 = await id('student1@demo-school.test');
    s2 = await id('student2@demo-school.test');
    s3 = await id('student3@demo-school.test');
  });

  it('currency is a per-institution setting', async () => {
    assert.equal((await staff.patch('/api/fees/settings', { currency: 'SYP' })).status, 403);
    const r = await principal.patch('/api/fees/settings', { currency: 'SYP', fee_reminder_days: 3 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.currency, 'SYP');
    assert.equal((await principal.patch('/api/fees/settings', { currency: 'syp' })).status, 400);
  });

  it('only finance staff manage fee types', async () => {
    assert.equal((await teacher.post('/api/fees/types', { name: 'رسوم', category: 'tuition', default_amount: 10 })).body.error.code, 'missing_permission');
    assert.equal((await parent.get('/api/fees/types')).status, 403);
    tuition = (await staff.post('/api/fees/types', { name: 'قسط دراسي', category: 'tuition', default_amount: 1000 })).body;
    books = (await staff.post('/api/fees/types', { name: 'كتب', category: 'books', default_amount: 200 })).body;
    assert.equal(tuition.default_amount, 1000);
    assert.equal((await staff.post('/api/fees/types', { name: 'x', category: 'tuition', default_amount: 1.005 })).status, 400);
  });

  it('a plan splits the total into installments (rounding on the last one) and validates explicit amounts', async () => {
    const bad = await staff.post('/api/fees/plans', {
      name: 'خطأ', items: [{ fee_type_id: tuition.id, amount: 900 }],
      installments: [{ due_on: await dateIn(10), amount: 400 }, { due_on: await dateIn(40), amount: 400 }],
    });
    assert.equal(bad.body.error.code, 'installments_total_mismatch');
    const r = await staff.post('/api/fees/plans', {
      name: 'أقساط الصف الأول 2026-2027', class_id: await classId('الصف الأول'),
      items: [{ fee_type_id: tuition.id, amount: 900 }, { fee_type_id: books.id }],
      installments: [{ due_on: await dateIn(-10), label: 'الدفعة الأولى' }, { due_on: await dateIn(2) }, { due_on: await dateIn(60) }],
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    plan = r.body;
    assert.equal(plan.total_amount, 1100);
    assert.equal(plan.currency, 'SYP');
    assert.deepEqual(plan.installments.map((i) => i.amount), [366.66, 366.66, 366.68]);
    const sched = await staff.post('/api/fees/plans', { name: 'نقل شهري', items: [{ fee_type_id: books.id, amount: 100 }], schedule: { count: 3, first_due_on: '2027-01-31' } });
    assert.deepEqual(sched.body.installments.map((i) => i.due_on), ['2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('assigns the plan with a sibling discount, then the whole section (already assigned students are skipped)', async () => {
    const r1 = await staff.post(`/api/fees/plans/${plan.id}/assign`, { student_ids: [s1], discount: { type: 'percent', value: 10, category: 'sibling', reason: 'أخ في الصف الثاني' } });
    assert.equal(r1.status, 201, JSON.stringify(r1.body));
    assert.equal(r1.body.assigned[0].net_amount, 990);
    const r2 = await staff.post(`/api/fees/plans/${plan.id}/assign`, { section_id: await section('الصف الأول', 'A') });
    assert.equal(r2.body.assigned.length, 1);
    assert.equal(r2.body.assigned[0].student_id, s2);
    assert.deepEqual(r2.body.skipped, [{ student_id: s1, reason: 'already_assigned' }]);
    assert.equal((await staff.post(`/api/fees/plans/${plan.id}/assign`, { student_ids: [s3], discount: { type: 'fixed', value: 5000 } })).body.error.code, 'discount_exceeds_total');

    const invs = (await staff.get(`/api/fees/invoices?student_id=${s1}`)).body;
    assert.equal(invs.length, 3);
    assert.equal(sum(invs.map((i) => i.total)), 990);
    assert.equal(sum(invs.map((i) => i.discount)), 110);
    assert.ok(invs.every((i) => /^INV-\d{6}$/.test(i.number)));
    assert.equal(invs[0].status, 'overdue'); // due 10 days ago
    assert.equal(invs[1].status, 'unpaid');
    [inv1, inv2] = invs;
    s2inv = (await staff.get(`/api/fees/invoices?student_id=${s2}`)).body;
    assert.equal(sum(s2inv.map((i) => i.total)), 1100);
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'fee_invoice_issued' && n.data.student_id === s1));
  });

  it('records partial payments with receipts, refuses overpayment, refunds', async () => {
    const p1 = await staff.post(`/api/fees/invoices/${inv2.id}/payments`, { amount: 100, method: 'cash' });
    assert.equal(p1.status, 201, JSON.stringify(p1.body));
    assert.match(p1.body.payment.receipt_no, /^RCP-\d{6}$/);
    assert.equal(p1.body.invoice.status, 'partially_paid');
    assert.equal(p1.body.invoice.balance, 230);   // 330 - 100
    const over = await staff.post(`/api/fees/invoices/${inv2.id}/payments`, { amount: 230.01, method: 'cash' });
    assert.equal(over.body.error.code, 'amount_exceeds_balance');
    assert.equal(over.body.error.details.balance, 230);
    const p2 = await staff.post(`/api/fees/invoices/${inv2.id}/payments`, { amount: 230, method: 'bank', reference: 'TRX-55' });
    assert.equal(p2.body.invoice.status, 'paid');
    assert.equal((await staff.post(`/api/fees/invoices/${inv2.id}/payments`, { amount: 1, method: 'cash' })).body.error.code, 'invoice_already_paid');

    // a partial payment on an overdue invoice keeps it overdue
    const p3 = await staff.post(`/api/fees/invoices/${inv1.id}/payments`, { amount: 30, method: 'card' });
    assert.equal(p3.body.invoice.status, 'overdue');

    const tooMuch = await staff.post(`/api/fees/payments/${p2.body.payment.id}/refund`, { amount: 230.5, reason: 'خطأ' });
    assert.equal(tooMuch.body.error.code, 'amount_exceeds_refundable');
    const ref = await staff.post(`/api/fees/payments/${p2.body.payment.id}/refund`, { amount: 30, reason: 'دفع زائد بالخطأ' });
    assert.equal(ref.status, 201, JSON.stringify(ref.body));
    assert.match(ref.body.refund.receipt_no, /^RFD-/);
    assert.equal(ref.body.invoice.status, 'partially_paid');
    assert.equal(ref.body.invoice.paid_amount, 300);
    assert.equal((await staff.post(`/api/fees/payments/${p2.body.payment.id}/refund`, { amount: 200.01, reason: 'x2' })).body.error.code, 'amount_exceeds_refundable');
    const audited = await q("SELECT count(*)::int AS n FROM audit_logs WHERE action IN ('fees.payment_recorded','fees.refund_recorded')");
    assert.equal(audited[0].n, 4);
    assert.equal((await staff.post(`/api/fees/invoices/${inv1.id}/cancel`, { reason: 'إلغاء' })).body.error.code, 'invoice_has_payments');
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'fee_payment_received'));
  });

  it('parent sees the children’s balance and history; not other families', async () => {
    const b = await parent.get(`/api/fees/students/${s1}/balance`);
    assert.equal(b.status, 200, JSON.stringify(b.body));
    assert.equal(b.body.currency, 'SYP');
    assert.equal(b.body.totals.billed, 990);
    assert.equal(b.body.totals.discount, 110);
    assert.equal(b.body.totals.paid, 330);              // 100 + 230 - 30 + 30
    assert.equal(b.body.totals.balance, 660);
    assert.equal(b.body.totals.overdue, 300);            // first installment 330 - 30
    assert.equal(b.body.payments.length, 4);
    assert.equal(b.body.plans[0].discount_category, 'sibling');

    const my = (await parent.get('/api/fees/my')).body;
    assert.deepEqual(my.students.map((x) => x.id).sort(), [s1, s3].sort());
    assert.equal(my.students.find((x) => x.id === s3).totals.balance, 0);

    assert.equal((await parent.get(`/api/fees/students/${s2}/balance`)).body.error.code, 'cannot_view_student');
    assert.equal((await parent.get(`/api/fees/invoices/${s2inv[0].id}`)).status, 404);
    const list = (await parent.get('/api/fees/invoices')).body;
    assert.ok(list.length === 3 && list.every((i) => i.student_user_id === s1));
    assert.ok((await parent2.get('/api/fees/invoices')).body.every((i) => i.student_user_id === s2));
    const receipt = await parent.get(`/api/fees/payments/${b.body.payments[0].id}`);
    assert.equal(receipt.status, 200);
    assert.equal((await parent2.get(`/api/fees/payments/${b.body.payments[0].id}`)).status, 404);

    const student = await as('student1@demo-school.test');
    assert.equal((await student.get(`/api/fees/students/${s1}/balance`)).body.totals.balance, 660);
    assert.equal((await student.get(`/api/fees/students/${s2}/balance`)).status, 403);
  });

  it('teachers and supervisors cannot see or manage fees', async () => {
    assert.deepEqual((await teacher.get('/api/fees/invoices')).body, []);
    assert.equal((await teacher.post(`/api/fees/invoices/${inv1.id}/payments`, { amount: 1, method: 'cash' })).status, 403);
    assert.equal((await teacher.get(`/api/fees/students/${s1}/balance`)).status, 403);
    const sup = await as('supervisor@demo-school.test');
    assert.equal((await sup.get('/api/fees/reports/summary')).status, 403);
  });

  it('reports: totals by class and month, debtors list', async () => {
    const r = (await principal.get('/api/fees/reports/summary')).body;
    assert.equal(r.totals.billed, 2090);
    assert.equal(r.totals.collected, 330);
    assert.equal(r.totals.outstanding, 1760);
    assert.equal(r.totals.overdue, sum([300, 366.66]));
    const c1 = r.by_class.find((c) => c.class_name === 'الصف الأول');
    assert.equal(c1.billed, 2090);
    assert.ok(r.by_month.length >= 2);
    assert.equal(r.collections_by_month.reduce((s, m) => s + m.received - m.refunded, 0), 330);
    const debtors = (await staff.get('/api/fees/reports/debtors?overdue_only=true')).body;
    assert.equal(debtors[0].student_id, s2);
    assert.equal(debtors[0].overdue_amount, 366.66);
    assert.ok(debtors[0].guardians.some((g) => g.full_name.includes('أم مريم')));
  });

  it('reminder job: overdue + due-soon once per invoice per stage', async () => {
    const { runFeeReminders } = await import('../src/routes/fees.js');
    const first = await runFeeReminders();
    assert.ok(first.overdue >= 2 && first.due_soon >= 1, JSON.stringify(first));
    const n2 = await notificationsOf('parent2@demo-school.test');
    assert.ok(n2.some((n) => n.type === 'fee_overdue' && n.data.invoice_id === s2inv[0].id));
    assert.ok(n2.some((n) => n.type === 'fee_due_soon' && n.data.invoice_id === s2inv[1].id));
    assert.ok(!n2.some((n) => n.data.invoice_id === s2inv[2].id)); // due in 60 days: nothing yet
    const again = await runFeeReminders();
    assert.deepEqual(again, { due_soon: 0, overdue: 0 });
    // student1's second installment still has 30 open after the refund -> reminded for the remaining balance only
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'fee_due_soon' && n.data.invoice_id === inv2.id && n.body.includes(': 30 SYP')));
    const row = (await q('SELECT status, reminder_overdue_sent_at FROM invoices WHERE id = $1', [s2inv[0].id]))[0];
    assert.equal(row.status, 'overdue');
    assert.ok(row.reminder_overdue_sent_at);
  });

  it('tenant isolation: the university cannot read or pay school invoices', async () => {
    const pres = await as('president@demo-university.test');
    assert.equal((await pres.get(`/api/fees/invoices/${inv1.id}`)).status, 404);
    assert.equal((await pres.get(`/api/fees/students/${s1}/balance`)).status, 404);
    assert.equal((await pres.post(`/api/fees/invoices/${inv1.id}/payments`, { amount: 1, method: 'cash' })).status, 404);
    assert.deepEqual((await pres.get('/api/fees/invoices')).body, []);
    assert.equal((await pres.post(`/api/fees/plans/${plan.id}/assign`, { student_ids: [s1] })).status, 404);
  });
});

// =====================================================================================================
describe('school transport', () => {
  let staff; let parent; let s1; let s2; let s3; let bus; let route; let trip;
  before(async () => {
    staff = await as('staff@demo-school.test');
    parent = await as('parent@demo-school.test');
    s1 = await id('student1@demo-school.test');
    s2 = await id('student2@demo-school.test');
    s3 = await id('student3@demo-school.test');
  });

  it('buses and routes with ordered stops (transport.manage only)', async () => {
    assert.equal((await (await as('teacher.math@demo-school.test')).post('/api/transport/buses', { name: 'x', plate: 'x1', capacity: 3 })).status, 403);
    bus = (await staff.post('/api/transport/buses', { name: 'باص 1', plate: 'dm-1234', capacity: 2, driver_name: 'أبو سمير', driver_phone: '+963933000111', escort_name: 'الآنسة نور' })).body;
    assert.equal(bus.plate, 'DM-1234');
    const r = await staff.post('/api/transport/routes', {
      name: 'خط المزة', bus_id: bus.id,
      stops: [{ name: 'دوار المزة', pickup_time: '07:10', dropoff_time: '14:20', lat: 33.5, lng: 36.25 }, { name: 'جامع الأكرم', pickup_time: '07:20', dropoff_time: '14:10' }],
    });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    route = r.body;
    assert.deepEqual(route.stops.map((s) => s.seq), [1, 2]);
    const ins = await staff.post(`/api/transport/routes/${route.id}/stops`, { name: 'المدرسة', seq: 1, pickup_time: '07:00' });
    assert.deepEqual(ins.body.stops.map((s) => s.name), ['المدرسة', 'دوار المزة', 'جامع الأكرم']);
    route = ins.body;
  });

  it('assigns students to a stop and enforces the bus capacity', async () => {
    const stop = route.stops[1];
    const r = await staff.post('/api/transport/assignments', { student_ids: [s1, s2], route_id: route.id, stop_id: stop.id });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const full = await staff.post('/api/transport/assignments', { student_ids: [s3], route_id: route.id, stop_id: stop.id });
    assert.equal(full.status, 409);
    assert.equal(full.body.error.code, 'bus_full');
    assert.equal(full.body.error.details.capacity, 2);
    // moving a rider to another stop of the same bus doesn't need a new seat
    assert.equal((await staff.post('/api/transport/assignments', { student_ids: [s2], route_id: route.id, stop_id: route.stops[2].id })).status, 201);
    assert.equal((await staff.patch(`/api/transport/buses/${bus.id}`, { capacity: 1 })).body.error.code, 'capacity_below_riders');
    assert.equal((await staff.del(`/api/transport/stops/${route.stops[1].id}`)).body.error.code, 'stop_in_use');
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'bus_assigned'));
  });

  it('parent sees the child’s bus, route, stop and times; not other children', async () => {
    const my = (await parent.get('/api/transport/my')).body;
    const y = my.find((x) => x.student_id === s1);
    assert.equal(y.bus.plate, 'DM-1234');
    assert.equal(y.stop.name, 'دوار المزة');
    assert.equal(y.stop.pickup_time.slice(0, 5), '07:10');
    assert.equal(y.route.stops.length, 3);
    assert.equal(my.find((x) => x.student_id === s3).route, null);
    const p2 = await as('parent2@demo-school.test');
    assert.equal((await p2.get(`/api/transport/my?student_id=${s1}`)).body.error.code, 'not_your_child');
    assert.equal((await parent.get(`/api/transport/routes/${route.id}`)).status, 404); // full rider list is staff-only
  });

  it('trip: start, boarded/absent per student, delay message — parents notified', async () => {
    const r = await staff.post('/api/transport/trips', { route_id: route.id, direction: 'to_school' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    trip = r.body;
    assert.equal((await staff.post('/api/transport/trips', { route_id: route.id, direction: 'to_school' })).body.error.code, 'trip_already_started');
    assert.ok((await notificationsOf('parent2@demo-school.test')).some((n) => n.type === 'bus_trip_started' && n.data.trip_id === trip.id));

    assert.equal((await staff.post(`/api/transport/trips/${trip.id}/records`, { records: [{ student_user_id: s3, status: 'boarded' }] })).body.error.code, 'student_not_on_route');
    const rec = await staff.post(`/api/transport/trips/${trip.id}/records`, { records: [{ student_user_id: s1, status: 'boarded' }, { student_user_id: s2, status: 'absent' }] });
    assert.equal(rec.status, 200, JSON.stringify(rec.body));
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'bus_student_boarded' && n.data.student_id === s1));
    assert.ok((await notificationsOf('parent2@demo-school.test')).some((n) => n.type === 'bus_student_absent' && n.data.student_id === s2));
    assert.ok(!(await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'bus_student_absent'));

    await staff.post(`/api/transport/trips/${trip.id}/events`, { kind: 'delay', delay_minutes: 15, message: 'ازدحام عند الجسر' });
    assert.ok((await notificationsOf('parent@demo-school.test')).some((n) => n.type === 'bus_delay' && n.data.delay_minutes === 15));
    await staff.post(`/api/transport/trips/${trip.id}/records`, { records: [{ student_user_id: s1, status: 'dropped_off' }] });
    assert.equal((await staff.post(`/api/transport/trips/${trip.id}/complete`)).body.status, 'completed');
    assert.equal((await staff.post(`/api/transport/trips/${trip.id}/events`, { kind: 'message', message: 'late msg' })).body.error.code, 'trip_not_in_progress');

    const y = (await parent.get(`/api/transport/my?student_id=${s1}`)).body[0];
    assert.equal(y.trips[0].my_status, 'dropped_off');
    assert.ok(y.trips[0].events.some((e) => e.kind === 'delay'));
    // parents cannot record trips
    assert.equal((await parent.post(`/api/transport/trips/${trip.id}/records`, { records: [{ student_user_id: s1, status: 'boarded' }] })).status, 403);
  });

  it('tenant isolation', async () => {
    const pres = await as('president@demo-university.test');
    assert.equal((await pres.get(`/api/transport/routes/${route.id}`)).status, 404);
    assert.equal((await pres.get(`/api/transport/trips/${trip.id}`)).status, 404);
    assert.deepEqual((await pres.get('/api/transport/buses')).body, []);
  });
});

// =====================================================================================================
describe('library', () => {
  let staff; let principal; let s1; let s2; let s3; let bookA; let ebook; let loanA;
  before(async () => {
    staff = await as('staff@demo-school.test');
    principal = await as('principal@demo-school.test');
    s1 = await id('student1@demo-school.test');
    s2 = await id('student2@demo-school.test');
    s3 = await id('student3@demo-school.test');
  });

  it('catalog: librarians add books, everyone browses', async () => {
    assert.equal((await (await as('teacher.math@demo-school.test')).post('/api/library/books', { title: 'x' })).status, 403);
    bookA = (await staff.post('/api/library/books', { title: 'كليلة ودمنة', author: 'ابن المقفع', category: 'أدب', copies_total: 1, isbn: '978-9953-0-1234-5' })).body;
    assert.equal(bookA.available_copies, 1);
    const list = (await (await as('student1@demo-school.test')).get('/api/library/books?q=كليلة')).body;
    assert.equal(list.length, 1);
    assert.equal((await principal.patch('/api/library/settings', { library_max_loans: 2 })).body.library_max_loans, 2);
  });

  it('loans, reservation queue and hand-over to the first in line', async () => {
    const r = await staff.post('/api/library/loans', { book_id: bookA.id, user_id: s1 });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    loanA = r.body;
    assert.equal(loanA.due_on, await dateIn(14));
    assert.equal((await staff.post('/api/library/loans', { book_id: bookA.id, user_id: s1 })).body.error.code, 'already_borrowed');
    assert.equal((await staff.post('/api/library/loans', { book_id: bookA.id, user_id: s2 })).body.error.code, 'no_copies_available');

    const st2 = await as('student2@demo-school.test');
    const res = await st2.post(`/api/library/books/${bookA.id}/reserve`);
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.status, 'waiting');
    assert.equal(res.body.position, 1);
    assert.equal((await st2.post(`/api/library/books/${bookA.id}/reserve`)).body.error.code, 'already_reserved');
    // someone is waiting -> the borrower cannot renew
    const st1 = await as('student1@demo-school.test');
    assert.equal((await st1.post(`/api/library/loans/${loanA.id}/renew`)).body.error.code, 'book_reserved');

    assert.equal((await staff.post(`/api/library/loans/${loanA.id}/return`)).status, 200);
    assert.ok((await notificationsOf('student2@demo-school.test')).some((n) => n.type === 'library_reservation_ready' && n.data.book_id === bookA.id));
    // the returned copy is held for student2, not for anyone else
    assert.equal((await staff.post('/api/library/loans', { book_id: bookA.id, user_id: s3 })).body.error.code, 'no_copies_available');
    assert.equal((await staff.post('/api/library/loans', { book_id: bookA.id, user_id: s2 })).status, 201);
    assert.equal((await q('SELECT status FROM library_reservations WHERE book_id = $1', [bookA.id]))[0].status, 'fulfilled');
  });

  it('max loans per user and overdue handling', async () => {
    const mk = async (title) => (await staff.post('/api/library/books', { title, copies_total: 2 })).body;
    const [b, c, d] = [await mk('ب'), await mk('ج'), await mk('د')];
    const l1 = (await staff.post('/api/library/loans', { book_id: b.id, user_id: s1 })).body;
    await staff.post('/api/library/loans', { book_id: c.id, user_id: s1 });
    const max = await staff.post('/api/library/loans', { book_id: d.id, user_id: s1 });
    assert.equal(max.status, 409);
    assert.equal(max.body.error.code, 'max_loans_reached');
    assert.equal(max.body.error.details.max, 2);

    // renew once (extends from the due date), then make the loan overdue
    const st1 = await as('student1@demo-school.test');
    const ren = await st1.post(`/api/library/loans/${l1.id}/renew`);
    assert.equal(ren.body.due_on, await dateIn(28));
    await q('UPDATE library_loans SET due_on = $2 WHERE id = $1', [l1.id, await dateIn(-3)]);
    const overdue = (await staff.get('/api/library/loans/overdue')).body;
    assert.ok(overdue.some((l) => l.id === l1.id && l.days_overdue === 3));
    assert.equal((await st1.post(`/api/library/loans/${l1.id}/renew`)).body.error.code, 'loan_overdue');
    await staff.post(`/api/library/loans/${(await q('SELECT id FROM library_loans WHERE book_id = $1', [c.id]))[0].id}/return`);
    assert.equal((await staff.post('/api/library/loans', { book_id: d.id, user_id: s1 })).body.error.code, 'has_overdue_loans');

    const my = (await st1.get('/api/library/my')).body;
    assert.equal(my.max_loans, 2);
    assert.ok(my.loans.some((l) => l.id === l1.id && l.is_overdue));
    // parents see their child's loans, not other children's; students only their own
    assert.equal((await (await as('parent@demo-school.test')).get(`/api/library/loans?user_id=${s1}`)).body.length, 1);
    assert.equal((await (await as('parent2@demo-school.test')).get(`/api/library/loans?user_id=${s1}`)).status, 403);
    assert.equal((await st1.get(`/api/library/loans?user_id=${s2}`)).status, 403);
    assert.equal((await st1.get('/api/library/loans/overdue')).status, 403);
  });

  it('e-books: readable by every member through the signed file link; only own non-sensitive files can be published', async () => {
    const file = await upload(staff, 'book.pdf', 'application/pdf', PDF);
    ebook = (await staff.post('/api/library/books', { title: 'كتاب إلكتروني', digital_file_id: file.id })).body;
    assert.equal(ebook.copies_total, 0);
    assert.equal(ebook.has_digital, true);
    const st2 = await as('student2@demo-school.test');
    assert.equal((await st2.get(`/api/files/${file.id}/link`)).status, 200);
    const read = await st2.get(`/api/library/books/${ebook.id}/read`);
    assert.equal(read.status, 200);
    assert.equal((await request('GET', new URL(read.body.url).pathname + new URL(read.body.url).search)).status, 200);
    assert.equal((await st2.post(`/api/library/books/${ebook.id}/reserve`)).body.error.code, 'digital_only');

    const parent = await as('parent@demo-school.test');
    const medical = await upload(parent, 'medical.pdf', 'application/pdf', PDF, { sensitive: true });
    assert.equal((await staff.post('/api/library/books', { title: 'تسريب', digital_file_id: medical.id })).body.error.code, 'invalid_file');
    assert.equal((await st2.get(`/api/files/${medical.id}/link`)).status, 403);

    const pres = await as('president@demo-university.test');
    assert.equal((await pres.get(`/api/files/${file.id}/link`)).status, 404);
    assert.equal((await pres.get(`/api/library/books/${ebook.id}`)).status, 404);
  });
});

// =====================================================================================================
describe('admissions', () => {
  let principal; let appId; let app2;
  const form = (extra = {}) => ({
    child_name: 'سامي الجديد', date_of_birth: '2020-02-02', gender: 'male', previous_school: 'روضة الأمل',
    guardian_name: 'أبو سامي', guardian_relation: 'father', guardian_phone: '+963944000777', guardian_email: 'abu.sami@example.test', ...extra,
  });
  before(async () => { principal = await as('principal@demo-school.test'); });

  it('public form: no login, validated against the institution', async () => {
    const info = await request('GET', '/api/public/institutions/demo-school/admissions');
    assert.equal(info.status, 200);
    assert.ok(info.body.classes.some((c) => c.name === 'الصف الأول'));
    assert.equal((await request('POST', '/api/public/institutions/no-such-school/admissions', { body: form() })).status, 404);
    const uniClass = (await q("SELECT c.id FROM classes c JOIN institutions i ON i.id = c.institution_id WHERE i.code = 'demo-university'"))[0].id;
    assert.equal((await request('POST', '/api/public/institutions/demo-school/admissions', { body: form({ desired_class_id: uniClass }) })).body.error.code, 'invalid_class');

    const r = await request('POST', '/api/public/institutions/demo-school/admissions', { body: form({ desired_class_id: await classId('الصف الأول') }) });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.number, /^APP-\d{6}$/);
    appId = r.body.id;
    assert.equal((await request('POST', '/api/public/institutions/demo-school/admissions', { body: form() })).body.error.code, 'duplicate_application');
    assert.ok((await notificationsOf('principal@demo-school.test')).some((n) => n.type === 'admission_submitted' && n.data.application_id === appId));
    assert.ok((await notificationsOf('staff@demo-school.test')).some((n) => n.type === 'admission_submitted'));
  });

  it('only the admissions office can review', async () => {
    assert.equal((await (await as('teacher.math@demo-school.test')).get('/api/admissions')).status, 403);
    assert.equal((await (await as('parent@demo-school.test')).get(`/api/admissions/${appId}`)).status, 403);
    assert.equal((await (await as('president@demo-university.test')).get(`/api/admissions/${appId}`)).status, 404);
  });

  it('status workflow with interview and history', async () => {
    assert.equal((await principal.post(`/api/admissions/${appId}/enroll`, { section_id: await section('الصف الأول', 'B') })).body.error.code, 'not_accepted');
    assert.equal((await principal.post(`/api/admissions/${appId}/status`, { status: 'under_review' })).body.status, 'under_review');
    const iv = await principal.post(`/api/admissions/${appId}/interview`, { interview_at: new Date(Date.now() + 3 * 86400000).toISOString(), location: 'مكتب المدير' });
    assert.equal(iv.body.status, 'interview_scheduled');
    assert.equal((await principal.post(`/api/admissions/${appId}/status`, { status: 'rejected' })).body.error.code, 'note_required');
    assert.equal((await principal.post(`/api/admissions/${appId}/status`, { status: 'enrolled' })).body.error.code, 'invalid_transition');
    const acc = await principal.post(`/api/admissions/${appId}/status`, { status: 'accepted', note: 'مقابلة ممتازة' });
    assert.equal(acc.body.status, 'accepted');
    assert.deepEqual(acc.body.events.map((e) => e.to_status), ['submitted', 'under_review', 'interview_scheduled', 'accepted']);
    const staff = await as('staff@demo-school.test');
    const f = await upload(staff, 'birth.pdf', 'application/pdf', PDF);
    const docs = await staff.post(`/api/admissions/${appId}/documents`, { file_ids: [f.id], kind: 'birth_certificate' });
    assert.equal(docs.body.documents.length, 1);
  });

  it('enroll: creates the student in a section and the guardian’s parent account (verified link)', async () => {
    const sec = await section('الصف الأول', 'B');
    const r = await principal.post(`/api/admissions/${appId}/enroll`, { section_id: sec, student_email: 'sami@demo-school.test', student_no: 'S-1003' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.application.status, 'enrolled');
    assert.ok(r.body.student.temporary_password);
    assert.equal(r.body.parent.existing, false);
    const sid = r.body.student.user.id;
    assert.equal((await q("SELECT section_id FROM enrollments WHERE student_user_id = $1 AND status = 'active'", [sid]))[0].section_id, sec);
    assert.equal((await q('SELECT date_of_birth FROM students WHERE user_id = $1', [sid]))[0].date_of_birth, '2020-02-02');
    const link = await q('SELECT relation, verified_at FROM parent_student_relations WHERE parent_user_id = $1 AND student_user_id = $2', [r.body.parent.user.id, sid]);
    assert.equal(link[0].relation, 'father');
    assert.ok(link[0].verified_at);
    assert.equal((await principal.post(`/api/admissions/${appId}/enroll`, { section_id: sec })).body.error.code, 'already_enrolled');
  });

  it('a sibling is linked to the existing parent account', async () => {
    const r = await request('POST', '/api/public/institutions/demo-school/admissions', {
      body: form({ child_name: 'ليلى أخت يوسف', guardian_name: 'أبو يوسف', guardian_phone: '+963900000001', guardian_email: undefined }),
    });
    app2 = r.body.id;
    await principal.post(`/api/admissions/${app2}/status`, { status: 'accepted' });
    const e = await principal.post(`/api/admissions/${app2}/enroll`, { section_id: await section('الصف الأول', 'A'), student_email: 'laila@demo-school.test' });
    assert.equal(e.status, 201, JSON.stringify(e.body));
    assert.equal(e.body.parent.existing, true);
    assert.equal(e.body.parent.user.id, await id('parent@demo-school.test'));
    const kids = (await (await as('parent@demo-school.test')).get('/api/me/children')).body;
    assert.equal(kids.length, 3);
  });

  it('the anonymous form is rate limited per IP', async () => {
    let last;
    for (let i = 0; i < 12; i++) {
      last = await request('POST', '/api/public/institutions/demo-school/admissions', { body: {} });
      if (last.status === 429) break;
    }
    assert.equal(last.status, 429);
    assert.equal(last.body.error.code, 'too_many_applications');
  });
});

// =====================================================================================================
describe('staff and leave', () => {
  let principal; let vice; let teacher; let teacherId; let leave; let s; let e;
  before(async () => {
    principal = await as('principal@demo-school.test');
    vice = await as('vice@demo-school.test');
    teacher = await as('teacher.math@demo-school.test');
    teacherId = await id('teacher.math@demo-school.test');
    // three days within one calendar year
    s = await dateIn(5); e = await dateIn(7);
    if (s.slice(0, 4) !== e.slice(0, 4)) { s = await dateIn(10); e = await dateIn(12); }
  });

  it('a teacher asks for annual leave → admins notified; parents cannot', async () => {
    assert.equal((await (await as('parent@demo-school.test')).post('/api/staff/leaves', { kind: 'annual', starts_on: s, ends_on: e })).status, 403);
    const r = await teacher.post('/api/staff/leaves', { kind: 'annual', starts_on: s, ends_on: e, reason: 'سفر عائلي' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.days, 3);
    leave = r.body;
    assert.ok((await notificationsOf('principal@demo-school.test')).some((n) => n.type === 'leave_request_submitted' && n.data.leave_id === leave.id));
    assert.equal((await teacher.post('/api/staff/leaves', { kind: 'sick', starts_on: e, ends_on: e })).body.error.code, 'overlapping_leave');
    assert.equal((await teacher.post('/api/staff/leaves', { kind: 'annual', starts_on: await dateIn(-2), ends_on: await dateIn(-1) })).body.error.code, 'date_in_past');
  });

  it('approval by the principal invokes the teacher-leave hook; staff and teachers cannot approve', async () => {
    assert.equal((await teacher.post(`/api/staff/leaves/${leave.id}/approve`)).status, 403);
    assert.equal((await (await as('staff@demo-school.test')).post(`/api/staff/leaves/${leave.id}/approve`)).status, 403);
    const r = await principal.post(`/api/staff/leaves/${leave.id}/approve`, { note: 'إجازة سعيدة' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, 'approved');
    const a = await q("SELECT details FROM audit_logs WHERE action = 'staff.leave_approved' AND entity_id = $1", [leave.id]);
    assert.equal(a[0].details.teacher_hook, true);
    assert.ok((await notificationsOf('teacher.math@demo-school.test')).some((n) => n.type === 'leave_request_decided' && n.data.status === 'approved'));
    assert.equal((await principal.post(`/api/staff/leaves/${leave.id}/reject`, { note: 'لا' })).body.error.code, 'already_decided');
  });

  it('annual balance: configurable allowance, used days, insufficient balance', async () => {
    await principal.patch('/api/staff/settings', { annual_leave_days: 4 });
    const bal = (await teacher.get('/api/staff/leave-balance')).body;
    assert.equal(bal.allowance, 4);
    assert.equal(bal.used, 3);
    assert.equal(bal.remaining, 1);
    const later1 = await dateIn(20); const later2 = await dateIn(21);
    if (later1.slice(0, 4) === s.slice(0, 4) && later2.slice(0, 4) === s.slice(0, 4)) {
      const r = await teacher.post('/api/staff/leaves', { kind: 'annual', starts_on: later1, ends_on: later2 });
      assert.equal(r.body.error.code, 'insufficient_leave_balance');
      assert.equal(r.body.error.details.available, 1);
    }
    // unpaid leave does not use the balance; a staff member's sick leave is approved without the teacher hook
    const st = await as('staff@demo-school.test');
    const sick = (await st.post('/api/staff/leaves', { kind: 'sick', starts_on: await dateIn(-1), ends_on: await dateIn(0) })).body;
    await vice.post(`/api/staff/leaves/${sick.id}/approve`);
    assert.equal((await q("SELECT details FROM audit_logs WHERE action = 'staff.leave_approved' AND entity_id = $1", [sick.id]))[0].details.teacher_hook, false);
    await principal.patch('/api/staff/settings', { annual_leave_days: 14 });
  });

  it('nobody decides their own leave', async () => {
    const own = (await vice.post('/api/staff/leaves', { kind: 'emergency', starts_on: await dateIn(1), ends_on: await dateIn(1) })).body;
    assert.equal((await vice.post(`/api/staff/leaves/${own.id}/approve`)).body.error.code, 'cannot_decide_own_leave');
    assert.equal((await teacher.get(`/api/staff/leaves/${own.id}`)).status, 404);
    assert.equal((await vice.post(`/api/staff/leaves/${own.id}/cancel`)).body.status, 'cancelled');
  });

  it('profiles: salary visible to and set by the principal only', async () => {
    const r = await principal.put(`/api/staff/${teacherId}`, { employee_no: 'T-01', job_title: 'مدرسة رياضيات', department: 'الرياضيات', contract_type: 'full_time', hire_date: '2020-09-01', salary: 1500 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.salary, 1500);
    const v = (await vice.get(`/api/staff/${teacherId}`)).body;
    assert.equal(v.job_title, 'مدرسة رياضيات');
    assert.ok(!('salary' in v));
    assert.equal((await vice.put(`/api/staff/${teacherId}`, { salary: 9999 })).body.error.code, 'salary_principal_only');
    assert.ok((await vice.get('/api/staff')).body.every((x) => !('salary' in x)));
    assert.ok((await principal.get('/api/staff')).body.some((x) => x.id === teacherId && x.salary === 1500 && x.on_leave_today === false));
    const self = await teacher.get(`/api/staff/${teacherId}`);
    assert.equal(self.status, 200);
    assert.ok(!('salary' in self.body));
    assert.equal((await teacher.get(`/api/staff/${await id('vice@demo-school.test')}`)).status, 403);
    assert.equal((await principal.put(`/api/staff/${await id('student1@demo-school.test')}`, { job_title: 'x' })).body.error.code, 'not_staff');
    assert.equal((await (await as('president@demo-university.test')).get(`/api/staff/${teacherId}`)).status, 404);
  });
});

// =====================================================================================================
describe('room and lab bookings', () => {
  let teacher; let science; let principal; let lab; let day; let booking;
  before(async () => {
    teacher = await as('teacher.math@demo-school.test');
    science = await as('teacher.science@demo-school.test');
    principal = await as('principal@demo-school.test');
    lab = (await q("INSERT INTO rooms (institution_id, name, kind, capacity) VALUES ($1, 'مختبر العلوم', 'lab', 30) RETURNING id", [await school()]))[0].id;
    day = await dateIn(3);
  });

  it('teachers book a lab; overlapping bookings are refused', async () => {
    const r = await teacher.post('/api/bookings', { room_id: lab, date: day, starts_at: '10:00', ends_at: '11:00', purpose: 'تجربة الكثافة' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.status, 'approved');
    booking = r.body;
    const clash = await science.post('/api/bookings', { room_id: lab, date: day, starts_at: '10:30', ends_at: '11:30', purpose: 'تجربة' });
    assert.equal(clash.status, 409);
    assert.equal(clash.body.error.code, 'booking_conflict');
    assert.equal(clash.body.error.details.conflicts[0].id, booking.id);
    assert.equal((await science.post('/api/bookings', { room_id: lab, date: day, starts_at: '11:00', ends_at: '12:00', purpose: 'تجربة' })).status, 201);
    assert.equal((await science.post('/api/bookings', { room_id: lab, date: await dateIn(-1), starts_at: '11:00', ends_at: '12:00', purpose: 'x1' })).body.error.code, 'date_in_past');
    assert.equal((await science.post('/api/bookings', { room_id: lab, date: day, starts_at: '12:00', ends_at: '11:00', purpose: 'x1' })).status, 400);
    assert.equal((await (await as('parent@demo-school.test')).post('/api/bookings', { room_id: lab, date: day, starts_at: '13:00', ends_at: '14:00', purpose: 'x1' })).status, 403);
  });

  it('a room used by the timetable cannot be booked over a lesson', async () => {
    const room101 = (await q("SELECT id FROM rooms WHERE name = 'غرفة 101'"))[0].id;
    const r = await teacher.post('/api/bookings', { room_id: room101, date: await nextSchoolDay(1), starts_at: '08:15', ends_at: '08:30', purpose: 'اجتماع' });
    assert.equal(r.body.error.code, 'room_in_use_by_timetable');
  });

  it('availability per day lists booked slots', async () => {
    const a = (await teacher.get(`/api/bookings/availability?date=${day}&kind=lab`)).body;
    const l = a.rooms.find((x) => x.id === lab);
    assert.deepEqual(l.busy.map((b) => `${b.starts_at}-${b.ends_at}`), ['10:00-11:00', '11:00-12:00']);
  });

  it('with approval required: pending → admins notified → approve/reject; owner cancels', async () => {
    await principal.patch('/api/bookings/settings', { bookings_need_approval: true });
    const r = await teacher.post('/api/bookings', { room_id: lab, date: day, starts_at: '13:00', ends_at: '14:00', purpose: 'حصة عملية' });
    assert.equal(r.body.status, 'pending');
    assert.ok((await notificationsOf('principal@demo-school.test')).some((n) => n.type === 'booking_requested' && n.data.booking_id === r.body.id));
    assert.equal((await science.post('/api/bookings', { room_id: lab, date: day, starts_at: '13:30', ends_at: '14:30', purpose: 'x1' })).body.error.code, 'booking_conflict');
    assert.equal((await science.post(`/api/bookings/${r.body.id}/approve`)).status, 403);
    const ok = await principal.post(`/api/bookings/${r.body.id}/approve`);
    assert.equal(ok.body.status, 'approved');
    assert.ok((await notificationsOf('teacher.math@demo-school.test')).some((n) => n.type === 'booking_decided' && n.data.status === 'approved'));
    const p2 = (await science.post('/api/bookings', { room_id: lab, date: day, starts_at: '15:00', ends_at: '16:00', purpose: 'x2' })).body;
    assert.equal((await principal.post(`/api/bookings/${p2.id}/reject`)).status, 400); // note required
    assert.equal((await principal.post(`/api/bookings/${p2.id}/reject`, { note: 'المختبر قيد الصيانة' })).body.status, 'rejected');
    assert.equal((await science.post(`/api/bookings/${booking.id}/cancel`)).status, 404); // not theirs
    assert.equal((await teacher.post(`/api/bookings/${booking.id}/cancel`)).body.status, 'cancelled');
    await principal.patch('/api/bookings/settings', { bookings_need_approval: false });
  });

  it('tenant isolation', async () => {
    const pres = await as('president@demo-university.test');
    assert.equal((await pres.get(`/api/bookings/${booking.id}`)).status, 404);
    assert.equal((await pres.post('/api/bookings', { room_id: lab, date: day, starts_at: '17:00', ends_at: '18:00', purpose: 'x1' })).body.error.code, 'invalid_room');
  });
});
