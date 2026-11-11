// Usage:
//   SUPER_ADMIN_EMAIL=... SUPER_ADMIN_PASSWORD=... node scripts/seed.js          -> base data + super admin
//   node scripts/seed.js --demo                                                -> also demo school + university with test accounts
import { fileURLToPath } from 'node:url';
import { pool, system, withTx } from '../src/db.js';
import { hashPassword } from '../src/lib/password.js';
import { PERMISSIONS, ROLE_PERMISSIONS } from '../src/lib/rbac.js';
import { createInstitutionUser, linkParent } from '../src/lib/users.js';
import { migrate } from './migrate.js';

export const DEMO_PASSWORD = 'Demo12345';

export async function seedBase({ superEmail, superPassword } = {}) {
  await system(async (db) => {
    for (const [code, name, dir] of [['ar', 'العربية', 'rtl'], ['en', 'English', 'ltr'], ['tr', 'Türkçe', 'ltr']]) {
      await db.query('INSERT INTO languages (code, name, direction) VALUES ($1,$2,$3) ON CONFLICT (code) DO NOTHING', [code, name, dir]);
    }
    for (const [name, max, price] of [['Basic', 300, 49], ['Pro', 1500, 149], ['Enterprise', null, 499]]) {
      await db.query('INSERT INTO plans (name, max_students, price_monthly) VALUES ($1,$2,$3) ON CONFLICT (name) DO NOTHING', [name, max, price]);
    }
    for (const [code, description] of Object.entries(PERMISSIONS)) {
      await db.query('INSERT INTO permissions (code, description) VALUES ($1,$2) ON CONFLICT (code) DO UPDATE SET description = EXCLUDED.description', [code, description]);
    }
    await db.query('DELETE FROM role_permissions');
    for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) {
      for (const p of perms) await db.query('INSERT INTO role_permissions (role, permission_code) VALUES ($1,$2)', [role, p]);
    }
    if (superEmail && superPassword) {
      const existing = (await db.query('SELECT id FROM users WHERE institution_id IS NULL AND email = $1', [superEmail.toLowerCase()])).rows[0];
      if (!existing) {
        const u = (await db.query(
          "INSERT INTO users (full_name, email, password_hash) VALUES ('Platform Admin', $1, $2) RETURNING id",
          [superEmail.toLowerCase(), await hashPassword(superPassword)])).rows[0];
        await db.query("INSERT INTO user_roles (user_id, role) VALUES ($1, 'super_admin')", [u.id]);
        console.log(`super admin created: ${superEmail}`);
      }
    }
  });
}

async function makeInstitution(db, { code, name, type, city }) {
  const i = (await db.query(
    "INSERT INTO institutions (code, name, type, country, city, subscription_status) VALUES ($1,$2,$3,'SY',$4,'active') RETURNING *",
    [code, name, type, city])).rows[0];
  await db.query("INSERT INTO institution_settings (institution_id, timezone, allow_student_absence_requests) VALUES ($1, 'Asia/Damascus', $2)", [i.id, type === 'university']);
  return i;
}

