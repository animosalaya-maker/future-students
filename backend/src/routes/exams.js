import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf, sectionStudents } from '../lib/notify.js';
import { assertCanTeach, studentSection, visibleSectionIds } from '../lib/scope.js';
import { parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const examsRouter = Router();

const questionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('mcq'), prompt: z.string().min(1), options: z.array(z.string().min(1)).min(2).max(10), correct_answer: z.number().int().min(0), points: z.number().positive().default(1), image_file_id: uuid.optional() })
    .refine((q) => q.correct_answer < q.options.length, 'correct_answer out of range'),
  z.object({ type: z.literal('true_false'), prompt: z.string().min(1), correct_answer: z.boolean(), points: z.number().positive().default(1), image_file_id: uuid.optional() }),
  z.object({ type: z.literal('text'), prompt: z.string().min(1), points: z.number().positive().default(1), image_file_id: uuid.optional() }),
  z.object({ type: z.literal('file'), prompt: z.string().min(1), points: z.number().positive().default(1), image_file_id: uuid.optional() }),
]);

const examBase = z.object({
  section_id: uuid,
  subject_id: uuid,
  title: z.string().min(2).max(200),
  instructions: z.string().max(5000).optional(),
  duration_minutes: z.number().int().min(1).max(600),
  starts_at: z.string().datetime({ offset: true }),
  ends_at: z.string().datetime({ offset: true }),
  max_attempts: z.number().int().min(1).max(10).default(1),
  results_visibility: z.enum(['immediate', 'after_publish']).default('after_publish'),
  questions: z.array(questionSchema).min(1).max(200),
});
const examSchema = examBase.refine((e) => new Date(e.ends_at) > new Date(e.starts_at), 'ends_at must be after starts_at');

const isStaffFor = (ctx, exam) => ctx.isAdmin || exam.teacher_user_id === ctx.userId || ctx.perms.has('exams.view_all');

async function loadExam(db, ctx, id) {
  const e = (await db.query(
    `SELECT e.*, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name,
            (SELECT coalesce(sum(points),0) FROM exam_questions q WHERE q.exam_id = e.id) AS total_points
       FROM exams e JOIN subjects sb ON sb.id = e.subject_id JOIN sections s ON s.id = e.section_id JOIN classes c ON c.id = s.class_id
      WHERE e.id = $1`, [id])).rows[0];
  if (!e) throw notFound();
  const visible = await visibleSectionIds(db, ctx);
  if (visible && !visible.includes(e.section_id)) throw notFound();
  if (!isStaffFor(ctx, e) && e.status === 'draft') throw notFound();
  return e;
}

examsRouter.post('/', requirePerm('exams.create'), async (req, res) => {
  const b = parse(examSchema, req.body);
  const out = await req.tx(async (db) => {
    await assertCanTeach(db, req.ctx, b.section_id, b.subject_id);
    const e = (await db.query(
      `INSERT INTO exams (institution_id, teacher_user_id, section_id, subject_id, title, instructions, duration_minutes, starts_at, ends_at, max_attempts, results_visibility)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [req.ctx.institutionId, req.ctx.userId, b.section_id, b.subject_id, b.title, b.instructions, b.duration_minutes, b.starts_at, b.ends_at, b.max_attempts, b.results_visibility],
    )).rows[0];
    let n = 0;
    for (const q of b.questions) {
      await db.query(
        `INSERT INTO exam_questions (institution_id, exam_id, type, prompt, image_file_id, options, correct_answer, points, sort)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [req.ctx.institutionId, e.id, q.type, q.prompt, q.image_file_id || null, q.options ? JSON.stringify(q.options) : null,
          q.correct_answer === undefined ? null : JSON.stringify(q.correct_answer), q.points, n++],
      );
    }
    await audit(db, req.ctx, 'exam.created', 'exam', e.id, { title: b.title, section_id: b.section_id, questions: b.questions.length });
    return e;
  });
  res.status(201).json(out);
});

