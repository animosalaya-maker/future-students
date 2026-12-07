import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, notFound } from '../lib/errors.js';
import { visibleSectionIds } from '../lib/scope.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const structureRouter = Router();

const optUuid = uuid.nullable().optional();

// Simple tenant-owned entities share one CRUD implementation.
// Column names come only from these schemas (never from user input), so the SQL is safe.
const ENTITIES = {
  'academic-years': { table: 'academic_years', order: 'starts_on DESC', schema: z.object({ name: z.string().min(2), starts_on: dateStr, ends_on: dateStr, is_current: z.boolean().optional() }) },
  semesters: { table: 'semesters', order: 'starts_on', schema: z.object({ academic_year_id: uuid, name: z.string().min(1), starts_on: dateStr, ends_on: dateStr }) },
  holidays: { table: 'holidays', order: 'starts_on', schema: z.object({ name: z.string().min(2), starts_on: dateStr, ends_on: dateStr }) },
  stages: { table: 'stages', order: 'sort, name', schema: z.object({ name: z.string().min(1), sort: z.number().int().optional(), kind: z.enum(['kindergarten', 'primary', 'basic', 'middle', 'secondary', 'baccalaureate', 'other']).optional() }) },
  colleges: { table: 'colleges', order: 'name', schema: z.object({ name: z.string().min(2) }) },
  departments: { table: 'departments', order: 'name', schema: z.object({ name: z.string().min(2), college_id: optUuid }) },
  classes: { table: 'classes', order: 'level, name', schema: z.object({ name: z.string().min(1), level: z.number().int().min(0).default(1), stage_id: optUuid, department_id: optUuid, track: z.enum(['general', 'scientific', 'literary', 'vocational', 'technical']).nullable().optional() }) },
  rooms: { table: 'rooms', order: 'name', schema: z.object({ name: z.string().min(1), kind: z.enum(['classroom', 'hall', 'lab', 'other']).default('classroom'), capacity: z.number().int().positive().nullable().optional() }) },
  subjects: { table: 'subjects', order: 'name', schema: z.object({ name: z.string().min(1), code: z.string().max(30).nullable().optional(), department_id: optUuid, credits: z.number().nonnegative().nullable().optional() }) },
  courses: { table: 'courses', order: 'title', schema: z.object({ subject_id: uuid, class_id: optUuid, semester_id: optUuid, title: z.string().nullable().optional() }) },
};

for (const [path, def] of Object.entries(ENTITIES)) {
  structureRouter.get(`/${path}`, async (req, res) => {
    res.json(await req.tx(async (db) => (await db.query(`SELECT * FROM ${def.table} ORDER BY ${def.order}`)).rows));
  });

  structureRouter.post(`/${path}`, requirePerm('structure.manage'), async (req, res) => {
    const b = parse(def.schema, req.body);
    const row = await req.tx(async (db) => {
      if (def.table === 'academic_years' && b.is_current) await db.query('UPDATE academic_years SET is_current = false');
      const keys = Object.keys(b);
      const r = (await db.query(
        `INSERT INTO ${def.table} (institution_id, ${keys.join(', ')}) VALUES ($1, ${keys.map((_, n) => `$${n + 2}`).join(', ')}) RETURNING *`,
        [req.ctx.institutionId, ...keys.map((k) => b[k])],
      )).rows[0];
      if (def.table === 'academic_years' && b.is_current) await db.query('UPDATE institutions SET current_academic_year_id = $1 WHERE id = $2', [r.id, req.ctx.institutionId]);
      await audit(db, req.ctx, `${def.table}.created`, def.table, r.id, b);
      return r;
    });
    res.status(201).json(row);
  });

  structureRouter.patch(`/${path}/:id`, requirePerm('structure.manage'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    const b = parse(def.schema.partial(), req.body);
    const keys = Object.keys(b);
    if (!keys.length) throw badRequest('empty_update');
    const row = await req.tx(async (db) => {
      if (def.table === 'academic_years' && b.is_current) await db.query('UPDATE academic_years SET is_current = false');
      const r = (await db.query(
        `UPDATE ${def.table} SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE id = $1 RETURNING *`,
        [id, ...keys.map((k) => b[k])],
      )).rows[0];
      if (!r) throw notFound();
      await audit(db, req.ctx, `${def.table}.updated`, def.table, id, b);
      return r;
    });
    res.json(row);
  });

  structureRouter.delete(`/${path}/:id`, requirePerm('structure.manage'), async (req, res) => {
    const id = parse(uuid, req.params.id);
    await req.tx(async (db) => {
      const r = await db.query(`DELETE FROM ${def.table} WHERE id = $1 RETURNING id`, [id]);
      if (!r.rowCount) throw notFound();
      await audit(db, req.ctx, `${def.table}.deleted`, def.table, id);
    });
    res.json({ ok: true });
  });
}

// ------------------------------------------------------------ sections (class groups)
const sectionSchema = z.object({ class_id: uuid, name: z.string().min(1), academic_year_id: optUuid, homeroom_teacher_id: optUuid });

structureRouter.get('/sections', async (req, res) => {
  const rows = await req.tx(async (db) => {
    const visible = await visibleSectionIds(db, req.ctx);
    return (await db.query(
      `SELECT s.*, c.name AS class_name, c.level, st.name AS stage_name, d.name AS department_name,
              (c.name || ' – ' || s.name) AS display_name, h.full_name AS homeroom_teacher_name,
              (SELECT count(*) FROM enrollments e WHERE e.section_id = s.id AND e.status = 'active')::int AS student_count
         FROM sections s JOIN classes c ON c.id = s.class_id
         LEFT JOIN stages st ON st.id = c.stage_id LEFT JOIN departments d ON d.id = c.department_id
         LEFT JOIN users h ON h.id = s.homeroom_teacher_id
        WHERE ($1::uuid[] IS NULL OR s.id = ANY($1))
        ORDER BY c.level, c.name, s.name`,
      [visible],
    )).rows;
  });
  res.json(rows);
});

