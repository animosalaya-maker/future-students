// Shared app state: the current user (/api/me) and permission helpers.
import { api, session } from './api.js';

export const state = { me: null, unread: 0 };

export async function loadMe() {
  state.me = await api('/me');
  return state.me;
}

export const can = (...perms) => Boolean(state.me && perms.some((p) => state.me.permissions.includes(p)));
export const hasRole = (...roles) => Boolean(state.me && state.me.roles.some((r) => roles.includes(r)));
export const isSuper = () => hasRole('super_admin');
/** Super admin acting inside an institution (X-Institution-Id). */
export const inInstitution = () => Boolean(state.me?.institution);
export const supportMode = () => isSuper() && Boolean(session.institution);
export const isAdmin = () => hasRole('school_principal', 'university_president', 'vice_principal');
export const isTeacher = () => hasRole('teacher', 'professor');
export const instType = () => state.me?.institution?.type || 'school';
export const isUniversity = () => instType() === 'university';
export const myId = () => state.me?.id;

const cache = new Map();
/** Small per-session cache for lookup lists (sections, subjects ...). Cleared on institution switch. */
export async function cached(key, fn, ttlMs = 60_000) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value;
  const value = await fn();
  cache.set(key, { at: Date.now(), value });
  return value;
}
export function invalidate(prefix = '') {
  for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
}

export const lookups = {
  sections: () => cached('sections', () => api('/structure/sections')),
  subjects: () => cached('subjects', () => api('/structure/subjects')),
  rooms: () => cached('rooms', () => api('/structure/rooms')),
  classes: () => cached('classes', () => api('/structure/classes')),
  departments: () => cached('departments', () => api('/structure/departments')),
  semesters: () => cached('semesters', () => api('/structure/semesters')),
  teachers: () => cached('teachers', async () => {
    const [a, b] = await Promise.all([api('/users', { query: { role: 'teacher' } }), isUniversity() ? api('/users', { query: { role: 'professor' } }) : []]);
    const seen = new Set();
    return [...a, ...b].filter((u) => !seen.has(u.id) && seen.add(u.id));
  }),
  /** Teaching assignments of the current teacher (sections + subjects they may manage). */
  myTeaching: () => cached('myTeaching', () => api('/teacher-assignments', { query: { teacher_id: myId() } })),
};
