import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { system } from '../db.js';
import { audit } from '../lib/audit.js';
import { badRequest, forbidden, notFound } from '../lib/errors.js';
import { canViewStudent, teachesSection, visibleSectionIds } from '../lib/scope.js';
import { ALLOWED_MIME, putObject, readStream, signedUrl, verifySignature } from '../lib/storage.js';
import { parse, uuid } from '../lib/validate.js';

export const filesRouter = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxUploadBytes, files: 10 } });

// magic-byte sniffing so a renamed executable can't pass as a PDF/image
function sniff(buf, declared) {
  const hex = buf.subarray(0, 8).toString('hex');
  if (hex.startsWith('25504446')) return 'application/pdf';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (hex.startsWith('89504e47')) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(4, 12).toString().startsWith('ftyphei')) return 'image/heic';
  if (hex.startsWith('504b0304') && declared.includes('openxmlformats')) return declared; // docx/xlsx (zip)
  if (hex.startsWith('d0cf11e0') && declared === 'application/msword') return declared;
  if (declared === 'text/csv' && !buf.includes(0)) return declared;
  return null;
}

/** Upload one or more files (field "files"). ?sensitive=true marks medical/private documents. */
filesRouter.post('/', upload.array('files', 10), async (req, res) => {
  if (!req.files?.length) throw badRequest('no_files');
  const sensitive = req.query.sensitive === 'true';
  const out = await req.tx(async (db) => {
    const saved = [];
    for (const f of req.files) {
      const mime = sniff(f.buffer, f.mimetype);
      if (!mime || !ALLOWED_MIME.has(mime)) throw badRequest('file_type_not_allowed', `${f.originalname}: allowed types are images, PDF, Word, Excel`);
      const key = putObject(req.ctx.institutionId, f.buffer);
      const r = (await db.query(
        `INSERT INTO files (institution_id, uploaded_by, original_name, mime_type, size_bytes, storage_key, is_sensitive)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id, original_name, mime_type, size_bytes, is_sensitive, created_at`,
        [req.ctx.institutionId, req.ctx.userId, f.originalname.slice(0, 200), mime, f.size, key, sensitive],
      )).rows[0];
      saved.push(r);
    }
    return saved;
  });
  res.status(201).json(out);
});

/**
 * Decide whether the current user may read a file, based on what it is attached to.
 * Sensitive absence documents (medical reports) are visible only to: the uploader, the student,
 * the student's verified parents, admins, and teachers of that student's section.
 */
export async function canAccessFile(db, ctx, fileId) {
  const f = (await db.query('SELECT * FROM files WHERE id = $1', [fileId])).rows[0];
  if (!f) return null;
  if (f.uploaded_by === ctx.userId || ctx.isAdmin) return f;

  const absence = (await db.query(
    'SELECT r.student_user_id, r.section_id FROM absence_attachments a JOIN absence_requests r ON r.id = a.absence_request_id WHERE a.file_id = $1', [fileId])).rows[0];
  if (absence) {
    if (ctx.userId === absence.student_user_id) return f;
    if (ctx.roles.includes('parent') && (await canViewStudent(db, ctx, absence.student_user_id))) return f;
    if (absence.section_id && (await teachesSection(db, ctx.userId, absence.section_id))) return f;
    return false; // supervisors/staff/other teachers: no access to medical documents
  }

  const sub = (await db.query(
    `SELECT s.student_user_id, a.section_id, a.subject_id FROM submission_attachments sa
       JOIN assignment_submissions s ON s.id = sa.submission_id JOIN assignments a ON a.id = s.assignment_id WHERE sa.file_id = $1`, [fileId])).rows[0];
  if (sub) {
    if (await canViewStudent(db, ctx, sub.student_user_id)) return f;
    return false;
  }

  const sections = await visibleSectionIds(db, ctx);
  const asg = (await db.query('SELECT a.section_id FROM assignment_attachments aa JOIN assignments a ON a.id = aa.assignment_id WHERE aa.file_id = $1', [fileId])).rows[0];
  if (asg) return !sections || sections.includes(asg.section_id) ? f : false;

  const exam = (await db.query('SELECT e.section_id FROM exam_questions q JOIN exams e ON e.id = q.exam_id WHERE q.image_file_id = $1 LIMIT 1', [fileId])).rows[0];
  if (exam) return !sections || sections.includes(exam.section_id) ? f : false;

  const ann = (await db.query('SELECT n.scope, n.section_id FROM announcement_attachments aa JOIN announcements n ON n.id = aa.announcement_id WHERE aa.file_id = $1', [fileId])).rows[0];
  if (ann) return ann.scope !== 'section' || !sections || sections.includes(ann.section_id) ? f : false;

  const msg = (await db.query('SELECT 1 FROM messages WHERE file_id = $1 AND (sender_user_id = $2 OR recipient_user_id = $2)', [fileId, ctx.userId])).rows[0];
  if (msg) return f;

  const cert = (await db.query('SELECT student_user_id FROM certificates WHERE file_id = $1', [fileId])).rows[0];
  if (cert && (await canViewStudent(db, ctx, cert.student_user_id))) return f;

  const logo = (await db.query('SELECT 1 FROM institutions WHERE logo_file_id = $1', [fileId])).rows[0];
  if (logo) return f;

  // e-book of the institution library: readable by every member of the institution (RLS scopes the lookup)
  const book = (await db.query('SELECT 1 FROM library_books WHERE digital_file_id = $1 AND is_active', [fileId])).rows[0];
  if (book) return f;
  return false;
}

/** Issue a temporary (5 min) signed download link after checking access. */
filesRouter.get('/:id/link', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const f = await canAccessFile(db, req.ctx, id);
    if (f === null) throw notFound();
    if (!f) throw forbidden('file_access_denied');
    if (f.is_sensitive) await audit(db, req.ctx, 'file.sensitive_accessed', 'file', id, { name: f.original_name });
    return { ...signedUrl(id), name: f.original_name, mime_type: f.mime_type };
  });
  res.json(out);
});

// public route (mounted before auth): the signature is the authorization
export const fileDownloadRouter = Router();
fileDownloadRouter.get('/download/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  if (!verifySignature(id, req.query.exp, req.query.sig)) throw forbidden('invalid_or_expired_link');
  const f = await system(async (db) => (await db.query('SELECT * FROM files WHERE id = $1', [id])).rows[0]);
  if (!f) throw notFound();
  res.setHeader('content-type', f.mime_type);
  const inline = req.query.inline === '1' && (f.mime_type.startsWith('image/') || f.mime_type === 'application/pdf');
  res.setHeader('content-disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
  if (inline) res.setHeader('content-security-policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader('cache-control', 'private, no-store');
  res.setHeader('x-content-type-options', 'nosniff');
  readStream(f.storage_key).on('error', () => res.status(404).end()).pipe(res);
});
