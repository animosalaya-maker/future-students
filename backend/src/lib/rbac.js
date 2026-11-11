// Role-based access control. This file is the single source of truth;
// scripts/seed.js mirrors it into the permissions / role_permissions tables for reporting.

export const ROLES = [
  'super_admin', 'school_principal', 'university_president', 'vice_principal',
  'supervisor', 'teacher', 'professor', 'student', 'parent', 'staff',
];

export const ADMIN_ROLES = ['school_principal', 'university_president', 'vice_principal'];
export const TEACHING_ROLES = ['teacher', 'professor'];
export const INSTITUTION_ROLES = ROLES.filter((r) => r !== 'super_admin');

export const PERMISSIONS = {
  'platform.manage': 'Manage institutions, plans, subscriptions, platform settings',
  'institution.settings': 'Edit institution profile and settings',
  'users.manage': 'Create, edit, import, approve and suspend accounts',
  'users.view': 'View the institution directory',
  'structure.manage': 'Manage stages, classes, sections, subjects, colleges, departments, rooms, years',
  'enrollment.manage': 'Enroll students, link parents, assign teachers',
  'timetable.manage': 'Create and change timetables',
  'assignments.create': 'Create homework for assigned sections',
  'assignments.view_all': 'View all homework in the institution',
  'exams.create': 'Create exams for assigned sections',
  'exams.view_all': 'View all exams in the institution',
  'grades.enter': 'Enter grades for assigned sections',
  'grades.view_all': 'View all grades in the institution',
  'attendance.record': 'Record attendance',
  'attendance.view_all': 'View attendance for the whole institution',
  'absence.submit': 'Submit absence requests',
  'absence.review': 'Approve or reject absence requests',
  'absence.reopen': 'Reopen / override a decided absence request',
  'monitoring.view': 'Teacher monitoring dashboard',
  'audit.view': 'Read the audit log',
  'reports.view': 'Institution reports',
  'announcements.create': 'Publish announcements',
  'messages.send': 'Send direct messages',
  'messages.moderate': 'Handle message reports, hide messages',
  'certificates.issue': 'Issue certificates',
};

const ADMIN = [
  'institution.settings', 'users.manage', 'users.view', 'structure.manage', 'enrollment.manage',
  'timetable.manage', 'assignments.view_all', 'exams.view_all', 'grades.view_all', 'attendance.record',
  'attendance.view_all', 'absence.review', 'absence.reopen', 'monitoring.view', 'audit.view', 'reports.view',
  'announcements.create', 'messages.send', 'messages.moderate', 'certificates.issue',
];

export const ROLE_PERMISSIONS = {
  super_admin: ['platform.manage', 'audit.view'],
  school_principal: ADMIN,
  university_president: ADMIN,
  vice_principal: ADMIN.filter((p) => p !== 'institution.settings'),
  supervisor: ['users.view', 'assignments.view_all', 'exams.view_all', 'grades.view_all', 'attendance.view_all',
    'monitoring.view', 'reports.view', 'messages.send'],
  teacher: ['users.view', 'assignments.create', 'exams.create', 'grades.enter', 'attendance.record',
    'absence.review', 'announcements.create', 'messages.send'],
  professor: ['users.view', 'assignments.create', 'exams.create', 'grades.enter', 'attendance.record',
    'absence.review', 'announcements.create', 'messages.send'],
  staff: ['users.manage', 'users.view', 'structure.manage', 'enrollment.manage', 'timetable.manage',
    'attendance.record', 'attendance.view_all', 'announcements.create', 'messages.send'],
  student: ['absence.submit'],
  parent: ['absence.submit', 'messages.send'],
};

export function permissionsFor(roles) {
  const set = new Set();
  for (const r of roles) for (const p of ROLE_PERMISSIONS[r] || []) set.add(p);
  return set;
}

export const isAdmin = (ctx) => ctx.roles.some((r) => ADMIN_ROLES.includes(r));
export const isTeaching = (ctx) => ctx.roles.some((r) => TEACHING_ROLES.includes(r));
export const hasRole = (ctx, ...roles) => ctx.roles.some((r) => roles.includes(r));
