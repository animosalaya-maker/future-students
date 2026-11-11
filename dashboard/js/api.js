// API client: bearer token, automatic refresh on 401 (refresh tokens rotate → single-flight),
// super-admin "enter institution" header, uniform errors.

const KEY = { access: 'edu.access', refresh: 'edu.refresh', user: 'edu.user', inst: 'edu.inst' };
const store = {
  get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { /* ignore */ } },
};

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let onAuthLost = () => {};
export function setAuthLostHandler(fn) { onAuthLost = fn; }

export const session = {
  get access() { return store.get(KEY.access); },
  get refresh() { return store.get(KEY.refresh); },
  get user() { try { return JSON.parse(store.get(KEY.user) || 'null'); } catch { return null; } },
  get institution() { try { return JSON.parse(store.get(KEY.inst) || 'null'); } catch { return null; } },
  save(s) {
    store.set(KEY.access, s.access_token);
    store.set(KEY.refresh, s.refresh_token);
    if (s.user) store.set(KEY.user, JSON.stringify(s.user));
  },
  setUser(u) { store.set(KEY.user, JSON.stringify(u)); },
  enterInstitution(inst) { store.set(KEY.inst, inst ? JSON.stringify(inst) : null); },
  clear() { for (const k of Object.values(KEY)) store.set(k, null); },
  get loggedIn() { return Boolean(store.get(KEY.access) && store.get(KEY.refresh)); },
};

let refreshing = null;
async function refreshSession() {
  if (!refreshing) {
    refreshing = (async () => {
      const rt = session.refresh;
      if (!rt) throw new ApiError(401, 'session_expired');
      const r = await fetch('/api/auth/refresh', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refresh_token: rt }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new ApiError(r.status, body?.error?.code || 'session_expired', body?.error?.message);
      session.save(body); // the old refresh token is now revoked: always keep the new pair
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

function buildUrl(path, query) {
  const u = new URL(`/api${path}`, location.origin);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v === undefined || v === null || v === '' || v === false) continue;
      u.searchParams.set(k, Array.isArray(v) ? v.join(',') : String(v));
    }
  }
  return u.pathname + u.search;
}

/**
 * api('/users', { query: { role: 'teacher' } })
 * api('/absence-requests/x/approve', { method: 'POST', body: { note } })
 * api('/files', { method: 'POST', form: formData })
 */
export async function api(path, { method = 'GET', body, query, form, auth = true, retry = true, signal } = {}) {
  const headers = {};
  if (auth && session.access) headers.authorization = `Bearer ${session.access}`;
  const inst = session.institution;
  if (auth && inst?.id) headers['x-institution-id'] = inst.id;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }

  let res;
  try {
    res = await fetch(buildUrl(path, query), { method, headers, body: payload, signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'network_error', e.message);
  }

  if (res.status === 401 && auth && retry && session.refresh) {
    try {
      await refreshSession();
    } catch (e) {
      session.clear();
      onAuthLost(e.code || 'session_expired');
      throw new ApiError(401, e.code || 'session_expired');
    }
    return api(path, { method, body, query, form, auth, retry: false, signal });
  }

  const text = await res.text();
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { data = text; } }
  if (!res.ok) {
    const e = data?.error || {};
    const err = new ApiError(res.status, e.code || `http_${res.status}`, e.message, e.details);
    if (res.status === 401 && auth) { session.clear(); onAuthLost(err.code); }
    throw err;
  }
  return data;
}

/** Upload files (field "files"); returns [{id, original_name, ...}]. */
export async function uploadFiles(files, { sensitive = false } = {}) {
  if (!files?.length) return [];
  const fd = new FormData();
  for (const f of files) fd.append('files', f);
  return api('/files', { method: 'POST', form: fd, query: { sensitive: sensitive || undefined } });
}

/** Ask for a 5-minute signed link and open it. */
export async function openFile(fileId) {
  // open the window synchronously (popup blockers), then point it at the signed URL
  const w = window.open('', '_blank');
  if (w) w.opener = null;
  try {
    const link = await api(`/files/${fileId}/link`);
    if (w) w.location.href = link.url; else window.location.href = link.url;
    return link;
  } catch (e) {
    if (w) w.close();
    throw e;
  }
}

// crash reports (no auth); throttled so a render loop can't flood the server
let reported = 0;
export function reportClientError(message, stack) {
  if (reported++ > 5) return;
  fetch('/api/client-errors', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ source: 'dashboard', message: String(message).slice(0, 1000), stack: String(stack || '').slice(0, 4000) }),
  }).catch(() => {});
}
