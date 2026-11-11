import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionStudents } from '../lib/notify.js';
import { assertCanTeach, assertCanViewStudent, studentSection, visibleSectionIds } from '../lib/scope.js';
import { parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const assignmentsRouter = Router();

async function attachOwnFiles(db, ctx, table, keyCol, keyVal, fileIds) {
  if (!fileIds?.length) return;
  const own = await db.query('SELECT id FROM files WHERE id = ANY($1::uuid[]) AND uploaded_by = $2', [fileIds, ctx.userId]);
  if (own.rows.length !== new Set(fileIds).size) throw badRequest('invalid_files', 'Attach only files you uploaded');
  for (const f of own.rows) {
    await db.query(`INSERT INTO ${table} (${keyCol}, file_id, institution_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [keyVal, f.id, ctx.institutionId]);
  }
}

const createSchema = z.object({
  section_id: uuid,
  subject_id: uuid,
  title: z.string().min(2).max(200),
  description: z.string().max(10000).optional(),
  instructions: z.string().max(5000).optional(),
  due_at: z.string().datetime({ offset: true }),
  max_score: z.number().positive().max(1000).default(100),
  file_ids: z.array(uuid).max(10).optional(),
});

assignmentsRouter.post('/', requirePerm('assignments.create'), async (req, res) => {
  const b = parse(createSchema, req.body);
  if (new Date(b.due_at) <= new Date()) throw badRequest('due_in_past', 'Due date must be in the future');
  const row = await req.tx(async (db) => {
    // a teacher can only send homework to a class+subject they are assigned to
    await assertCanTeach(db, req.ctx, b.section_id, b.subject_id);
    const a = (await db.query(
      `INSERT INTO assignments (institution_id, teacher_user_id, section_id, subject_id, title, description, instructions, due_at, max_score)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [req.ctx.institutionId, req.ctx.userId, b.section_id, b.subject_id, b.title, b.description, b.instructions, b.due_at, b.max_score],
    )).rows[0];
    await attachOwnFiles(db, req.ctx, 'assignment_attachments', 'assignment_id', a.id, b.file_ids);
    const students = await sectionStudents(db, b.section_id);
    const subject = (await db.query('SELECT name FROM subjects WHERE id = $1', [b.subject_id])).rows[0];
    const payload = { type: 'assignment_created', title: `وظيفة جديدة: ${subject?.name || ''}`, body: b.title, data: { assignment_id: a.id, section_id: b.section_id } };
    await notify(db, req.ctx.institutionId, students, payload);
    await notify(db, req.ctx.institutionId, await parentsOf(db, students), payload);
    await audit(db, req.ctx, 'assignment.created', 'assignment', a.id, { section_id: b.section_id, subject_id: b.subject_id, title: b.title, recipients: students.length });
    return a;
  });
  res.status(201).json(row);
});

assignmentsRouter.get('/', async (req, res) => {
  const studentId = req.query.student_id || (req.ctx.roles.includes('student') ? req.ctx.userId : null);
  const rows = await req.tx(async (db) => {
    let sectionFilter = req.query.section_id ? [req.query.section_id] : null;
    if (studentId) {
      await assertCanViewStudent(db, req.ctx, studentId);
      const sec = await studentSection(db, studentId);
      sectionFilter = sec ? [sec.section_id] : [];
    } else {
      const visible = await visibleSectionIds(db, req.ctx);
      if (visible) sectionFilter = sectionFilter ? sectionFilter.filter((s) => visible.includes(s)) : visible;
      else if (!req.ctx.perms.has('assignments.view_all') && !req.ctx.perms.has('assignments.create')) sectionFilter = [];
    }
    const mineOnly = req.query.mine === 'true';
    return (await db.query(
      `SELECT a.*, sb.name AS subject_name, u.full_name AS teacher_name, (c.name || ' – ' || s.name) AS section_name,
              (SELECT count(*) FROM assignment_submissions x WHERE x.assignment_id = a.id)::int AS submissions_count,
              (SELECT count(*) FROM enrollments e WHERE e.section_id = a.section_id AND e.status = 'active')::int AS students_count,
              ms.id AS my_submission_id, ms.status AS my_submission_status, ms.score AS my_score
         FROM assignments a JOIN subjects sb ON sb.id = a.subject_id JOIN users u ON u.id = a.teacher_user_id
         JOIN sections s ON s.id = a.section_id JOIN classes c ON c.id = s.class_id
         LEFT JOIN assignment_submissions ms ON ms.assignment_id = a.id AND ms.student_user_id = $2
        WHERE NOT a.is_deleted AND ($1::uuid[] IS NULL OR a.section_id = ANY($1))
          AND (NOT $3 OR a.teacher_user_id = $4)
        ORDER BY a.published_at DESC LIMIT 300`,
      [sectionFilter, studentId, mineOnly, req.ctx.userId],
    )).rows;
  });
  res.json(rows);
});

