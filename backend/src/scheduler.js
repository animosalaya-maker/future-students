import { system, withTx } from './db.js';
import { notify, parentsOf } from './lib/notify.js';
import { runFeeReminders } from './routes/fees.js';

/**
 * Background jobs. Safe with several API instances: each run takes a Postgres advisory lock.
 * - due-soon reminders for homework (24h before due date, to students who haven't submitted)
 * - cleanup of expired sessions / OTP codes / old login attempts
 */
export async function runDueReminders() {
  const insts = await system(async (db) => (await db.query(
    `SELECT DISTINCT institution_id FROM assignments
      WHERE NOT is_deleted AND reminder_sent_at IS NULL AND due_at BETWEEN now() AND now() + interval '24 hours'`)).rows);
  let sent = 0;
  for (const { institution_id } of insts) {
    await withTx({ institutionId: institution_id }, async (db) => {
      const due = (await db.query(
        `SELECT a.id, a.title, a.section_id, a.due_at FROM assignments a
          WHERE NOT a.is_deleted AND a.reminder_sent_at IS NULL AND a.due_at BETWEEN now() AND now() + interval '24 hours'
          FOR UPDATE SKIP LOCKED`)).rows;
      for (const a of due) {
        const missing = (await db.query(
          `SELECT e.student_user_id FROM enrollments e
            WHERE e.section_id = $1 AND e.status = 'active'
              AND NOT EXISTS (SELECT 1 FROM assignment_submissions s WHERE s.assignment_id = $2 AND s.student_user_id = e.student_user_id)`,
          [a.section_id, a.id])).rows.map((r) => r.student_user_id);
        const payload = { type: 'assignment_due_soon', title: 'اقترب موعد تسليم الوظيفة', body: a.title, data: { assignment_id: a.id } };
        await notify(db, institution_id, missing, payload);
        await notify(db, institution_id, await parentsOf(db, missing), payload);
        await db.query('UPDATE assignments SET reminder_sent_at = now() WHERE id = $1', [a.id]);
        sent += missing.length;
      }
    });
  }
  return sent;
}

export async function runCleanup() {
  await system(async (db) => {
    await db.query("DELETE FROM sessions WHERE expires_at < now() - interval '7 days' OR revoked_at < now() - interval '7 days'");
    await db.query("DELETE FROM otp_codes WHERE expires_at < now() - interval '1 day'");
    await db.query("DELETE FROM login_attempts WHERE created_at < now() - interval '30 days'");
  });
}

async function locked(key, fn) {
  return system(async (db) => {
    const { rows } = await db.query('SELECT pg_try_advisory_xact_lock($1) AS ok', [key]);
    if (rows[0].ok) await fn();
  });
}

export function startScheduler() {
  const tick = () => {
    locked(424201, runDueReminders).catch((e) => console.error('reminders failed', e));
    locked(424202, runCleanup).catch((e) => console.error('cleanup failed', e));
    locked(424261, runFeeReminders).catch((e) => console.error('fee reminders failed', e));
  };
  setTimeout(tick, 5_000).unref();
  setInterval(tick, 10 * 60_000).unref();
}
