// Translations: one dictionary file per language in ../i18n/. To add a language, create
// i18n/<code>.js (same keys as ar.js) and register it in LANGS below.
import ar from '../i18n/ar.js';
import en from '../i18n/en.js';
import tr from '../i18n/tr.js';

export const LANGS = { ar, en, tr };
const FALLBACK = 'en';
let current = 'ar';

export function getLang() { return current; }
export function langInfo(code = current) { return LANGS[code]; }

export function initLang(preferred) {
  let saved = null;
  try { saved = localStorage.getItem('edu.lang'); } catch { /* storage may be blocked */ }
  setLang(saved || preferred || 'ar', false);
}

export function setLang(code, persist = true) {
  current = LANGS[code] ? code : 'ar';
  const d = LANGS[current];
  document.documentElement.lang = current;
  document.documentElement.dir = d.dir;
  if (persist) { try { localStorage.setItem('edu.lang', current); } catch { /* ignore */ } }
}

export function has(key) {
  return key in LANGS[current].strings || key in LANGS[FALLBACK].strings;
}

/** t('absence.approve'), t('greeting', { name }) */
export function t(key, vars) {
  let str = LANGS[current].strings[key] ?? LANGS[FALLBACK].strings[key] ?? LANGS.ar.strings[key] ?? key;
  if (vars) str = str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return str;
}

/** Translate a value from an enumeration: tv('status', 'pending') → t('status.pending'), falling back to the raw value. */
export function tv(group, value) {
  if (value == null || value === '') return '';
  const k = `${group}.${value}`;
  return has(k) ? t(k) : String(value);
}

/** Friendly message for an API error ({code, message, details}). */
export function errorText(err) {
  if (!err) return t('err.generic');
  const code = err.code;
  const d = err.details && typeof err.details === 'object' && !Array.isArray(err.details) ? err.details : {};
  if (code === 'validation_error' && Array.isArray(err.details) && err.details.length) {
    return t('err.validation_error');
  }
  if (code && has(`err.${code}`)) {
    return t(`err.${code}`, { ...d, server: err.message || '' });
  }
  if (err.status === 403) return t('err.forbidden');
  if (err.status === 404) return t('err.not_found');
  return err.message && err.message !== code ? `${t('err.generic')} (${err.message})` : t('err.generic');
}

// ------------------------------------------------------------------ formatting
const locales = { ar: 'ar-SY', en: 'en-GB', tr: 'tr-TR' };
const loc = () => `${locales[current] || current}-u-nu-latn`;

export function fmtNum(n, opts) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  return new Intl.NumberFormat(loc(), opts).format(Number(n));
}

/** 'YYYY-MM-DD' (no time zone shift) or ISO timestamp → localized date. */
export function fmtDate(v, opts = { year: 'numeric', month: 'short', day: 'numeric' }) {
  if (!v) return '—';
  const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00`) : new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return new Intl.DateTimeFormat(loc(), opts).format(d);
}
export const fmtDateLong = (v) => fmtDate(v, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

export function fmtDateTime(v) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return String(v);
  return new Intl.DateTimeFormat(loc(), { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d);
}

export function fmtRelative(v) {
  if (!v) return t('common.never');
  const diff = (new Date(v).getTime() - Date.now()) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(loc(), { numeric: 'auto' });
  if (abs < 60) return rtf.format(Math.round(diff), 'second');
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), 'day');
  return fmtDate(v);
}

export function fmtTime(v) {
  return v ? String(v).slice(0, 5) : '';
}

export function fmtBytes(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

/** Weekday names, 0 = Sunday. */
export function dayName(dow, style = 'long') {
  const base = new Date(Date.UTC(2024, 0, 7 + dow, 12)); // 2024-01-07 is a Sunday
  return new Intl.DateTimeFormat(loc(), { weekday: style, timeZone: 'UTC' }).format(base);
}
