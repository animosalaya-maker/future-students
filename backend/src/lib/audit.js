/**
 * Append a row to the audit log (append-only; UPDATE/DELETE are blocked by a DB trigger).
 * Must be called with the same transaction client as the change it records,
 * so the action and its audit entry commit or roll back together.
 */
export async function audit(client, ctx, action, entityType, entityId, details = {}) {
  await client.query(
    `INSERT INTO audit_logs (institution_id, actor_user_id, actor_name, actor_roles, action, entity_type, entity_id, details, ip)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      ctx?.institutionId || null,
      ctx?.userId || null,
      ctx?.name || null,
      ctx?.roles || null,
      action,
      entityType || null,
      entityId ? String(entityId) : null,
      details,
      ctx?.ip || null,
    ],
  );
}
