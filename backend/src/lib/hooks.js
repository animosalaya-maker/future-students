/**
 * Cross-module integration hooks. Each hook runs inside the caller's tenant transaction (db),
 * so whatever it writes commits or rolls back together with the triggering change.
 */

/**
 * Called when a teacher's / professor's leave request is approved (routes/staff.js).
 * Stub: the scheduling module (teacher absences & substitutions) replaces this body.
 * @param {import('pg').PoolClient} db tenant-scoped transaction client
 * @param {object} ctx request context of the approver
 * @param {{teacherUserId: string, startsOn: string, endsOn: string, reason: string|null, leaveId: string}} leave
 */
// eslint-disable-next-line no-unused-vars
export async function onTeacherLeaveApproved(db, ctx, { teacherUserId, startsOn, endsOn, reason, leaveId }) {
  // no-op
}
