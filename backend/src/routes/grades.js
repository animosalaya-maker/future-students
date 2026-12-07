import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { notify, parentsOf } from '../lib/notify.js';
import { assertCanTeach, assertCanViewStudent, isVerifiedParentOf } from '../lib/scope.js';
import { parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';

export const gradesRouter = Router();

/** A student's academic file: grades by subject, averages, certificates. */
gradesRouter.get('/student/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    await assertCanViewStudent(db, req.ctx, id);
    const parentOnly = req.ctx.roles.includes('parent') && (await isVerifiedParentOf(db, req.ctx.userId, id)) && !req.ctx.perms.has('grades.view_all');
    const grades = (await db.query(
      `SELECT g.*, sb.name AS subject_name, u.full_name AS entered_by_name FROM grades g
         JOIN subjects sb ON sb.id = g.subject_id JOIN users u ON u.id = g.entered_by
        WHERE g.student_user_id = $1 AND (NOT $2 OR g.visible_to_parent)
          AND ($3::uuid IS NULL OR g.semester_id = $3)
        ORDER BY sb.name, g.created_at`, [id, parentOnly, req.query.semester_id || null])).rows;
    const bySubject = {};
    for (const g of grades) {
      const s = (bySubject[g.subject_id] ||= { subject_id: g.subject_id, subject_name: g.subject_name, items: [], score: 0, max: 0 });
      s.items.push(g); s.score += g.score; s.max += g.max_score;
    }
    const subjects = Object.values(bySubject).map((s) => ({ ...s, percent: s.max ? Math.round((s.score / s.max) * 1000) / 10 : null }));
    const overall = subjects.length ? Math.round((subjects.reduce((a, s) => a + (s.percent || 0), 0) / subjects.length) * 10) / 10 : null;
    const certificates = (await db.query('SELECT id, title, file_id, issued_at FROM certificates WHERE student_user_id = $1 ORDER BY issued_at DESC', [id])).rows;
    // universities: GPA on a 4.0 scale, weighted by course credits
    let gpa = null;
    if (req.ctx.institutionType === 'university') {
      const credits = Object.fromEntries((await db.query('SELECT id, coalesce(credits, 1)::float AS c FROM subjects WHERE id = ANY($1)', [subjects.map((x) => x.subject_id)])).rows.map((r) => [r.id, r.c]));
      let pts = 0; let total = 0;
      for (const x of subjects) {
        if (x.percent == null) continue;
        const c = credits[x.subject_id] || 1;
        x.credits = c; x.grade_points = gradePoints(x.percent); x.letter = letter(x.percent);
        pts += x.grade_points * c; total += c;
      }
      gpa = total ? Math.round((pts / total) * 100) / 100 : null;
    }
    return { student_id: id, subjects, overall_percent: overall, gpa, certificates };
  });
  res.json(out);
});

/** Grade sheet of a section for one subject. */
gradesRouter.get('/section/:sectionId', requirePerm('grades.enter', 'grades.view_all'), async (req, res) => {
  const sectionId = parse(uuid, req.params.sectionId);
  const subjectId = parse(uuid, req.query.subject_id);
  const rows = await req.tx(async (db) => {
    if (!req.ctx.perms.has('grades.view_all')) await assertCanTeach(db, req.ctx, sectionId, subjectId);
    return (await db.query(
      `SELECT g.*, u.full_name AS student_name FROM grades g JOIN users u ON u.id = g.student_user_id
        WHERE g.section_id = $1 AND g.subject_id = $2 ORDER BY u.full_name, g.created_at`, [sectionId, subjectId])).rows;
  });
  res.json(rows);
});

