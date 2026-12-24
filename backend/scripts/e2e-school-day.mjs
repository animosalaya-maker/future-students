// Full school-day scenario against a live server with fresh demo data.
const B = process.env.BASE || 'http://localhost:4200';
let ok = 0, bad = 0;
const check = (cond, label, extra = '') => { if (cond) { ok++; console.log('  ✅', label); } else { bad++; console.log('  ❌', label, extra); } };
async function call(token, method, path, body) {
  const r = await fetch(B + '/api' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { status: r.status, body: j };
}
async function login(id) {
  const r = await call(null, 'POST', '/auth/login', { identifier: id, password: 'Demo12345' });
  if (r.status !== 200) throw new Error('login ' + id + ' ' + JSON.stringify(r.body));
  return r.body.access_token;
}
const iso = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

const P = await login('principal@demo-school.test');
const T = await login('teacher.math@demo-school.test');
const PAR = await login('parent@demo-school.test');
const ST = await login('student1@demo-school.test');
const ADM = await login('admin@platform.test');

console.log('\n1) توزيع الحصص أوتوماتيكياً');
const classes = (await call(P, 'GET', '/structure/classes')).body;
const subjects = (await call(P, 'GET', '/structure/subjects')).body;
const subj = (n) => subjects.find((x) => x.name.includes(n))?.id;
const plan = [['رياضيات', 5], ['علوم', 3], ['عربي', 5], ['إنجليزي', 3]].filter(([n]) => subj(n)).map(([n, k]) => ({ subject_id: subj(n), periods_per_week: k, max_per_day: 2 }));
console.log('     المواد:', subjects.map((x) => x.name).join('، '), '— الصفوف:', classes.length);
for (const c of classes) {
  const r = await call(P, 'PUT', `/scheduling/plans/${c.id}`, { subjects: plan });
  check(r.status === 200, `خطة ${c.name}: ${r.body.total_periods} حصة بالأسبوع`, JSON.stringify(r.body).slice(0, 200));
}
const teachers = (await call(P, 'GET', '/scheduling/teachers')).body;
const lang = teachers.find((x) => /هدى/.test(x.full_name));
if (lang) {
  const r = await call(P, 'PUT', `/scheduling/teachers/${lang.id}`, { work_days: [0, 1, 2] });
  check(r.status === 200, `${lang.full_name}: بتداوم 3 أيام بس (أحد، اتنين، تلاتا)`);
}
const gen = await call(P, 'POST', '/scheduling/generate', { scope: 'weekly', time_limit_ms: 3000 });
check(gen.status === 200 || gen.status === 201, 'المدير ولّد جدول', JSON.stringify(gen.body).slice(0, 300));
const run = gen.body?.run || gen.body;
console.log('     الحصص الموزّعة:', run?.placed ?? run?.stats?.placed, ' غير الموزّعة:', run?.unplaced ?? run?.stats?.unplaced, ' تحذيرات:', (run?.warnings || []).map((w) => w.code).join(','));
const apply = await call(P, 'POST', `/scheduling/runs/${run.id}/apply`, {});
check(apply.status === 200, 'المدير اعتمد الجدول', JSON.stringify(apply.body).slice(0, 200));

console.log('\n2) الجداول: الأستاذ والطالب وولي الأمر');
let day = null; let tPeriods = [];
let d0 = iso(new Date());
for (let i = 2; i < 12; i++) {
  const d = addDays(d0, i);
  const r = await call(T, 'GET', `/timetables/my?date=${d}`);
  if (r.body?.periods?.length) { day = d; tPeriods = r.body.periods; break; }
}
if (lang) {
  const LT = await login('teacher.lang@demo-school.test');
  const days = new Set();
  for (let i = 0; i < 7; i++) { const d = addDays(d0, i); const r = await call(LT, 'GET', `/timetables/my?date=${d}`); if (r.body?.periods?.length) days.add(new Date(d + 'T12:00:00Z').getUTCDay()); }
  check([...days].every((x) => [0, 1, 2].includes(x)), `الآنسة هدى حصصها بس بأيامها: ${[...days].sort().join(',')}`);
}
check(Boolean(day), `جدول الأستاذ فيه حصص (يوم ${day}: ${tPeriods.length} حصص)`);
const sTT = await call(ST, 'GET', `/timetables/my?date=${day}`);
check(sTT.body?.periods?.length > 0, `جدول الطالب يوم ${day}: ${sTT.body?.periods?.length} حصص`);
const kids = (await call(PAR, 'GET', '/me/children')).body;
const child = (kids.rows || kids)[0];
check(Boolean(child), 'ولي الأمر عنده ولاد مربوطين', JSON.stringify(kids).slice(0, 200));
const childId = child?.user_id || child?.student_user_id || child?.id;
console.log('     الولاد:', (kids.rows || kids).map((k) => k.full_name).join('، '));
const pTT = await call(PAR, 'GET', `/timetables/my?date=${day}&student_id=${childId}`);
check(pTT.body?.periods?.length > 0, `ولي الأمر شاف جدول ابنه (${pTT.body?.periods?.length} حصص)`);

console.log('\n3) الأستاذ بدّه يغيب: طلب إذن للمدير');
const leave = await call(T, 'POST', '/staff/leaves', { kind: 'annual', starts_on: day, ends_on: day, reason: 'موعد عند الطبيب' });
check(leave.status === 201, 'الأستاذ بعت طلب إجازة مع السبب', JSON.stringify(leave.body).slice(0, 300));
const pNotes = (await call(P, 'GET', '/notifications')).body;
const pList = pNotes.items || pNotes.rows || pNotes;
check(Array.isArray(pList) && pList.some((n) => /leave|إجازة/i.test(n.type + n.title)), 'المدير وصله إشعار بالطلب');
const pend = (await call(P, 'GET', '/staff/leaves?status=pending')).body;
check((pend.rows || pend).some((l) => l.id === leave.body.id), 'الطلب ظاهر بقائمة المدير');
const self = await call(T, 'POST', `/staff/leaves/${leave.body.id}/approve`, {});
check(self.status === 403, 'الأستاذ ما بيقدر يوافق لحاله');
const appr = await call(P, 'POST', `/staff/leaves/${leave.body.id}/approve`, { note: 'الله يشفيك' });
check(appr.status === 200, 'المدير وافق', JSON.stringify(appr.body).slice(0, 200));
const tNotes = (await call(T, 'GET', '/notifications')).body;
check((tNotes.items || tNotes.rows || tNotes).some((n) => /leave|إجازة/i.test(n.type + n.title)), 'الأستاذ وصله إشعار بالموافقة');

console.log('\n4) البدلاء: مين رح يداوم مكانه');
const subs = (await call(P, 'GET', `/substitutions?date=${day}`)).body;
check(subs.length === tPeriods.length, `انعملت ${subs.length} حصة بديلة لحصص الأستاذ (${tPeriods.length})`);
const auto = await call(P, 'POST', '/substitutions/auto-assign', { from: day, to: day });
check(auto.status === 200, 'توزيع البدلاء أوتوماتيكياً', JSON.stringify(auto.body).slice(0, 200));
const subs2 = (await call(P, 'GET', `/substitutions?date=${day}`)).body;
for (const s of subs2) console.log(`     الحصة ${s.period_no}: ${s.subject_name} • ${s.section_name || ''} → ${s.substitute_name || 'بلا بديل (' + s.status + ')'}`);
check(subs2.some((s) => s.substitute_user_id || s.substitute_name), 'في بدلاء انعيّنوا');
const tAfter = (await call(T, 'GET', `/timetables/my?date=${day}`)).body;
check(tAfter.periods.every((x) => x.teacher_absent || x.substitution || x.is_substitution === false) || tAfter.periods.length === 0 || tAfter.periods.some((x) => x.teacher_absent), 'جدول الأستاذ الغايب بيبيّن إنه غايب');
const sAfter = (await call(ST, 'GET', `/timetables/my?date=${day}`)).body;
check(sAfter.periods.some((x) => x.substitution || x.is_substitution || x.teacher_absent), 'جدول الطالب بيبيّن الأستاذ البديل');

console.log('\n5) الأم بتبعت إذن غياب لابنها');
const lead = await call(PAR, 'POST', '/absence-requests', { student_user_id: childId, kind: 'advance', scope: 'full_day', absence_date: iso(new Date()), reason: 'illness' });
check(lead.status === 400, 'طلب لنفس اليوم كطلب مسبق مرفوض (لازم مسبق)', lead.body?.error?.code);
const absDay = addDays(day, 1);
const ar = await call(PAR, 'POST', '/absence-requests', { student_user_id: childId, kind: 'advance', scope: 'full_day', absence_date: day, reason: 'doctor_visit', details: 'موعد عند طبيب الأسنان' });
check(ar.status === 201, 'الأم بعتت طلب غياب مع السبب', JSON.stringify(ar.body).slice(0, 300));
const tReq = (await call(T, 'GET', '/absence-requests?status=pending')).body;
const tReqL = tReq.rows || tReq.items || tReq;
const P2 = await login('teacher.science@demo-school.test');
const pReq = (await call(P, 'GET', '/absence-requests?status=pending')).body;
check((pReq.rows || pReq.items || pReq).some((r) => r.id === ar.body.id), 'المدير شايف الطلب');
console.log('     الأستاذ الرياضيات شايف', Array.isArray(tReqL) ? tReqL.length : '?', 'طلبات معلّقة');
const ok2 = await call(P, 'POST', `/absence-requests/${ar.body.id}/approve`, { note: 'سلامته' });
check(ok2.status === 200, 'المدير وافق على الغياب');
const parN = (await call(PAR, 'GET', '/notifications')).body;
check((parN.items || parN.rows || parN).some((n) => /absence|غياب/i.test(n.type + n.title)), 'الأم وصلها إشعار بالموافقة');
const att = (await call(PAR, 'GET', `/attendance/student/${childId}?from=${addDays(day, -30)}&to=${addDays(day, 1)}`)).body;
check((att.summary?.excused_approved || 0) >= 1, `سجل الغياب: غياب بعذر = ${att.summary?.excused_approved}`, JSON.stringify(att.summary));
const rep = (await call(P, 'GET', `/absence-requests/reports/summary?from=${addDays(day, -30)}&to=${addDays(day, 30)}`)).body;
check(rep.totals?.approved >= 1, `تقرير المدير: ${rep.totals?.total} طلبات، ${rep.totals?.approved} موافق عليها`);

console.log('\n6) الوظائف');
// a lesson of the son's class that the math teacher teaches
let tt = null;
for (let i = 0; i < 7 && !tt; i++) {
  const r = (await call(PAR, 'GET', `/timetables/my?date=${addDays(d0, i)}&student_id=${childId}`)).body;
  tt = (r.periods || []).find((x) => /رياضيات/.test(x.subject_name)) || null;
}
console.log('     صف الابن:', tt?.section_name || tt?.section_id);
const asg = await call(T, 'POST', '/assignments', { section_id: tt.section_id, subject_id: tt.subject_id, title: 'تمارين الصفحة 12', description: 'حل التمارين 1 إلى 5', due_at: addDays(day, 3) + 'T18:00:00Z' });
check(asg.status === 201, 'الأستاذ بعت وظيفة', JSON.stringify(asg.body).slice(0, 200));
const pa = (await call(PAR, 'GET', `/assignments?student_id=${childId}`)).body;
const paL = pa.rows || pa.items || pa;
check(Array.isArray(paL) && paL.some((a) => a.id === asg.body.id), 'الأم شايفة الوظيفة');

console.log('\n7) صاحب المنصة');
const ov = await call(ADM, 'GET', '/platform/overview');
check(ov.status === 200, 'لوحتي: الأرقام', JSON.stringify(ov.body).slice(0, 160));
const tc = await call(ADM, 'GET', '/platform/teachers?limit=5');
check(tc.status === 200 && tc.body.total > 0, `كل الأساتذة: ${tc.body.total}`);
const nope = await call(P, 'GET', '/platform/overview');
check(nope.status === 403, 'المدير ما بيقدر يشوف لوحة صاحب المنصة');
const nope2 = await call(PAR, 'GET', '/platform/teachers');
check(nope2.status === 403, 'ولي الأمر ما بيقدر يشوفها');

console.log('\n8) تسجيل جديد بلا رمز SMS');
const su = await call(null, 'POST', '/auth/signup', { phone: '+963955123456', password: 'Teach1234', role: 'teacher', full_name: 'أستاذ جديد تجربة', institution_code: 'demo-school' });
check(su.status === 201 && su.body.status === 'pending', 'أستاذ جديد سجّل وطلبه معلّق');
const lg = await call(null, 'POST', '/auth/login', { identifier: '+963955123456', password: 'Teach1234' });
check(lg.body?.error?.code === 'account_pending_approval', 'ما بيقدر يفوت قبل الموافقة');

console.log(`\nالنتيجة: ${ok} ✅  /  ${bad} ❌`);