async function loadAssignment(db, ctx, id) {
  const a = (await db.query(
    `SELECT a.*, sb.name AS subject_name, u.full_name AS teacher_name, (c.name || ' – ' || s.name) AS section_name
       FROM assignments a JOIN subjects sb ON sb.id = a.subject_id JOIN users u ON u.id = a.teacher_user_id
       JOIN sections s ON s.id = a.section_id JOIN classes c ON c.id = s.class_id WHERE a.id = $1 AND NOT a.is_deleted`, [id])).rows[0];
  if (!a) throw notFound();
  const visible = await visibleSectionIds(db, ctx);
  if (visible && !visible.includes(a.section_id)) throw notFound();
  return a;
}

assignmentsRouter.get('/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const a = await loadAssignment(db, req.ctx, id);
    a.attachments = (await db.query('SELECT f.id, f.original_name, f.mime_type, f.size_bytes FROM assignment_attachments x JOIN files f ON f.id = x.file_id WHERE x.assignment_id = $1', [id])).rows;
    const isStaff = req.ctx.isAdmin || a.teacher_user_id === req.ctx.userId || req.ctx.perms.has('assignments.view_all');
    if (isStaff) {
      // who submitted and who did not
      a.students = (await db.query(
        `SELECT u.id AS student_id, u.full_name, s.id AS submission_id, s.status, s.submitted_at, s.score, s.feedback,
                array(SELECT jsonb_build_object('id', f.id, 'name', f.original_name, 'mime_type', f.mime_type)
                        FROM submission_attachments sa JOIN files f ON f.id = sa.file_id WHERE sa.submission_id = s.id) AS files
           FROM enrollments e JOIN users u ON u.id = e.student_user_id
           LEFT JOIN assignment_submissions s ON s.assignment_id = $1 AND s.student_user_id = u.id
          WHERE e.section_id = $2 AND e.status = 'active' ORDER BY u.full_name`, [id, a.section_id])).rows;
    } else {
      const studentId = req.ctx.roles.includes('student') ? req.ctx.userId : req.query.student_id;
      if (studentId) {
        await assertCanViewStudent(db, req.ctx, studentId);
        const s = (await db.query('SELECT * FROM assignment_submissions WHERE assignment_id = $1 AND student_user_id = $2', [id, studentId])).rows[0];
        if (s) s.files = (await db.query('SELECT f.id, f.original_name, f.mime_type FROM submission_attachments sa JOIN files f ON f.id = sa.file_id WHERE sa.submission_id = $1', [s.id])).rows;
        a.submission = s || null;
      }
    }
    return a;
  });
  res.json(out);
});

