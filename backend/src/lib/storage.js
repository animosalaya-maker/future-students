// Private file storage on local disk (mount a persistent volume in production, or swap
// putObject/readStream for an S3/GCS client). Files are never served statically:
// downloads go through short-lived HMAC-signed links issued after a permission check.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';

export const ALLOWED_MIME = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
]);

export function putObject(institutionId, buffer) {
  const key = `${institutionId}/${crypto.randomUUID()}`;
  const full = path.join(config.storageDir, key);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, buffer, { mode: 0o600 });
  return key;
}

export function readStream(key) {
  const full = path.join(config.storageDir, key);
  if (!full.startsWith(path.resolve(config.storageDir))) throw new Error('bad key');
  return fs.createReadStream(full);
}

const sign = (fileId, exp) =>
  crypto.createHmac('sha256', config.fileSigningSecret).update(`${fileId}.${exp}`).digest('base64url');

export function signedUrl(fileId, ttlSeconds = 300) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  return { url: `${config.publicBaseUrl}/api/files/download/${fileId}?exp=${exp}&sig=${sign(fileId, exp)}`, expires_at: new Date(exp * 1000).toISOString() };
}

export function verifySignature(fileId, exp, sig) {
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  const expected = Buffer.from(sign(fileId, exp));
  const given = Buffer.from(String(sig));
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

// magic-byte sniffing so a renamed executable can't pass as a PDF/image
export function sniffMime(buf, declared) {
  const hex = buf.subarray(0, 8).toString('hex');
  if (hex.startsWith('25504446')) return 'application/pdf';
  if (hex.startsWith('ffd8ff')) return 'image/jpeg';
  if (hex.startsWith('89504e47')) return 'image/png';
  if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (buf.subarray(4, 12).toString().startsWith('ftyphei')) return 'image/heic';
  if (hex.startsWith('504b0304') && declared.includes('openxmlformats')) return declared; // docx/xlsx (zip)
  if (hex.startsWith('d0cf11e0') && declared === 'application/msword') return declared;
  if (declared === 'text/csv' && !buf.includes(0)) return declared;
  return null;
}


/** Browsers send file names as UTF-8 but multer reads them as latin1: recover Arabic/Turkish names. */
export function fileName(name) {
  const fixed = Buffer.from(String(name || 'file'), 'latin1').toString('utf8');
  return (fixed.includes('\ufffd') ? String(name) : fixed).slice(0, 200);
}