examsRouter.get('/', async (req, res) => {
  const rows = await req.tx(async (db) => {
    const visible = await visibleSectionIds(db, req.ctx);
    const student = req.ctx.roles.includes('student') ? req.ctx.userId : null;
    return (await db.query(
      `SELECT e.id, e.title, e.section_id, e.subject_id, e.teacher_user_id, e.duration_minutes, e.starts_at, e.ends_at, e.status,
              e.max_attempts, e.results_published_at, sb.name AS subject_name, (c.name || ' – ' || s.name) AS section_name,
              (SELECT count(*) FROM exam_attempts a WHERE a.exam_id = e.id AND a.student_user_id = $2)::int AS my_attempts,
              (SELECT a.id FROM exam_attempts a WHERE a.exam_id = e.id AND a.student_user_id = $2 ORDER BY a.attempt_no DESC LIMIT 1) AS my_last_attempt_id,
              (SELECT a.status FROM exam_attempts a WHERE a.exam_id = e.id AND a.student_user_id = $2 ORDER BY a.attempt_no DESC LIMIT 1) AS my_last_attempt_status
         FROM exams e JOIN subjects sb ON sb.id = e.subject_id JOIN sections s ON s.id = e.section_id JOIN classes c ON c.id = s.class_id
        WHERE ($1::uuid[] IS NULL OR e.section_id = ANY($1)) AND (e.status <> 'draft' OR e.teacher_user_id = $3 OR $4)
        ORDER BY e.starts_at DESC LIMIT 200`,
      [visible, student, req.ctx.userId, req.ctx.isAdmin],
    )).rows;
  });
  res.json(rows);
});

examsRouter.get('/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    const staff = isStaffFor(req.ctx, e);
    const qs = (await db.query('SELECT * FROM exam_questions WHERE exam_id = $1 ORDER BY sort', [id])).rows;
    if (!staff) {
      // students only see questions while they have an attempt open; never the correct answers
      const open = (await db.query("SELECT 1 FROM exam_attempts WHERE exam_id = $1 AND student_user_id = $2 AND status = 'in_progress' AND deadline_at > now()", [id, req.ctx.userId])).rows.length;
      e.questions = open ? qs.map(({ correct_answer, ...q }) => q) : [];
    } else {
      e.questions = qs;
    }
    return e;
  });
  res.json(out);
});

