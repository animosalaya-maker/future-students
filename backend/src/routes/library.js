import { Router } from 'express';
import { audit } from '../lib/audit.js';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors.js';
import { notify } from '../lib/notify.js';
import { isVerifiedParentOf } from '../lib/scope.js';
import { signedUrl } from '../lib/storage.js';
import { dateStr, parse, uuid, z } from '../lib/validate.js';
import { requirePerm } from '../middleware/auth.js';
import { instSettings, todayOf } from './fees.js';

export const libraryRouter = Router();

const canManage = (ctx) => ctx.perms.has('library.manage');
const MAX_RENEWALS = 2;
const addDays = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

// ------------------------------------------------------------ settings
libraryRouter.get('/settings', async (req, res) => {
  res.json(await req.tx(async (db) => {
    const s = await instSettings(db);
    return { library_max_loans: s.library_max_loans, library_loan_days: s.library_loan_days, max_renewals: MAX_RENEWALS };
  }));
});
libraryRouter.patch('/settings', requirePerm('institution.settings'), async (req, res) => {
  const b = parse(z.object({ library_max_loans: z.number().int().min(0).max(100).optional(), library_loan_days: z.number().int().min(1).max(365).optional() }), req.body);
  res.json(await req.tx(async (db) => {
    const s = (await db.query(
      `UPDATE institution_settings SET library_max_loans = coalesce($1, library_max_loans), library_loan_days = coalesce($2, library_loan_days), updated_at = now()
       RETURNING library_max_loans, library_loan_days`, [b.library_max_loans ?? null, b.library_loan_days ?? null])).rows[0];
    await audit(db, req.ctx, 'library.settings_updated', 'institution', req.ctx.institutionId, b);
    return s;
  }));
});

// ------------------------------------------------------------ catalog
const BOOK_SQL = `
  SELECT b.id, b.title, b.author, b.isbn, b.category, b.publisher, b.published_year, b.description, b.copies_total,
         b.digital_file_id IS NOT NULL AS has_digital, b.digital_file_id, b.is_active, b.created_at,
         (SELECT count(*)::int FROM library_loans l WHERE l.book_id = b.id AND l.returned_at IS NULL) AS on_loan,
         (SELECT count(*)::int FROM library_reservations r WHERE r.book_id = b.id AND r.status = 'ready') AS held,
         (SELECT count(*)::int FROM library_reservations r WHERE r.book_id = b.id AND r.status = 'waiting') AS waiting,
         (SELECT l.id FROM library_loans l WHERE l.book_id = b.id AND l.user_id = $1 AND l.returned_at IS NULL LIMIT 1) AS my_loan_id,
         (SELECT r.status FROM library_reservations r WHERE r.book_id = b.id AND r.user_id = $1 AND r.status IN ('waiting','ready') LIMIT 1) AS my_reservation_status
    FROM library_books b`;
const withAvailability = (b) => ({ ...b, available_copies: Math.max(0, b.copies_total - b.on_loan - b.held) });

libraryRouter.get('/books', async (req, res) => {
  const f = parse(z.object({ q: z.string().max(100).optional(), category: z.string().max(100).optional(), digital: z.enum(['true', 'false']).optional(),
    include_inactive: z.enum(['true', 'false']).optional(), limit: z.coerce.number().int().min(1).max(500).default(100), offset: z.coerce.number().int().min(0).default(0) }), req.query);
  const rows = await req.tx(async (db) => (await db.query(
    `${BOOK_SQL}
      WHERE (b.is_active OR ($2 AND $3))
        AND ($4::text IS NULL OR b.title ILIKE $4 OR b.author ILIKE $4 OR b.isbn ILIKE $4)
        AND ($5::text IS NULL OR b.category = $5) AND ($6::boolean IS NULL OR (b.digital_file_id IS NOT NULL) = $6)
      ORDER BY b.title LIMIT $7 OFFSET $8`,
    [req.ctx.userId, canManage(req.ctx), f.include_inactive === 'true', f.q ? `%${f.q}%` : null, f.category || null,
      f.digital ? f.digital === 'true' : null, f.limit, f.offset])).rows);
  res.json(rows.map(withAvailability));
});

