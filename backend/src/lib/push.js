// Firebase Cloud Messaging (HTTP v1) sender.
// Configure FCM_SERVICE_ACCOUNT_JSON with the service-account JSON (string). Without it,
// pushes are logged only; in-app notifications are always stored in the database.
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

let cached = { token: null, exp: 0 };
let account = null;
if (config.fcm.serviceAccountJson) {
  try {
    account = JSON.parse(config.fcm.serviceAccountJson);
  } catch {
    console.error('FCM_SERVICE_ACCOUNT_JSON is not valid JSON; push disabled');
  }
}

export const pushEnabled = () => Boolean(account);

async function accessToken() {
  if (cached.token && cached.exp > Date.now() + 60_000) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const assertion = jwt.sign(
    { iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 },
    account.private_key,
    { algorithm: 'RS256' },
  );
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  if (!res.ok) throw new Error(`FCM auth failed: ${res.status}`);
  const j = await res.json();
  cached = { token: j.access_token, exp: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

/** Sends one push per token. Returns list of tokens FCM reported as invalid (to delete). */
export async function sendPush(tokens, { title, body, data }) {
  if (!tokens.length) return [];
  if (!account) {
    if (!config.isTest) console.log(`[push:disabled] ${tokens.length} device(s): ${title}`);
    return [];
  }
  const bearer = await accessToken();
  const invalid = [];
  const stringData = Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)]));
  await Promise.all(tokens.map(async (token) => {
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
      body: JSON.stringify({ message: { token, notification: { title, body }, data: stringData } }),
    });
    if (res.status === 404 || res.status === 400) invalid.push(token);
    else if (!res.ok) console.error('FCM send failed', res.status, await res.text());
  }));
  return invalid;
}