structureRouter.post('/sections', requirePerm('structure.manage'), async (req, res) => {
  const b = parse(sectionSchema, req.body);
  const row = await req.tx(async (db) => {
    const r = (await db.query(
      `INSERT INTO sections (institution_id, class_id, name, academic_year_id, homeroom_teacher_id)
       VALUES ($1,$2,$3,coalesce($4,(SELECT current_academic_year_id FROM institutions WHERE id = $1)),$5) RETURNING *`,
      [req.ctx.institutionId, b.class_id, b.name, b.academic_year_id || null, b.homeroom_teacher_id || null],
    )).rows[0];
    await audit(db, req.ctx, 'sections.created', 'section', r.id, b);
    return r;
  });
  res.status(201).json(row);
});

structureRouter.patch('/sections/:id', requirePerm('structure.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(sectionSchema.partial(), req.body);
  const keys = Object.keys(b);
  if (!keys.length) throw badRequest('empty_update');
  const row = await req.tx(async (db) => {
    const r = (await db.query(`UPDATE sections SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE id = $1 RETURNING *`, [id, ...keys.map((k) => b[k])])).rows[0];
    if (!r) throw notFound();
    await audit(db, req.ctx, 'sections.updated', 'section', id, b);
    return r;
  });
  res.json(row);
});

structureRouter.delete('/sections/:id', requirePerm('structure.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = await db.query('DELETE FROM sections WHERE id = $1', [id]);
    if (!r.rowCount) throw notFound();
    await audit(db, req.ctx, 'sections.deleted', 'section', id);
  });
  res.json({ ok: true });
});

/** Everything that belongs to one class group: students, teachers, subjects. */
structureRouter.get('/sections/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const visible = await visibleSectionIds(db, req.ctx);
    if (visible && !visible.includes(id)) throw notFound();
    const section = (await db.query(
      `SELECT s.*, c.name AS class_name, (c.name || ' – ' || s.name) AS display_name FROM sections s JOIN classes c ON c.id = s.class_id WHERE s.id = $1`, [id])).rows[0];
    if (!section) throw notFound();
    const seeStudents = req.ctx.roles.some((r) => !['student', 'parent'].includes(r));
    const students = seeStudents ? (await db.query(
      `SELECT u.id, u.full_name, st.student_no FROM enrollments e JOIN users u ON u.id = e.student_user_id
         LEFT JOIN students st ON st.user_id = u.id WHERE e.section_id = $1 AND e.status = 'active' ORDER BY u.full_name`, [id])).rows : [];
    const teachers = (await db.query(
      `SELECT ta.id AS assignment_id, u.id, u.full_name, sb.id AS subject_id, sb.name AS subject_name
         FROM teacher_assignments ta JOIN users u ON u.id = ta.teacher_user_id JOIN subjects sb ON sb.id = ta.subject_id
        WHERE ta.section_id = $1 ORDER BY sb.name`, [id])).rows;
    return { ...section, students, teachers };
  });
  res.json(out);
});

/**
 * End-of-year promotion: move students of one section to another (e.g. 9-A -> 10-A).
 * Students listed in `hold_back` stay; graduated: true marks the whole section as graduated instead.
 */
structureRouter.post('/promote', requirePerm('enrollment.manage'), async (req, res) => {
  const b = parse(z.object({
    from_section_id: uuid,
    to_section_id: uuid.optional(),
    graduate: z.boolean().default(false),
    hold_back: z.array(uuid).default([]),
  }).refine((x) => x.graduate || x.to_section_id, 'to_section_id or graduate required'), req.body);
  const out = await req.tx(async (db) => {
    if (!(await db.query('SELECT 1 FROM sections WHERE id = $1', [b.from_section_id])).rows.length) throw notFound('section_not_found');
    if (b.to_section_id === b.from_section_id) throw badRequest('same_section');
    const all = (await db.query("SELECT student_user_id FROM enrollments WHERE section_id = $1 AND status = 'active'", [b.from_section_id])).rows.map((r) => r.student_user_id);
    const students = all.filter((id) => !b.hold_back.includes(id));
    const heldBack = all.length - students.length;
    if (b.to_section_id && !(await db.query('SELECT 1 FROM sections WHERE id = $1', [b.to_section_id])).rows.length) throw notFound('section_not_found');
    for (const sid of students) {
      await db.query(`UPDATE enrollments SET status = $3 WHERE student_user_id = $1 AND section_id = $2 AND status = 'active'`,
        [sid, b.from_section_id, b.graduate ? 'graduated' : 'transferred']);
      if (!b.graduate) {
        await db.query(
          `INSERT INTO enrollments (institution_id, student_user_id, section_id) VALUES ($1,$2,$3)
           ON CONFLICT (student_user_id, section_id) DO UPDATE SET status = 'active', enrolled_at = now()`,
          [req.ctx.institutionId, sid, b.to_section_id]);
      }
    }
    await audit(db, req.ctx, b.graduate ? 'students.graduated' : 'students.promoted', 'section', b.from_section_id, { to: b.to_section_id || null, count: students.length, held_back: heldBack });
    return { moved: students.length, held_back: heldBack };
  });
  res.json(out);
});
