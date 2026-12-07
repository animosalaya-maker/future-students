import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { as, q, request, setup, teardown } from './helpers.js';

before(setup);
after(teardown);

describe('platform owner panel', () => {
  it('overview: totals, 12 months of revenue/growth, institutions ranking, pending applications', async () => {
    const admin = await as('admin@platform.test');
    const inst = (await admin.get('/api/platform/institutions')).body.find((i) => i.code === 'demo-school');
    await admin.post('/api/platform/payments', { institution_id: inst.id, amount: 120 });
    const r = await admin.get('/api/platform/overview');
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.totals.schools, 1);
    assert.equal(r.body.totals.universities, 1);
    assert.equal(r.body.totals.teachers, 5);
    assert.equal(r.body.totals.students, 4);
    assert.equal(r.body.totals.revenue_total, 120);
    assert.equal(r.body.totals.revenue_this_month, 120);
    assert.equal(r.body.months.length, 12);
    assert.equal(r.body.months.at(-1).revenue, 120);
    assert.ok(r.body.institutions.some((i) => i.code === 'demo-school' && i.teachers === 3 && i.paid_total === 120));
    assert.ok(Array.isArray(r.body.pending_applications));
  });

  it('every registered teacher across schools and universities, with search, filters and paging', async () => {
    const admin = await as('admin@platform.test');
    const all = (await admin.get('/api/platform/teachers')).body;
    assert.equal(all.total, 5);
    assert.equal(all.summary.professors, 2);
    const names = all.rows.map((t) => t.full_name);
    assert.ok(names.includes('الآنسة ليلى (رياضيات)') && names.includes('د. سارة (خوارزميات)'));
    const leila = all.rows.find((t) => t.full_name === 'الآنسة ليلى (رياضيات)');
    assert.equal(leila.institution_name, 'مدرسة النور النموذجية');
    assert.deepEqual(leila.subjects, ['رياضيات']);
    assert.equal(leila.sections_count, 4);
    assert.ok(leila.email);
    const unis = (await admin.get('/api/platform/teachers?institution_type=university')).body;
    assert.deepEqual(unis.rows.map((t) => t.roles[0]), ['professor', 'professor']);
    const search = (await admin.get(`/api/platform/teachers?q=${encodeURIComponent('خوارزميات')}`)).body;
    assert.equal(search.total, 1);
    const page = (await admin.get('/api/platform/teachers?limit=2&offset=4')).body;
    assert.equal(page.rows.length, 1);
    assert.equal(page.total, 5);
  });

  it('teacher detail: teaching, timetable, work, absences, covers, leaves, activity — and the view is audited', async () => {
    const admin = await as('admin@platform.test');
    const t = (await admin.get('/api/platform/teachers?q=ليلى')).body.rows[0];
    const d = (await admin.get(`/api/platform/teachers/${t.id}`)).body;
    assert.equal(d.full_name, 'الآنسة ليلى (رياضيات)');
    assert.equal(d.teaching.length, 4);
    assert.ok(d.timetable.length > 0);
    assert.ok('homework_total' in d.work && 'grades_entered' in d.work);
    assert.ok(Array.isArray(d.absences) && Array.isArray(d.covers) && Array.isArray(d.leaves) && Array.isArray(d.activity));
    assert.equal((await q("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'platform.teacher_viewed' AND entity_id = $1", [t.id]))[0].n, 1);
    assert.equal((await admin.get('/api/platform/teachers/00000000-0000-4000-8000-000000000000')).status, 404);
  });

  it('CSV export opens in Excel with Arabic, and blocks formula injection', async () => {
    const principal = await as('principal@demo-school.test');
    await principal.post('/api/users', { full_name: '=HYPERLINK("x")', email: 'evil@test.example', roles: ['teacher'] });
    const admin = await as('admin@platform.test');
    const r = await request('GET', '/api/platform/teachers.csv', { token: admin.token });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/csv/);
    assert.ok(r.body.replace(/^﻿/, '').startsWith('"الاسم"'));
    const raw = Buffer.from(await (await fetch(new URL('/api/platform/teachers.csv', process.env.PUBLIC_BASE_URL), { headers: { authorization: `Bearer ${admin.token}` } })).arrayBuffer());
    assert.deepEqual([...raw.subarray(0, 3)], [0xef, 0xbb, 0xbf], 'UTF-8 BOM so Excel shows Arabic');
    assert.ok(r.body.includes('"\'=HYPERLINK(""x"")"'), 'formula neutralised');
    assert.ok(r.body.includes('مدرسة النور النموذجية'));
  });

  it('only the platform owner can see this — principals and teachers cannot', async () => {
    for (const email of ['principal@demo-school.test', 'teacher.math@demo-school.test', 'president@demo-university.test']) {
      const u = await as(email);
      assert.equal((await u.get('/api/platform/teachers')).status, 403, email);
      assert.equal((await u.get('/api/platform/overview')).status, 403, email);
    }
  });
});