/** Edit a draft exam; sending questions replaces them all. */
examsRouter.patch('/:id', requirePerm('exams.create'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(examBase.partial().omit({ section_id: true, subject_id: true }), req.body);
  const out = await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    if (e.teacher_user_id !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    if (e.status !== 'draft') throw badRequest('only_drafts_editable');
    const { questions, ...fields } = b;
    const keys = Object.keys(fields);
    if (keys.length) await db.query(`UPDATE exams SET ${keys.map((k, n) => `${k} = $${n + 2}`).join(', ')} WHERE id = $1`, [id, ...keys.map((k) => fields[k])]);
    const cur = (await db.query('SELECT starts_at, ends_at FROM exams WHERE id = $1', [id])).rows[0];
    if (new Date(cur.ends_at) <= new Date(cur.starts_at)) throw badRequest('ends_before_start');
    if (questions) {
      await db.query('DELETE FROM exam_questions WHERE exam_id = $1', [id]);
      let n = 0;
      for (const q of questions) {
        await db.query(
          `INSERT INTO exam_questions (institution_id, exam_id, type, prompt, image_file_id, options, correct_answer, points, sort)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [req.ctx.institutionId, id, q.type, q.prompt, q.image_file_id || null, q.options ? JSON.stringify(q.options) : null,
            q.correct_answer === undefined ? null : JSON.stringify(q.correct_answer), q.points, n++]);
      }
    }
    await audit(db, req.ctx, 'exam.updated', 'exam', id, { fields: keys, questions: questions?.length });
    return loadExam(db, req.ctx, id);
  });
  res.json(out);
});

examsRouter.post('/:id/publish', requirePerm('exams.create'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    if (e.teacher_user_id !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    if (e.status !== 'draft') throw badRequest('already_published');
    await db.query("UPDATE exams SET status = 'published' WHERE id = $1", [id]);
    const students = await sectionStudents(db, e.section_id);
    const payload = { type: 'exam_scheduled', title: `امتحان: ${e.subject_name}`, body: `${e.title} – ${new Date(e.starts_at).toISOString().slice(0, 16).replace('T', ' ')}`, data: { exam_id: id } };
    await notify(db, req.ctx.institutionId, students, payload);
    await notify(db, req.ctx.institutionId, await parentsOf(db, students), payload);
    await audit(db, req.ctx, 'exam.published', 'exam', id);
  });
  res.json({ ok: true });
});

examsRouter.post('/:id/start', async (req, res) => {
  if (!req.ctx.roles.includes('student')) throw forbidden('students_only');
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    const sec = await studentSection(db, req.ctx.userId);
    if (sec?.section_id !== e.section_id) throw forbidden('not_in_section');
    if (e.status !== 'published') throw badRequest('exam_not_open');
    const now = new Date();
    if (now < new Date(e.starts_at)) throw badRequest('exam_not_started');
    if (now > new Date(e.ends_at)) throw badRequest('exam_ended');
    await db.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`${id}:${req.ctx.userId}`]);
    const open = (await db.query("SELECT * FROM exam_attempts WHERE exam_id = $1 AND student_user_id = $2 AND status = 'in_progress' AND deadline_at > now()", [id, req.ctx.userId])).rows[0];
    if (open) return open;
    const count = (await db.query('SELECT count(*)::int AS n FROM exam_attempts WHERE exam_id = $1 AND student_user_id = $2', [id, req.ctx.userId])).rows[0].n;
    if (count >= e.max_attempts) throw badRequest('no_attempts_left');
    const deadline = new Date(Math.min(now.getTime() + e.duration_minutes * 60_000, new Date(e.ends_at).getTime()));
    const a = (await db.query(
      'INSERT INTO exam_attempts (institution_id, exam_id, student_user_id, attempt_no, deadline_at) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [req.ctx.institutionId, id, req.ctx.userId, count + 1, deadline])).rows[0];
    await audit(db, req.ctx, 'exam.attempt_started', 'exam_attempt', a.id, { exam_id: id, attempt_no: count + 1 });
    return a;
  });
  res.status(201).json(out);
});

const answersSchema = z.object({ answers: z.record(z.union([z.number(), z.boolean(), z.string().max(20000), z.object({ file_id: uuid })])) });

async function loadOwnAttempt(db, ctx, aid) {
  const a = (await db.query('SELECT * FROM exam_attempts WHERE id = $1 FOR UPDATE', [aid])).rows[0];
  if (!a || a.student_user_id !== ctx.userId) throw notFound();
  return a;
}

examsRouter.put('/attempts/:aid/answers', async (req, res) => {
  const aid = parse(uuid, req.params.aid);
  const { answers } = parse(answersSchema, req.body);
  await req.tx(async (db) => {
    const a = await loadOwnAttempt(db, req.ctx, aid);
    if (a.status !== 'in_progress' || new Date(a.deadline_at) < new Date(Date.now() - 30_000)) throw badRequest('attempt_closed');
    await db.query('UPDATE exam_attempts SET answers = answers || $2 WHERE id = $1', [aid, answers]);
  });
  res.json({ ok: true, saved_at: new Date().toISOString() });
});

function autoGrade(questions, answers) {
  let auto = 0; let needsManual = false; const scores = {};
  for (const q of questions) {
    const given = answers[q.id];
    if (q.type === 'mcq' || q.type === 'true_false') {
      const pts = given !== undefined && JSON.stringify(given) === JSON.stringify(q.correct_answer) ? q.points : 0;
      scores[q.id] = pts; auto += pts;
    } else {
      needsManual = true;
    }
  }
  return { auto, needsManual, scores };
}

examsRouter.post('/attempts/:aid/submit', async (req, res) => {
  const aid = parse(uuid, req.params.aid);
  const body = req.body?.answers ? parse(answersSchema, req.body) : { answers: {} };
  const out = await req.tx(async (db) => {
    const a = await loadOwnAttempt(db, req.ctx, aid);
    if (a.status !== 'in_progress') throw badRequest('already_submitted');
    const lateBy = Date.now() - new Date(a.deadline_at).getTime();
    const answers = lateBy > 30_000 ? a.answers : { ...a.answers, ...body.answers }; // after the deadline only saved answers count
    const qs = (await db.query('SELECT * FROM exam_questions WHERE exam_id = $1', [a.exam_id])).rows;
    const g = autoGrade(qs, answers);
    const r = (await db.query(
      `UPDATE exam_attempts SET answers = $2, question_scores = $3, auto_score = $4::numeric,
              total_score = CASE WHEN $5::boolean THEN NULL ELSE $4::numeric END,
              status = CASE WHEN $5::boolean THEN 'submitted' ELSE 'graded' END, submitted_at = now() WHERE id = $1 RETURNING *`,
      [aid, answers, g.scores, g.auto, g.needsManual])).rows[0];
    const exam = (await db.query('SELECT teacher_user_id, title, results_visibility FROM exams WHERE id = $1', [a.exam_id])).rows[0];
    if (g.needsManual) await notify(db, req.ctx.institutionId, [exam.teacher_user_id], { type: 'exam_needs_grading', title: 'امتحان بانتظار التصحيح', body: `${req.ctx.name}: ${exam.title}`, data: { attempt_id: aid } });
    await audit(db, req.ctx, 'exam.attempt_submitted', 'exam_attempt', aid, { auto_score: g.auto });
    return exam.results_visibility === 'immediate' ? r : { id: r.id, status: r.status, submitted_at: r.submitted_at };
  });
  res.json(out);
});

examsRouter.get('/:id/attempts', requirePerm('exams.create', 'exams.view_all'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const rows = await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    if (!isStaffFor(req.ctx, e)) throw forbidden();
    return (await db.query(
      `SELECT a.*, u.full_name AS student_name FROM exam_attempts a JOIN users u ON u.id = a.student_user_id
        WHERE a.exam_id = $1 ORDER BY u.full_name, a.attempt_no`, [id])).rows;
  });
  res.json(rows);
});

examsRouter.get('/attempts/:aid', async (req, res) => {
  const aid = parse(uuid, req.params.aid);
  const out = await req.tx(async (db) => {
    const a = (await db.query('SELECT a.*, e.results_visibility, e.results_published_at, e.teacher_user_id, e.section_id FROM exam_attempts a JOIN exams e ON e.id = a.exam_id WHERE a.id = $1', [aid])).rows[0];
    if (!a) throw notFound();
    const staff = req.ctx.isAdmin || a.teacher_user_id === req.ctx.userId || req.ctx.perms.has('exams.view_all');
    if (!staff) {
      const own = a.student_user_id === req.ctx.userId;
      const parent = req.ctx.roles.includes('parent') && (await db.query('SELECT 1 FROM parent_student_relations WHERE parent_user_id = $1 AND student_user_id = $2 AND verified_at IS NOT NULL', [req.ctx.userId, a.student_user_id])).rows.length;
      if (!own && !parent) throw notFound();
      const resultsVisible = a.results_visibility === 'immediate' || a.results_published_at;
      if (!resultsVisible) { a.question_scores = {}; a.auto_score = null; a.manual_score = null; a.total_score = null; }
      if (!own) a.answers = {};
    }
    return a;
  });
  res.json(out);
});

examsRouter.post('/attempts/:aid/grade', requirePerm('grades.enter'), async (req, res) => {
  const aid = parse(uuid, req.params.aid);
  const { scores } = parse(z.object({ scores: z.record(z.number().nonnegative()) }), req.body);
  const out = await req.tx(async (db) => {
    const a = (await db.query('SELECT a.*, e.section_id, e.subject_id FROM exam_attempts a JOIN exams e ON e.id = a.exam_id WHERE a.id = $1 FOR UPDATE OF a', [aid])).rows[0];
    if (!a) throw notFound();
    await assertCanTeach(db, req.ctx, a.section_id, a.subject_id);
    if (a.status === 'in_progress') throw badRequest('attempt_not_submitted');
    const qs = (await db.query("SELECT id, points, type FROM exam_questions WHERE exam_id = $1", [a.exam_id])).rows;
    const merged = { ...a.question_scores };
    let manual = 0;
    for (const q of qs.filter((x) => x.type === 'text' || x.type === 'file')) {
      const s = scores[q.id];
      if (s === undefined) throw badRequest('missing_score', `Score required for question ${q.id}`);
      if (s > q.points) throw badRequest('score_above_points');
      merged[q.id] = s; manual += s;
    }
    const r = (await db.query(
      `UPDATE exam_attempts SET question_scores = $2, manual_score = $3, total_score = coalesce(auto_score,0) + $3, status = 'graded' WHERE id = $1 RETURNING *`,
      [aid, merged, manual])).rows[0];
    await audit(db, req.ctx, 'exam.attempt_graded', 'exam_attempt', aid, { manual_score: manual, total: r.total_score });
    return r;
  });
  res.json(out);
});

/** Publish results: best graded attempt per student becomes a grade, students and parents are notified. */
examsRouter.post('/:id/publish-results', requirePerm('exams.create'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    if (e.teacher_user_id !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    const pending = (await db.query("SELECT count(*)::int AS n FROM exam_attempts WHERE exam_id = $1 AND status = 'submitted'", [id])).rows[0].n;
    if (pending) throw badRequest('ungraded_attempts', `${pending} attempt(s) still need grading`);
    const best = (await db.query(
      `SELECT DISTINCT ON (student_user_id) student_user_id, total_score FROM exam_attempts
        WHERE exam_id = $1 AND status = 'graded' ORDER BY student_user_id, total_score DESC`, [id])).rows;
    for (const b of best) {
      await db.query(
        `INSERT INTO grades (institution_id, student_user_id, subject_id, section_id, source, source_id, title, score, max_score, entered_by)
         VALUES ($1,$2,$3,$4,'exam',$5,$6,$7,$8,$9)
         ON CONFLICT (student_user_id, source, source_id) WHERE source_id IS NOT NULL DO UPDATE SET score = EXCLUDED.score, updated_at = now()`,
        [req.ctx.institutionId, b.student_user_id, e.subject_id, e.section_id, id, e.title, b.total_score, e.total_points, req.ctx.userId]);
    }
    await db.query("UPDATE exams SET results_published_at = now(), status = 'closed' WHERE id = $1", [id]);
    const students = best.map((b) => b.student_user_id);
    const payload = { type: 'exam_results', title: 'نتيجة امتحان', body: e.title, data: { exam_id: id } };
    await notify(db, req.ctx.institutionId, students, payload);
    await notify(db, req.ctx.institutionId, await parentsOf(db, students), payload);
    await audit(db, req.ctx, 'exam.results_published', 'exam', id, { students: students.length });
    return { published: students.length };
  });
  res.json(out);
});

/** A student's own attempts for an exam (scores only once results are visible). */
examsRouter.get('/:id/my-attempts', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const rows = await req.tx(async (db) => {
    const e = await loadExam(db, req.ctx, id);
    const visible = e.results_visibility === 'immediate' || e.results_published_at;
    const list = (await db.query(
      'SELECT id, attempt_no, started_at, deadline_at, submitted_at, status, auto_score, manual_score, total_score FROM exam_attempts WHERE exam_id = $1 AND student_user_id = $2 ORDER BY attempt_no',
      [id, req.ctx.userId])).rows;
    return list.map((a) => (visible ? a : { ...a, auto_score: null, manual_score: null, total_score: null }));
  });
  res.json(rows);
});