libraryRouter.get('/categories', async (req, res) => {
  res.json(await req.tx(async (db) => (await db.query(
    'SELECT category, count(*)::int AS books FROM library_books WHERE is_active AND category IS NOT NULL GROUP BY category ORDER BY category')).rows));
});

async function bookOr404(db, ctx, id) {
  const b = (await db.query(`${BOOK_SQL} WHERE b.id = $2`, [ctx.userId, id])).rows[0];
  if (!b || (!b.is_active && !canManage(ctx))) throw notFound();
  return withAvailability(b);
}

libraryRouter.get('/books/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  res.json(await req.tx((db) => bookOr404(db, req.ctx, id)));
});

const bookSchema = z.object({
  title: z.string().min(1).max(300),
  author: z.string().max(200).nullable().optional(),
  isbn: z.string().regex(/^[0-9Xx-]{10,17}$/, 'ISBN-10 or ISBN-13').nullable().optional(),
  category: z.string().max(100).nullable().optional(),
  publisher: z.string().max(200).nullable().optional(),
  published_year: z.number().int().min(1000).max(2100).nullable().optional(),
  description: z.string().max(3000).nullable().optional(),
  copies_total: z.number().int().min(0).max(10000).optional(),
  digital_file_id: uuid.nullable().optional(),
  is_active: z.boolean().optional(),
});

/**
 * A digital copy becomes readable by every member of the institution, so only a file the librarian uploaded
 * themselves (and not a private/sensitive document) can be published as an e-book.
 */
async function assertDigitalFile(db, ctx, fileId) {
  if (!fileId) return;
  const f = (await db.query('SELECT uploaded_by, is_sensitive FROM files WHERE id = $1', [fileId])).rows[0];
  if (!f || f.uploaded_by !== ctx.userId || f.is_sensitive) throw badRequest('invalid_file', 'Upload the e-book file yourself first (non-sensitive)');
}

