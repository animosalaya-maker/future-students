/**
 * Cross-module integration hooks. Each hook runs inside the caller's tenant transaction (db),
 * so whatever it writes commits or rolls back together with the triggering change.
 */
import { createTeacherAbsence } from './substitutions.js';

/**
 * Called when a teacher's / professor's leave request is approved (routes/staff.js):
 * records the absence and assigns substitute teachers to every lesson in those days.
 * An existing overlapping absence (e.g. entered by hand) is kept as is.
 */
export async function onTeacherLeaveApproved(db, ctx, { teacherUserId, startsOn, endsOn, reason, leaveId }) {
  try {
    return await createTeacherAbsence(db, ctx, { teacherId: teacherUserId, startsOn, endsOn, reason, source: 'leave', leaveId, autoAssign: true });
  } catch (e) {
    if (e.code === 'absence_overlaps' || e.code === 'not_a_teacher') return null;
    throw e;
  }
}