export async function seedDemo() {
  const accounts = [];
  const exists = await system(async (db) => (await db.query("SELECT 1 FROM institutions WHERE code = 'demo-school'")).rows.length);
  if (exists) { console.log('demo data already present'); return accounts; }

  // ------------------------------------------------------------- school
  const school = await system((db) => makeInstitution(db, { code: 'demo-school', name: 'مدرسة النور النموذجية', type: 'school', city: 'دمشق' }));
  await withTx({ institutionId: school.id }, async (db) => {
    const ctx = { institutionId: school.id, institutionType: 'school', roles: ['school_principal'], userId: null };
    const mk = async (full_name, email, roles, extra = {}) => {
      const r = await createInstitutionUser(db, ctx, { full_name, email, roles, password: DEMO_PASSWORD, ...extra });
      accounts.push({ institution: 'demo-school', email, roles: roles.join(','), password: DEMO_PASSWORD });
      return r.user.id;
    };
    const principal = await mk('أحمد المدير', 'principal@demo-school.test', ['school_principal']);
    ctx.userId = principal;
    await db.query('UPDATE institutions SET principal_user_id = $1 WHERE id = $2', [principal, school.id]);
    await mk('سلمى الوكيلة', 'vice@demo-school.test', ['vice_principal']);
    await mk('خالد المشرف', 'supervisor@demo-school.test', ['supervisor']);
    await mk('رنا الإدارية', 'staff@demo-school.test', ['staff']);

    const year = (await db.query("INSERT INTO academic_years (institution_id, name, starts_on, ends_on, is_current) VALUES ($1,'2026-2027','2026-09-01','2027-06-30',true) RETURNING id", [school.id])).rows[0].id;
    await db.query('UPDATE institutions SET current_academic_year_id = $1 WHERE id = $2', [year, school.id]);
    const stage = (await db.query("INSERT INTO stages (institution_id, name, sort) VALUES ($1,'المرحلة الابتدائية',1) RETURNING id", [school.id])).rows[0].id;
    const subjects = {};
    for (const n of ['رياضيات', 'علوم', 'عربي', 'إنجليزي']) subjects[n] = (await db.query('INSERT INTO subjects (institution_id, name) VALUES ($1,$2) RETURNING id', [school.id, n])).rows[0].id;
    const room = (await db.query("INSERT INTO rooms (institution_id, name) VALUES ($1,'غرفة 101') RETURNING id", [school.id])).rows[0].id;

    const t1 = await mk('الآنسة ليلى (رياضيات)', 'teacher.math@demo-school.test', ['teacher']);
    const t2 = await mk('الأستاذ سامر (علوم)', 'teacher.science@demo-school.test', ['teacher']);
    const t3 = await mk('الآنسة هدى (عربي وإنجليزي)', 'teacher.lang@demo-school.test', ['teacher']);

    const sections = {};
    for (const [className, level] of [['الصف الأول', 1], ['الصف الثاني', 2]]) {
      const cls = (await db.query('INSERT INTO classes (institution_id, stage_id, name, level) VALUES ($1,$2,$3,$4) RETURNING id', [school.id, stage, className, level])).rows[0].id;
      for (const s of ['A', 'B']) {
        sections[`${level}${s}`] = (await db.query('INSERT INTO sections (institution_id, class_id, name, academic_year_id, homeroom_teacher_id) VALUES ($1,$2,$3,$4,$5) RETURNING id',
          [school.id, cls, s, year, level === 1 ? t1 : t2])).rows[0].id;
      }
    }
    for (const sec of Object.values(sections)) {
      await db.query('INSERT INTO teacher_assignments (institution_id, teacher_user_id, section_id, subject_id, planned_assignments, planned_exams) VALUES ($1,$2,$3,$4,12,3),($1,$5,$3,$6,10,3),($1,$7,$3,$8,10,2),($1,$7,$3,$9,8,2)',
        [school.id, t1, sec, subjects['رياضيات'], t2, subjects['علوم'], t3, subjects['عربي'], subjects['إنجليزي']]);
    }
    // timetable for 1A, Sunday..Thursday, 6 periods (the example in the spec)
    const tt = (await db.query('INSERT INTO timetables (institution_id, section_id) VALUES ($1,$2) RETURNING id', [school.id, sections['1A']])).rows[0].id;
    const order = [['رياضيات', t1], ['علوم', t2], ['عربي', t3], ['رياضيات', t1], ['عربي', t3], ['إنجليزي', t3]];
    for (let d = 0; d <= 4; d++) {
      for (let p = 0; p < 6; p++) {
        const start = `${String(8 + p).padStart(2, '0')}:00`; const end = `${String(8 + p).padStart(2, '0')}:45`;
        await db.query('INSERT INTO timetable_periods (institution_id, timetable_id, day_of_week, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
          [school.id, tt, d, p + 1, subjects[order[p][0]], order[p][1], room, start, end]);
      }
    }
    const s1 = await mk('يوسف الطالب', 'student1@demo-school.test', ['student'], { student_no: 'S-1001', section_id: sections['1A'], date_of_birth: '2019-03-10' });
    const s2 = await mk('مريم الطالبة', 'student2@demo-school.test', ['student'], { student_no: 'S-1002', section_id: sections['1A'], date_of_birth: '2019-07-22' });
    const s3 = await mk('عمر الطالب', 'student3@demo-school.test', ['student'], { student_no: 'S-2001', section_id: sections['2A'], date_of_birth: '2018-01-05' });
    const parent = await mk('أبو يوسف (ولي أمر)', 'parent@demo-school.test', ['parent'], { phone: '+963900000001' });
    await linkParent(db, ctx, parent, s1, 'father', true);
    await linkParent(db, ctx, parent, s3, 'father', true); // one parent, two children
    const parent2 = await mk('أم مريم (ولية أمر)', 'parent2@demo-school.test', ['parent']);
    await linkParent(db, ctx, parent2, s2, 'mother', true);
  });

  // ------------------------------------------------------------- university
  const uni = await system((db) => makeInstitution(db, { code: 'demo-university', name: 'جامعة المستقبل', type: 'university', city: 'حلب' }));
  await withTx({ institutionId: uni.id }, async (db) => {
    const ctx = { institutionId: uni.id, institutionType: 'university', roles: ['university_president'], userId: null };
    const mk = async (full_name, email, roles, extra = {}) => {
      const r = await createInstitutionUser(db, ctx, { full_name, email, roles, password: DEMO_PASSWORD, ...extra });
      accounts.push({ institution: 'demo-university', email, roles: roles.join(','), password: DEMO_PASSWORD });
      return r.user.id;
    };
    const president = await mk('د. نادر رئيس الجامعة', 'president@demo-university.test', ['university_president']);
    ctx.userId = president;
    await db.query('UPDATE institutions SET principal_user_id = $1 WHERE id = $2', [president, uni.id]);
    const college = (await db.query("INSERT INTO colleges (institution_id, name) VALUES ($1,'كلية الهندسة') RETURNING id", [uni.id])).rows[0].id;
    const dept = (await db.query("INSERT INTO departments (institution_id, college_id, name) VALUES ($1,$2,'هندسة الحاسوب') RETURNING id", [uni.id, college])).rows[0].id;
    const year = (await db.query("INSERT INTO academic_years (institution_id, name, starts_on, ends_on, is_current) VALUES ($1,'2026-2027','2026-09-15','2027-07-15',true) RETURNING id", [uni.id])).rows[0].id;
    const sem = (await db.query("INSERT INTO semesters (institution_id, academic_year_id, name, starts_on, ends_on) VALUES ($1,$2,'الفصل الأول','2026-09-15','2027-01-31') RETURNING id", [uni.id, year])).rows[0].id;
    const cls = (await db.query("INSERT INTO classes (institution_id, department_id, name, level) VALUES ($1,$2,'السنة الثانية',2) RETURNING id", [uni.id, dept])).rows[0].id;
    const sec = (await db.query("INSERT INTO sections (institution_id, class_id, name, academic_year_id) VALUES ($1,$2,'المجموعة 1',$3) RETURNING id", [uni.id, cls, year])).rows[0].id;
    const hall = (await db.query("INSERT INTO rooms (institution_id, name, kind, capacity) VALUES ($1,'المدرج A','hall',200) RETURNING id", [uni.id])).rows[0].id;
    const algo = (await db.query("INSERT INTO subjects (institution_id, name, code, department_id, credits) VALUES ($1,'الخوارزميات','CS201',$2,4) RETURNING id", [uni.id, dept])).rows[0].id;
    const db2 = (await db.query("INSERT INTO subjects (institution_id, name, code, department_id, credits) VALUES ($1,'قواعد البيانات','CS205',$2,3) RETURNING id", [uni.id, dept])).rows[0].id;
    await db.query('INSERT INTO courses (institution_id, subject_id, class_id, semester_id, title) VALUES ($1,$2,$3,$4,$5),($1,$6,$3,$4,$7)', [uni.id, algo, cls, sem, 'الخوارزميات 1', db2, 'قواعد البيانات 1']);
    const p1 = await mk('د. سارة (خوارزميات)', 'prof.algo@demo-university.test', ['professor']);
    const p2 = await mk('د. باسل (قواعد بيانات)', 'prof.db@demo-university.test', ['professor']);
    await db.query('INSERT INTO teacher_assignments (institution_id, teacher_user_id, section_id, subject_id, planned_assignments, planned_exams) VALUES ($1,$2,$3,$4,6,2),($1,$5,$3,$6,5,2)', [uni.id, p1, sec, algo, p2, db2]);
    const tt = (await db.query('INSERT INTO timetables (institution_id, section_id, semester_id) VALUES ($1,$2,$3) RETURNING id', [uni.id, sec, sem])).rows[0].id;
    for (let d = 0; d <= 4; d++) {
      await db.query("INSERT INTO timetable_periods (institution_id, timetable_id, day_of_week, period_no, subject_id, teacher_user_id, room_id, starts_at, ends_at) VALUES ($1,$2,$3,1,$4,$5,$6,'09:00','10:30'),($1,$2,$3,2,$7,$8,$6,'11:00','12:30')",
        [uni.id, tt, d, algo, p1, hall, db2, p2]);
    }
    await mk('ليان الطالبة الجامعية', 'student@demo-university.test', ['student'], { student_no: 'U-2026-001', section_id: sec, is_minor: false });
  });

  // ------------------------------------------------------------- platform admin
  await system(async (db) => {
    const email = 'admin@platform.test';
    if (!(await db.query('SELECT 1 FROM users WHERE email = $1 AND institution_id IS NULL', [email])).rows.length) {
      const u = (await db.query("INSERT INTO users (full_name, email, password_hash) VALUES ('مدير المنصة', $1, $2) RETURNING id", [email, await hashPassword(DEMO_PASSWORD)])).rows[0];
      await db.query("INSERT INTO user_roles (user_id, role) VALUES ($1,'super_admin')", [u.id]);
    }
    accounts.unshift({ institution: '(platform)', email, roles: 'super_admin', password: DEMO_PASSWORD });
  });
  return accounts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await migrate();
  await seedBase({ superEmail: process.env.SUPER_ADMIN_EMAIL, superPassword: process.env.SUPER_ADMIN_PASSWORD });
  if (process.argv.includes('--demo')) {
    if (process.env.NODE_ENV === 'production') throw new Error('Refusing to load demo data in production');
    const accounts = await seedDemo();
    if (accounts.length) console.table(accounts);
  }
  await pool.end();
}