assignmentsRouter.patch('/:id', requirePerm('assignments.create'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(createSchema.omit({ section_id: true, subject_id: true, file_ids: true }).partial(), req.body);
  const out = await req.tx(async (db) => {
    const a = await loadAssignment(db, req.ctx, id);
    if (a.teacher_user_id !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    const keys = Object.keys(b);
    if (!keys.length) return a;
    const r = (await db.query(`UPDATE assignments SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')}, updated_at = now() WHERE id = $1 RETURNING *`, [id, ...keys.map((k) => b[k])])).rows[0];
    if (b.due_at) {
      const students = await sectionStudents(db, a.section_id);
      await notify(db, req.ctx.institutionId, students, { type: 'assignment_updated', title: 'تعديل موعد تسليم وظيفة', body: a.title, data: { assignment_id: id } });
    }
    await audit(db, req.ctx, 'assignment.updated', 'assignment', id, { before: { title: a.title, due_at: a.due_at }, changes: b });
    return r;
  });
  res.json(out);
});

assignmentsRouter.delete('/:id', requirePerm('assignments.create'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const a = await loadAssignment(db, req.ctx, id);
    if (a.teacher_user_id !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    await db.query('UPDATE assignments SET is_deleted = true, updated_at = now() WHERE id = $1', [id]); // soft delete keeps history for monitoring
    await audit(db, req.ctx, 'assignment.deleted', 'assignment', id, { title: a.title });
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ student submissions
assignmentsRouter.post('/:id/submit', async (req, res) => {
  if (!req.ctx.roles.includes('student')) throw forbidden('students_only');
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ answer_text: z.string().max(20000).optional(), file_ids: z.array(uuid).max(10).optional() })
    .refine((x) => x.answer_text || x.file_ids?.length, 'answer text or files required'), req.body);
  const out = await req.tx(async (db) => {
    const a = await loadAssignment(db, req.ctx, id);
    const sec = await studentSection(db, req.ctx.userId);
    if (sec?.section_id !== a.section_id) throw forbidden('not_in_section');
    const existing = (await db.query('SELECT * FROM assignment_submissions WHERE assignment_id = $1 AND student_user_id = $2 FOR UPDATE', [id, req.ctx.userId])).rows[0];
    if (existing?.status === 'graded') throw badRequest('already_graded', 'This submission was already graded');
    const status = new Date() > new Date(a.due_at) ? 'late' : 'submitted';
    const s = (await db.query(
      `INSERT INTO assignment_submissions (institution_id, assignment_id, student_user_id, answer_text, status)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (assignment_id, student_user_id) DO UPDATE SET answer_text = EXCLUDED.answer_text, status = EXCLUDED.status, submitted_at = now()
       RETURNING *`,
      [req.ctx.institutionId, id, req.ctx.userId, b.answer_text || null, status],
    )).rows[0];
    if (b.file_ids?.length) {
      await db.query('DELETE FROM submission_attachments WHERE submission_id = $1', [s.id]);
      await attachOwnFiles(db, req.ctx, 'submission_attachments', 'submission_id', s.id, b.file_ids);
    }
    await notify(db, req.ctx.institutionId, [a.teacher_user_id], { type: 'submission_received', title: 'تسليم وظيفة', body: `${req.ctx.name}: ${a.title}`, data: { assignment_id: id, submission_id: s.id } });
    await audit(db, req.ctx, existing ? 'submission.updated' : 'submission.created', 'assignment_submission', s.id, { assignment_id: id, status });
    return s;
  });
  res.status(201).json(out);
});

async function gradeSubmission(req, res) {
  const id = parse(uuid, req.params.id);
  const sid = parse(uuid, req.params.sid);
  const b = parse(z.object({ score: z.number().nonnegative(), feedback: z.string().max(5000).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const a = await loadAssignment(db, req.ctx, id);
    await assertCanTeach(db, req.ctx, a.section_id, a.subject_id);
    if (b.score > a.max_score) throw badRequest('score_above_max', `Max score is ${a.max_score}`);
    const s = (await db.query(
      `UPDATE assignment_submissions SET score = $3, feedback = $4, status = 'graded', graded_by = $5, graded_at = now()
        WHERE id = $1 AND assignment_id = $2 RETURNING *`, [sid, id, b.score, b.feedback || null, req.ctx.userId])).rows[0];
    if (!s) throw notFound();
    await db.query(
      `INSERT INTO grades (institution_id, student_user_id, subject_id, section_id, source, source_id, title, score, max_score, comment, entered_by)
       VALUES ($1,$2,$3,$4,'assignment',$5,$6,$7,$8,$9,$10)
       ON CONFLICT (student_user_id, source, source_id) WHERE source_id IS NOT NULL
       DO UPDATE SET score = EXCLUDED.score, comment = EXCLUDED.comment, entered_by = EXCLUDED.entered_by, updated_at = now()`,
      [req.ctx.institutionId, s.student_user_id, a.subject_id, a.section_id, id, a.title, b.score, a.max_score, b.feedback || null, req.ctx.userId],
    );
    const payload = { type: 'assignment_graded', title: 'تم تصحيح الوظيفة', body: `${a.title}: ${b.score}/${a.max_score}`, data: { assignment_id: id } };
    await notify(db, req.ctx.institutionId, [s.student_user_id], payload);
    await notify(db, req.ctx.institutionId, await parentsOf(db, [s.student_user_id]), payload);
    await audit(db, req.ctx, 'submission.graded', 'assignment_submission', sid, { score: b.score, student_user_id: s.student_user_id });
    return s;
  });
  res.json(out);
}
assignmentsRouter.post('/:id/submissions/:sid/grade', requirePerm('grades.enter'), gradeSubmission);

/** Grade a student directly (e.g. work handed in on paper, or zero for no submission). */
assignmentsRouter.post('/:id/students/:studentId/grade', requirePerm('grades.enter'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const studentId = parse(uuid, req.params.studentId);
  const b = parse(z.object({ score: z.number().nonnegative(), feedback: z.string().max(5000).optional() }), req.body);
  const out = await req.tx(async (db) => {
    const a = await loadAssignment(db, req.ctx, id);
    await assertCanTeach(db, req.ctx, a.section_id, a.subject_id);
    const sec = await studentSection(db, studentId);
    if (sec?.section_id !== a.section_id) throw badRequest('student_not_in_section');
    const s = (await db.query(
      `INSERT INTO assignment_submissions (institution_id, assignment_id, student_user_id, status, submitted_at)
       VALUES ($1,$2,$3,'returned', now()) ON CONFLICT (assignment_id, student_user_id) DO UPDATE SET assignment_id = EXCLUDED.assignment_id
       RETURNING id`, [req.ctx.institutionId, id, studentId])).rows[0];
    return s.id;
  });
  req.params.sid = out; // then grade it like any submission
  return gradeSubmission(req, res);
});
