// Textos de fechas, tamaños y cantidades, como los muestra el diseño. Sin DOM.

import { SOURCE_LANGUAGE, currentLanguage, currentLocale, perLanguage, t, tn } from '../../../core/i18n/index.mjs';

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const dates = perLanguage(() => new Intl.DateTimeFormat(currentLocale(), { day: 'numeric', month: 'short', year: 'numeric' }));
const times = perLanguage(() => new Intl.DateTimeFormat(currentLocale(), { hour: 'numeric', minute: '2-digit' }));
const percents = perLanguage(() => new Intl.NumberFormat(currentLocale(), { style: 'percent' }));
const decimals = perLanguage(() => new Intl.NumberFormat(currentLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
const DAY = 24 * 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
const toDate = (value) => (value instanceof Date ? value : new Date(value));

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Días de calendario entre `date` y `now` (0 = hoy, 1 = ayer). */
export function daysBetween(date, now = new Date()) {
  return Math.round((startOfDay(toDate(now)) - startOfDay(toDate(date))) / DAY);
}

// En español, la fecha y la hora van como en el diseño; en los demás idiomas, como se escriben ahí.
const inSpanish = () => currentLanguage() === SOURCE_LANGUAGE;

/** "22 dic 2026" */
export function formatDate(value) {
  const d = toDate(value);
  return inSpanish() ? `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}` : dates().format(d);
}

/** "13:05" */
function formatTime(d) {
  return inSpanish() ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : times().format(d);
}

/** "Hoy, 13:05", "Ayer, 22:40" o "20 dic 2026, 21:14" */
export function formatDateTime(value, now = new Date()) {
  const d = toDate(value);
  const time = formatTime(d);
  const days = daysBetween(d, now);
  if (days === 0) return t('Hoy, {time}', { time });
  if (days === 1) return t('Ayer, {time}', { time });
  return `${formatDate(d)}, ${time}`;
}

/** Para usar dentro de una frase: "hoy a las 13:05", "ayer a las 22:40", "el 20 dic 2026 a las 21:14" */
export function formatWhen(value, now = new Date()) {
  const d = toDate(value);
  const time = formatTime(d);
  const days = daysBetween(d, now);
  if (days === 0) return t('hoy a las {time}', { time });
  if (days === 1) return t('ayer a las {time}', { time });
  return t('el {date} a las {time}', { date: formatDate(d), time });
}

/** "hoy", "ayer", "hace 3 días", "hace 2 semanas", "hace 2 meses", "hace 1 año" */
export function formatDaysAgo(value, now = new Date()) {
  const days = daysBetween(value, now);
  if (days <= 0) return t('hoy');
  if (days === 1) return t('ayer');
  if (days < 7) return t('hace {days} días', { days });
  if (days < 30) return tn(Math.floor(days / 7), 'hace {n} semana', 'hace {n} semanas');
  if (days < 365) return tn(Math.floor(days / 30), 'hace {n} mes', 'hace {n} meses');
  return tn(Math.floor(days / 365), 'hace {n} año', 'hace {n} años');
}

/** "hace un momento", "hace 5 min", "hace 2 h" y luego como formatDaysAgo */
export function formatTimeAgo(value, now = new Date()) {
  const ms = toDate(now).getTime() - toDate(value).getTime();
  if (ms < 60_000) return t('hace un momento');
  if (ms < 60 * 60_000) return t('hace {minutes} min', { minutes: Math.floor(ms / 60_000) });
  if (ms < DAY) return t('hace {hours} h', { hours: Math.floor(ms / (60 * 60_000)) });
  return formatDaysAgo(value, now);
}

/** "1.4 GB", "120 MB", "2.0 MB" ("1,4 Go" en francés) */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return t('{size} B', { size: bytes });
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < 3) {
    value /= 1024;
    unit++;
  }
  const size = value < 10 ? decimals().format(value) : Math.round(value);
  return [t('{size} KB', { size }), t('{size} MB', { size }), t('{size} GB', { size }), t('{size} TB', { size })][unit];
}

/** 40 → "40 %", con un espacio que no parte el renglón */
export function formatPercent(n) {
  return inSpanish() ? `${n}\u00a0%` : percents().format(n / 100);
}

export function capitalize(text) {
  return text ? text[0].toLocaleUpperCase() + text.slice(1) : text;
}