/** Enter manual grades / evaluations / term results for several students at once. */
gradesRouter.post('/', requirePerm('grades.enter'), async (req, res) => {
  const b = parse(z.object({
    section_id: uuid,
    subject_id: uuid,
    semester_id: uuid.optional(),
    source: z.enum(['manual', 'evaluation', 'term_report']).default('manual'),
    title: z.string().min(1).max(200),
    max_score: z.number().positive().max(1000),
    visible_to_parent: z.boolean().default(true),
    entries: z.array(z.object({ student_user_id: uuid, score: z.number().nonnegative(), comment: z.string().max(1000).optional() })).min(1).max(500),
  }), req.body);
  const out = await req.tx(async (db) => {
    await assertCanTeach(db, req.ctx, b.section_id, b.subject_id);
    const enrolled = new Set((await db.query("SELECT student_user_id FROM enrollments WHERE section_id = $1 AND status = 'active'", [b.section_id])).rows.map((r) => r.student_user_id));
    const created = [];
    for (const e of b.entries) {
      if (!enrolled.has(e.student_user_id)) throw badRequest('student_not_in_section', e.student_user_id);
      if (e.score > b.max_score) throw badRequest('score_above_max');
      created.push((await db.query(
        `INSERT INTO grades (institution_id, student_user_id, subject_id, section_id, semester_id, source, title, score, max_score, comment, visible_to_parent, entered_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [req.ctx.institutionId, e.student_user_id, b.subject_id, b.section_id, b.semester_id || null, b.source, b.title, e.score, b.max_score, e.comment || null, b.visible_to_parent, req.ctx.userId])).rows[0]);
    }
    const students = b.entries.map((e) => e.student_user_id);
    const payload = { type: 'grade_published', title: 'علامة جديدة', body: b.title, data: { subject_id: b.subject_id } };
    await notify(db, req.ctx.institutionId, students, payload);
    if (b.visible_to_parent) await notify(db, req.ctx.institutionId, await parentsOf(db, students), payload);
    await audit(db, req.ctx, 'grades.entered', 'grade', null, { section_id: b.section_id, subject_id: b.subject_id, title: b.title, count: created.length });
    return created;
  });
  res.status(201).json(out);
});

gradesRouter.patch('/:id', requirePerm('grades.enter'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(z.object({ score: z.number().nonnegative(), comment: z.string().max(1000).nullable().optional() }), req.body);
  const out = await req.tx(async (db) => {
    const g = (await db.query('SELECT * FROM grades WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!g) throw notFound();
    if (g.entered_by !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    if (b.score > g.max_score) throw badRequest('score_above_max');
    const r = (await db.query('UPDATE grades SET score = $2, comment = coalesce($3, comment), updated_at = now() WHERE id = $1 RETURNING *', [id, b.score, b.comment ?? null])).rows[0];
    await audit(db, req.ctx, 'grade.updated', 'grade', id, { before: g.score, after: b.score, student_user_id: g.student_user_id });
    return r;
  });
  res.json(out);
});

gradesRouter.delete('/:id', requirePerm('grades.enter'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const g = (await db.query('SELECT * FROM grades WHERE id = $1', [id])).rows[0];
    if (!g) throw notFound();
    if (g.entered_by !== req.ctx.userId && !req.ctx.isAdmin) throw forbidden('not_owner');
    await db.query('DELETE FROM grades WHERE id = $1', [id]);
    await audit(db, req.ctx, 'grade.deleted', 'grade', id, g);
  });
  res.json({ ok: true });
});

gradesRouter.post('/certificates', requirePerm('certificates.issue'), async (req, res) => {
  const b = parse(z.object({ student_user_id: uuid, title: z.string().min(2), file_id: uuid.optional() }), req.body);
  const out = await req.tx(async (db) => {
    const c = (await db.query('INSERT INTO certificates (institution_id, student_user_id, title, file_id, issued_by) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [req.ctx.institutionId, b.student_user_id, b.title, b.file_id || null, req.ctx.userId])).rows[0];
    await notify(db, req.ctx.institutionId, [b.student_user_id, ...(await parentsOf(db, [b.student_user_id]))], { type: 'certificate_issued', title: 'شهادة جديدة', body: b.title, data: { certificate_id: c.id } });
    await audit(db, req.ctx, 'certificate.issued', 'certificate', c.id, b);
    return c;
  });
  res.status(201).json(out);
});

const SCALE = [[90, 4.0, 'A'], [85, 3.5, 'B+'], [80, 3.0, 'B'], [75, 2.5, 'C+'], [70, 2.0, 'C'], [65, 1.5, 'D+'], [60, 1.0, 'D'], [0, 0, 'F']];
export const gradePoints = (percent) => SCALE.find(([min]) => percent >= min)[1];
export const letter = (percent) => SCALE.find(([min]) => percent >= min)[2];