libraryRouter.post('/books', requirePerm('library.manage'), async (req, res) => {
  const b = parse(bookSchema, req.body);
  const out = await req.tx(async (db) => {
    await assertDigitalFile(db, req.ctx, b.digital_file_id);
    const copies = b.copies_total ?? (b.digital_file_id ? 0 : 1);
    if (copies === 0 && !b.digital_file_id) throw badRequest('no_copies', 'A book needs paper copies or a digital file');
    const r = (await db.query(
      `INSERT INTO library_books (institution_id, title, author, isbn, category, publisher, published_year, description, copies_total, digital_file_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [req.ctx.institutionId, b.title.trim(), b.author || null, b.isbn || null, b.category || null, b.publisher || null, b.published_year || null,
        b.description || null, copies, b.digital_file_id || null, req.ctx.userId])).rows[0];
    await audit(db, req.ctx, 'library.book_created', 'library_book', r.id, { title: b.title, copies, digital: Boolean(b.digital_file_id) });
    return bookOr404(db, req.ctx, r.id);
  });
  res.status(201).json(out);
});

libraryRouter.patch('/books/:id', requirePerm('library.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const b = parse(bookSchema.partial(), req.body);
  const out = await req.tx(async (db) => {
    const cur = (await db.query('SELECT * FROM library_books WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!cur) throw notFound();
    if (b.digital_file_id && b.digital_file_id !== cur.digital_file_id) await assertDigitalFile(db, req.ctx, b.digital_file_id);
    if (b.copies_total !== undefined) {
      const onLoan = (await db.query('SELECT count(*)::int AS n FROM library_loans WHERE book_id = $1 AND returned_at IS NULL', [id])).rows[0].n;
      if (b.copies_total < onLoan) throw conflict('copies_below_loans', `${onLoan} copies are on loan`, { on_loan: onLoan });
    }
    const n = { ...cur, ...b };
    await db.query(
      `UPDATE library_books SET title = $2, author = $3, isbn = $4, category = $5, publisher = $6, published_year = $7, description = $8,
              copies_total = $9, digital_file_id = $10, is_active = $11 WHERE id = $1`,
      [id, n.title, n.author, n.isbn, n.category, n.publisher, n.published_year, n.description, n.copies_total, n.digital_file_id, n.is_active]);
    if (b.copies_total !== undefined && b.copies_total > cur.copies_total) await promoteQueue(db, req.ctx, id);
    await audit(db, req.ctx, 'library.book_updated', 'library_book', id, b);
    return bookOr404(db, req.ctx, id);
  });
  res.json(out);
});

libraryRouter.delete('/books/:id', requirePerm('library.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const onLoan = (await db.query('SELECT count(*)::int AS n FROM library_loans WHERE book_id = $1 AND returned_at IS NULL', [id])).rows[0].n;
    if (onLoan) throw conflict('book_on_loan', `${onLoan} copies are on loan`);
    const r = await db.query('UPDATE library_books SET is_active = false WHERE id = $1 RETURNING title', [id]);
    if (!r.rows.length) throw notFound();
    await db.query("UPDATE library_reservations SET status = 'cancelled', closed_at = now() WHERE book_id = $1 AND status IN ('waiting','ready')", [id]);
    await audit(db, req.ctx, 'library.book_removed', 'library_book', id, { title: r.rows[0].title });
  });
  res.json({ ok: true });
});

/** Signed link to the e-book (every member of the institution may read digital books). */
libraryRouter.get('/books/:id/read', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const b = (await db.query(
      'SELECT b.title, f.id AS file_id, f.original_name, f.mime_type FROM library_books b JOIN files f ON f.id = b.digital_file_id WHERE b.id = $1 AND b.is_active', [id])).rows[0];
    if (!b) throw notFound('no_digital_copy');
    return { ...signedUrl(b.file_id), file_id: b.file_id, name: b.original_name, mime_type: b.mime_type };
  });
  res.json(out);
});

// ------------------------------------------------------------ reservations queue
/** Give freed copies to the people waiting in line (oldest first) and tell them. */
async function promoteQueue(db, ctx, bookId) {
  const b = (await db.query(
    `SELECT b.title, b.copies_total, b.is_active,
            (SELECT count(*)::int FROM library_loans l WHERE l.book_id = b.id AND l.returned_at IS NULL) AS on_loan,
            (SELECT count(*)::int FROM library_reservations r WHERE r.book_id = b.id AND r.status = 'ready') AS held
       FROM library_books b WHERE b.id = $1`, [bookId])).rows[0];
  if (!b?.is_active) return;
  let free = b.copies_total - b.on_loan - b.held;
  while (free > 0) {
    const next = (await db.query(
      "SELECT id, user_id FROM library_reservations WHERE book_id = $1 AND status = 'waiting' ORDER BY created_at, id LIMIT 1 FOR UPDATE", [bookId])).rows[0];
    if (!next) break;
    await db.query("UPDATE library_reservations SET status = 'ready', ready_at = now() WHERE id = $1", [next.id]);
    await notify(db, ctx.institutionId, [next.user_id], {
      type: 'library_reservation_ready', title: 'الكتاب المحجوز متاح الآن', body: b.title, data: { book_id: bookId, reservation_id: next.id },
    });
    free--;
  }
}

libraryRouter.post('/books/:id/reserve', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const b = (await db.query('SELECT * FROM library_books WHERE id = $1 AND is_active FOR UPDATE', [id])).rows[0];
    if (!b) throw notFound();
    if (b.copies_total === 0) throw badRequest('digital_only', 'This book is available online only');
    if ((await db.query('SELECT 1 FROM library_loans WHERE book_id = $1 AND user_id = $2 AND returned_at IS NULL', [id, req.ctx.userId])).rows.length) {
      throw conflict('already_borrowed');
    }
    const r = (await db.query(
      `INSERT INTO library_reservations (institution_id, book_id, user_id) VALUES ($1,$2,$3)
       ON CONFLICT (book_id, user_id) WHERE status IN ('waiting','ready') DO NOTHING RETURNING *`, [req.ctx.institutionId, id, req.ctx.userId])).rows[0];
    if (!r) throw conflict('already_reserved');
    await promoteQueue(db, req.ctx, id); // a free copy is held for the reader right away
    const cur = (await db.query(
      `SELECT r.*, (SELECT count(*)::int FROM library_reservations x WHERE x.book_id = r.book_id AND x.status = 'waiting'
                      AND (x.created_at, x.id) <= (r.created_at, r.id)) AS position
         FROM library_reservations r WHERE r.id = $1`, [r.id])).rows[0];
    await audit(db, req.ctx, 'library.reserved', 'library_reservation', r.id, { book_id: id });
    return { ...cur, position: cur.status === 'waiting' ? cur.position : 0 };
  });
  res.status(201).json(out);
});

libraryRouter.get('/reservations', async (req, res) => {
  const f = parse(z.object({ book_id: uuid.optional(), status: z.string().max(60).optional() }), req.query);
  res.json(await req.tx(async (db) => (await db.query(
    `SELECT r.*, b.title, u.full_name AS user_name FROM library_reservations r JOIN library_books b ON b.id = r.book_id JOIN users u ON u.id = r.user_id
      WHERE ($1 OR r.user_id = $2) AND ($3::uuid IS NULL OR r.book_id = $3) AND r.status = ANY($4)
      ORDER BY r.book_id, r.created_at`,
    [canManage(req.ctx), req.ctx.userId, f.book_id || null, f.status ? f.status.split(',') : ['waiting', 'ready']])).rows));
});

libraryRouter.delete('/reservations/:id', async (req, res) => {
  const id = parse(uuid, req.params.id);
  await req.tx(async (db) => {
    const r = (await db.query('SELECT * FROM library_reservations WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!r || (r.user_id !== req.ctx.userId && !canManage(req.ctx))) throw notFound();
    if (!['waiting', 'ready'].includes(r.status)) throw conflict('reservation_closed');
    await db.query("UPDATE library_reservations SET status = 'cancelled', closed_at = now() WHERE id = $1", [id]);
    if (r.status === 'ready') await promoteQueue(db, req.ctx, r.book_id);
    await audit(db, req.ctx, 'library.reservation_cancelled', 'library_reservation', id, { book_id: r.book_id });
  });
  res.json({ ok: true });
});

// ------------------------------------------------------------ loans
const LOAN_SQL = `
  SELECT l.*, b.title, b.author, u.full_name AS user_name, ($1::date - l.due_on) AS days_overdue,
         (l.returned_at IS NULL AND l.due_on < $1::date) AS is_overdue
    FROM library_loans l JOIN library_books b ON b.id = l.book_id JOIN users u ON u.id = l.user_id`;

libraryRouter.post('/loans', requirePerm('library.manage'), async (req, res) => {
  const b = parse(z.object({ book_id: uuid, user_id: uuid, due_on: dateStr.optional() }), req.body);
  const out = await req.tx(async (db) => {
    const book = (await db.query('SELECT * FROM library_books WHERE id = $1 AND is_active FOR UPDATE', [b.book_id])).rows[0];
    if (!book) throw badRequest('invalid_book');
    const user = (await db.query("SELECT id, full_name FROM users WHERE id = $1 AND status = 'active'", [b.user_id])).rows[0];
    if (!user) throw badRequest('invalid_user');
    const s = await instSettings(db);
    const today = await todayOf(db);
    const mine = (await db.query(
      'SELECT count(*)::int AS n, count(*) FILTER (WHERE due_on < $2)::int AS overdue, count(*) FILTER (WHERE book_id = $3)::int AS same FROM library_loans WHERE user_id = $1 AND returned_at IS NULL',
      [b.user_id, today, b.book_id])).rows[0];
    if (mine.same) throw conflict('already_borrowed');
    if (mine.overdue) throw conflict('has_overdue_loans', 'Return the overdue books first', { overdue: mine.overdue });
    if (mine.n >= s.library_max_loans) throw conflict('max_loans_reached', `At most ${s.library_max_loans} books at a time`, { max: s.library_max_loans });
    const counts = (await db.query(
      `SELECT (SELECT count(*)::int FROM library_loans WHERE book_id = $1 AND returned_at IS NULL) AS on_loan,
              (SELECT count(*)::int FROM library_reservations WHERE book_id = $1 AND status = 'ready' AND user_id <> $2) AS held_for_others,
              (SELECT id FROM library_reservations WHERE book_id = $1 AND user_id = $2 AND status IN ('waiting','ready') LIMIT 1) AS own_reservation,
              (SELECT status FROM library_reservations WHERE book_id = $1 AND user_id = $2 AND status IN ('waiting','ready') LIMIT 1) AS own_status`,
      [b.book_id, b.user_id])).rows[0];
    // copies held for other readers in the queue are not lendable (a copy held for this reader is)
    if (book.copies_total - counts.on_loan - counts.held_for_others <= 0) {
      throw conflict('no_copies_available', 'All copies are on loan or held for readers in the queue', { reserved: counts.held_for_others });
    }
    const due = b.due_on || addDays(today, s.library_loan_days);
    if (due < today) throw badRequest('due_in_past');
    const loan = (await db.query(
      'INSERT INTO library_loans (institution_id, book_id, user_id, due_on, loaned_by) VALUES ($1,$2,$3,$4,$5) RETURNING *',
      [req.ctx.institutionId, b.book_id, b.user_id, due, req.ctx.userId])).rows[0];
    if (counts.own_reservation) await db.query("UPDATE library_reservations SET status = 'fulfilled', closed_at = now() WHERE id = $1", [counts.own_reservation]);
    await audit(db, req.ctx, 'library.loan_created', 'library_loan', loan.id, { book_id: b.book_id, title: book.title, user_id: b.user_id, due_on: due });
    return { ...loan, title: book.title, user_name: user.full_name };
  });
  res.status(201).json(out);
});

libraryRouter.post('/loans/:id/return', requirePerm('library.manage'), async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const l = (await db.query('SELECT * FROM library_loans WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!l) throw notFound();
    if (l.returned_at) throw conflict('already_returned');
    await db.query('SELECT 1 FROM library_books WHERE id = $1 FOR UPDATE', [l.book_id]);
    const u = (await db.query('UPDATE library_loans SET returned_at = now(), returned_to = $2 WHERE id = $1 RETURNING *', [id, req.ctx.userId])).rows[0];
    await promoteQueue(db, req.ctx, l.book_id);
    const today = await todayOf(db);
    await audit(db, req.ctx, 'library.loan_returned', 'library_loan', id, { book_id: l.book_id, user_id: l.user_id, late_days: Math.max(0, (Date.parse(today) - Date.parse(l.due_on)) / 86400000) });
    return u;
  });
  res.json(out);
});

libraryRouter.post('/loans/:id/renew', async (req, res) => {
  const id = parse(uuid, req.params.id);
  const out = await req.tx(async (db) => {
    const l = (await db.query('SELECT * FROM library_loans WHERE id = $1 FOR UPDATE', [id])).rows[0];
    if (!l || (l.user_id !== req.ctx.userId && !canManage(req.ctx))) throw notFound();
    if (l.returned_at) throw conflict('already_returned');
    const today = await todayOf(db);
    if (l.due_on < today && !canManage(req.ctx)) throw conflict('loan_overdue', 'Overdue books can only be renewed at the library');
    if (l.renew_count >= MAX_RENEWALS) throw conflict('max_renewals', `A loan can be renewed ${MAX_RENEWALS} times`);
    const waiting = (await db.query("SELECT count(*)::int AS n FROM library_reservations WHERE book_id = $1 AND status = 'waiting'", [l.book_id])).rows[0].n;
    if (waiting) throw conflict('book_reserved', 'Other readers are waiting for this book');
    const s = await instSettings(db);
    const due = addDays(l.due_on > today ? l.due_on : today, s.library_loan_days);
    const u = (await db.query('UPDATE library_loans SET due_on = $2, renew_count = renew_count + 1 WHERE id = $1 RETURNING *', [id, due])).rows[0];
    await audit(db, req.ctx, 'library.loan_renewed', 'library_loan', id, { from: l.due_on, to: due });
    return u;
  });
  res.json(out);
});

/** Loans. Librarians: everyone's. Others: their own (parents may pass ?user_id= of a verified child). */
libraryRouter.get('/loans', async (req, res) => {
  const f = parse(z.object({ status: z.enum(['active', 'overdue', 'returned', 'all']).default('active'), user_id: uuid.optional(), book_id: uuid.optional(),
    limit: z.coerce.number().int().min(1).max(1000).default(200), offset: z.coerce.number().int().min(0).default(0) }), req.query);
  const out = await req.tx(async (db) => {
    let userId = f.user_id || null;
    if (!canManage(req.ctx)) {
      if (userId && userId !== req.ctx.userId) {
        if (!(req.ctx.roles.includes('parent') && (await isVerifiedParentOf(db, req.ctx.userId, userId)))) throw forbidden('not_your_child');
      } else userId = req.ctx.userId;
    }
    const today = await todayOf(db);
    const st = { active: 'l.returned_at IS NULL', overdue: 'l.returned_at IS NULL AND l.due_on < $1::date', returned: 'l.returned_at IS NOT NULL', all: 'true' }[f.status];
    return (await db.query(
      `${LOAN_SQL} WHERE ${st} AND ($2::uuid IS NULL OR l.user_id = $2) AND ($3::uuid IS NULL OR l.book_id = $3)
        ORDER BY l.returned_at IS NULL DESC, l.due_on, l.loaned_at DESC LIMIT $4 OFFSET $5`,
      [today, userId, f.book_id || null, f.limit, f.offset])).rows;
  });
  res.json(out);
});

libraryRouter.get('/loans/overdue', requirePerm('library.manage'), async (req, res) => {
  res.json(await req.tx(async (db) => {
    const today = await todayOf(db);
    return (await db.query(
      `${LOAN_SQL.replace('u.full_name AS user_name', 'u.full_name AS user_name, u.email, u.phone, array(SELECT role FROM user_roles WHERE user_id = u.id) AS roles')}
        WHERE l.returned_at IS NULL AND l.due_on < $1::date ORDER BY l.due_on, u.full_name`, [today])).rows;
  }));
});

/** My library: active loans, recent history, reservations, limits. */
libraryRouter.get('/my', async (req, res) => {
  res.json(await req.tx(async (db) => {
    const today = await todayOf(db);
    const s = await instSettings(db);
    const loans = (await db.query(`${LOAN_SQL} WHERE l.user_id = $2 AND (l.returned_at IS NULL OR l.returned_at > now() - interval '180 days') ORDER BY l.returned_at IS NULL DESC, l.due_on`, [today, req.ctx.userId])).rows;
    const reservations = (await db.query(
      `SELECT r.*, b.title,
              (SELECT count(*)::int FROM library_reservations x WHERE x.book_id = r.book_id AND x.status = 'waiting' AND (x.created_at, x.id) <= (r.created_at, r.id)) AS position
         FROM library_reservations r JOIN library_books b ON b.id = r.book_id WHERE r.user_id = $1 AND r.status IN ('waiting','ready') ORDER BY r.created_at`, [req.ctx.userId])).rows;
    const active = loans.filter((l) => !l.returned_at).length;
    return { max_loans: s.library_max_loans, loan_days: s.library_loan_days, active_loans: active, can_borrow: Math.max(0, s.library_max_loans - active), loans, reservations };
  }));
});
