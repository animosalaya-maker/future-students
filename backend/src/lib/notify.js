import { system } from '../db.js';
import { sendPush } from './push.js';

/**
 * Store in-app notifications for users and queue a push after the transaction commits.
 * Users can mute optional types in their notification_prefs ({ "<type>": false });
 * types listed in institution_settings.mandatory_notification_types are always pushed.
 * The in-app notification is always stored regardless of preferences.
 */
export async function notify(client, institutionId, userIds, { type, title, body, data = {} }) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (!ids.length) return [];
  const { rows } = await client.query(
    `INSERT INTO notifications (institution_id, user_id, type, title, body, data)
     SELECT $1, u, $3, $4, $5, $6 FROM unnest($2::uuid[]) AS u
     RETURNING id, user_id`,
    [institutionId, ids, type, title, body, data],
  );
  client.afterCommit?.(() => deliver(institutionId, rows.map((r) => r.id), type));
  return rows;
}

async function deliver(institutionId, notificationIds, type) {
  await system(async (db) => {
    const { rows } = await db.query(
      `SELECT n.id, n.title, n.body, n.data, d.token,
              coalesce((u.notification_prefs->>$2)::boolean, true) AS wants,
              $2 = ANY(coalesce(s.mandatory_notification_types, '{}')) AS mandatory
         FROM notifications n
         JOIN users u ON u.id = n.user_id
         JOIN device_tokens d ON d.user_id = n.user_id
         LEFT JOIN institution_settings s ON s.institution_id = $3
        WHERE n.id = ANY($1::uuid[])`,
      [notificationIds, type, institutionId],
    );
    const byNotif = new Map();
    for (const r of rows) {
      if (!r.wants && !r.mandatory) continue;
      if (!byNotif.has(r.id)) byNotif.set(r.id, { ...r, tokens: [] });
      byNotif.get(r.id).tokens.push(r.token);
    }
    for (const n of byNotif.values()) {
      const invalid = await sendPush(n.tokens, { title: n.title, body: n.body, data: { ...n.data, type, notification_id: n.id } });
      if (invalid.length) await db.query('DELETE FROM device_tokens WHERE token = ANY($1)', [invalid]);
      await db.query('UPDATE notifications SET pushed_at = now() WHERE id = $1', [n.id]);
    }
  });
}

/** Users with any of the given roles in the institution. */
export async function usersWithRoles(client, roles) {
  const { rows } = await client.query(
    `SELECT DISTINCT ur.user_id FROM user_roles ur JOIN users u ON u.id = ur.user_id
      WHERE ur.role = ANY($1) AND u.status = 'active'`,
    [roles],
  );
  return rows.map((r) => r.user_id);
}

/** Active students of a section. */
export async function sectionStudents(client, sectionId) {
  const { rows } = await client.query(
    `SELECT e.student_user_id FROM enrollments e JOIN users u ON u.id = e.student_user_id
      WHERE e.section_id = $1 AND e.status = 'active' AND u.status = 'active'`,
    [sectionId],
  );
  return rows.map((r) => r.student_user_id);
}

/** Verified parents of the given students. */
export async function parentsOf(client, studentIds) {
  if (!studentIds.length) return [];
  const { rows } = await client.query(
    `SELECT DISTINCT parent_user_id FROM parent_student_relations
      WHERE student_user_id = ANY($1::uuid[]) AND verified_at IS NOT NULL`,
    [studentIds],
  );
  return rows.map((r) => r.parent_user_id);
}

/** Teachers assigned to a section (any subject) plus the homeroom teacher. */
export async function sectionTeachers(client, sectionId) {
  const { rows } = await client.query(
    `SELECT teacher_user_id AS id FROM teacher_assignments WHERE section_id = $1
     UNION SELECT homeroom_teacher_id FROM sections WHERE id = $1 AND homeroom_teacher_id IS NOT NULL`,
    [sectionId],
  );
  return rows.map((r) => r.id);
}