/**
 * Ruta de carpeta en corto, como la muestra el diseño: "OneDrive › Bedrock Atlas › Respaldos".
 * @param {string|null|undefined} path
 */
export function friendlyFolder(path) {
  if (!path) return '';
  const parts = String(path).split(/[\\/]+/).filter(Boolean);
  const i = parts.findIndex((p) => /^onedrive\b/i.test(p));
  if (i >= 0) return parts.slice(i).join(' › ');
  if (parts.length <= 3) return parts.join(' › ');
  return ['…', ...parts.slice(-3)].join(' › ');
}

/** Carpetas que la PC copia sola a la nube, por el nombre que les pone cada servicio. */
const CLOUD_FOLDERS = [
  ['OneDrive', /^onedrive\b/i],
  ['Google Drive', /^(google drive|googledrive|mi unidad|my drive)$/i],
  ['Dropbox', /^dropbox\b/i],
  ['iCloud Drive', /^icloud ?drive$/i],
];

/** Servicio de la nube donde está la carpeta ("OneDrive", "Google Drive"...), o null si no parece estar en uno. */
export function cloudService(path) {
  const parts = String(path ?? '').split(/[\\/]+/);
  return CLOUD_FOLDERS.find(([, name]) => parts.some((p) => name.test(p)))?.[0] ?? null;
}

/** Dónde está la carpeta, en una palabra: "OneDrive", "Google Drive"... o el nombre de la carpeta. */
export function folderPlace(path) {
  if (!path) return '';
  const parts = String(path).split(/[\\/]+/).filter(Boolean);
  return cloudService(path) ?? parts[parts.length - 1] ?? String(path);
}

/** ¿La carpeta parece estar solo en esta PC? No: la nube o una carpeta de red (\\servidor\carpeta). */
export function isOnlyOnThisPc(path) {
  return Boolean(path) && !cloudService(path) && !/^[\\/]{2}[^\\/?.]/.test(String(path));
}

/** De qué PC es un respaldo: "Esta PC", el nombre de la otra, o que no se sabe (nombres de antes, ADR 0015). */
export function backupOwner(backup) {
  if (!backup.device) return t('No se sabe');
  return backup.device.own ? t('Esta PC') : backup.device.name;
}

export const PLATFORM_LABELS = perLanguage(() => ({
  pc: 'PC',
  xbox: 'Xbox',
  playstation: 'PlayStation',
  switch: 'Nintendo Switch',
  mobile: t('Teléfono o tablet'),
  otro: t('Otro'),
}));

export const BACKUP_KIND_LABELS = perLanguage(() => ({
  auto: t('Automático'),
  manual: t('Manual'),
  'pre-restore': t('Antes de restaurar'),
  'pre-migration': t('Antes de actualizar la app'),
  'pre-gen-change': t('Antes de cambiar la generación'),
  'pre-import': t('Antes de importar'),
  'pre-sync': t('Antes de sincronizar'),
  'pre-delete': t('Antes de borrar un mundo'),
}));

export const SCHEDULE_LABELS = perLanguage(() => ({
  'daily-on-close': t('Cada día'),
  'on-change': t('Cada vez que cambie algo'),
  weekly: t('Cada semana'),
  manual: t('Nunca (solo manual)'),
}));

/** "se guardan las últimas 30 copias" */
export function keepText(keep) {
  return keep === 1 ? t('se guarda la última copia') : t('se guardan las últimas {keep} copias', { keep });
}

/** "3 mundos · 41 marcadores · 1 foto" */
export function backupContents(summary) {
  if (!summary) return '';
  const parts = [tn(summary.worlds, '{n} mundo', '{n} mundos'), tn(summary.markers, '{n} marcador', '{n} marcadores')];
  if (summary.snapshots > 0) parts.push(tn(summary.snapshots, '{n} foto', '{n} fotos'));
  return parts.join(' · ');
}

/**
 * Progreso de revisión de un mundo a partir de `stats.marks`.
 * Revisadas = todo lo que ya no está "sin revisar". Lo que ocultaste no cuenta.
 */
export function reviewProgress(stats) {
  const marks = stats?.marks ?? {};
  const total = Object.values(marks).reduce((a, b) => a + (Number(b) || 0), 0) - (Number(marks.hidden) || 0);
  const revised = total - (Number(marks.unchecked) || 0);
  return { revised, total, percent: total ? Math.round((revised / total) * 100) : 0 };
}
