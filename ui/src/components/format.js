// Textos de fechas, tamaños y cantidades, como los muestra el diseño. Sin DOM.

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const NUMBER_WORDS = ['Ningún', 'Un', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis', 'Siete', 'Ocho', 'Nueve', 'Diez'];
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

/** "22 dic 2026" */
export function formatDate(value) {
  const d = toDate(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** "Hoy, 13:05", "Ayer, 22:40" o "20 dic 2026, 21:14" */
export function formatDateTime(value, now = new Date()) {
  const d = toDate(value);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const days = daysBetween(d, now);
  if (days === 0) return `Hoy, ${time}`;
  if (days === 1) return `Ayer, ${time}`;
  return `${formatDate(d)}, ${time}`;
}

/** Para usar dentro de una frase: "hoy a las 13:05", "ayer a las 22:40", "el 20 dic 2026 a las 21:14" */
export function formatWhen(value, now = new Date()) {
  const d = toDate(value);
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const days = daysBetween(d, now);
  if (days === 0) return `hoy a las ${time}`;
  if (days === 1) return `ayer a las ${time}`;
  return `el ${formatDate(d)} a las ${time}`;
}

/** "hoy", "ayer", "hace 3 días", "hace 2 semanas", "hace 2 meses", "hace 1 año" */
export function formatDaysAgo(value, now = new Date()) {
  const days = daysBetween(value, now);
  if (days <= 0) return 'hoy';
  if (days === 1) return 'ayer';
  if (days < 7) return `hace ${days} días`;
  if (days < 30) return plural(Math.floor(days / 7), 'semana', 'semanas', 'hace ');
  if (days < 365) return plural(Math.floor(days / 30), 'mes', 'meses', 'hace ');
  return plural(Math.floor(days / 365), 'año', 'años', 'hace ');
}

/** "hace un momento", "hace 5 min", "hace 2 h" y luego como formatDaysAgo */
export function formatTimeAgo(value, now = new Date()) {
  const ms = toDate(now).getTime() - toDate(value).getTime();
  if (ms < 60_000) return 'hace un momento';
  if (ms < 60 * 60_000) return `hace ${Math.floor(ms / 60_000)} min`;
  if (ms < DAY) return `hace ${Math.floor(ms / (60 * 60_000))} h`;
  return formatDaysAgo(value, now);
}

/** "1.4 GB", "120 MB", "2.0 MB" */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i]}`;
}

/** "1 marcador", "4 marcadores" */
export function plural(n, singular, pluralWord, prefix = '') {
  return `${prefix}${n} ${n === 1 ? singular : pluralWord}`;
}

/** "Un mundo", "Tres mundos", "12 mundos" (para empezar una frase) */
export function countInWords(n, singular, pluralWord) {
  const word = n >= 0 && n < NUMBER_WORDS.length ? NUMBER_WORDS[n] : String(n);
  return `${word} ${n === 1 ? singular : pluralWord}`;
}

export function capitalize(text) {
  return text ? text[0].toUpperCase() + text.slice(1) : text;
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

/** Dónde está la carpeta, en una palabra: "OneDrive" o el nombre de la carpeta. */
export function folderPlace(path) {
  if (!path) return '';
  const parts = String(path).split(/[\\/]+/).filter(Boolean);
  const onedrive = parts.find((p) => /^onedrive\b/i.test(p));
  return onedrive ? 'OneDrive' : parts[parts.length - 1] ?? String(path);
}

export const PLATFORM_LABELS = {
  pc: 'PC',
  xbox: 'Xbox',
  playstation: 'PlayStation',
  switch: 'Nintendo Switch',
  mobile: 'Teléfono o tablet',
  otro: 'Otro',
};

export const BACKUP_KIND_LABELS = {
  auto: 'Automático',
  manual: 'Manual',
  'pre-restore': 'Antes de restaurar',
  'pre-migration': 'Antes de actualizar la app',
  'pre-gen-change': 'Antes de cambiar la generación',
  'pre-import': 'Antes de importar',
  'pre-sync': 'Antes de sincronizar',
};

export const SCHEDULE_LABELS = {
  'daily-on-close': 'Cada día, al cerrar la app',
  'on-change': 'Cada vez que cambie algo',
  weekly: 'Cada semana',
  manual: 'Nunca (solo manual)',
};

/** "se guardan las últimas 30 copias" */
export function keepText(keep) {
  return keep === 1 ? 'se guarda la última copia' : `se guardan las últimas ${keep} copias`;
}

/** "3 mundos · 41 marcadores · 1 foto" */
export function backupContents(summary) {
  if (!summary) return '';
  const parts = [plural(summary.worlds, 'mundo', 'mundos'), plural(summary.markers, 'marcador', 'marcadores')];
  if (summary.snapshots > 0) parts.push(plural(summary.snapshots, 'foto', 'fotos'));
  return parts.join(' · ');
}

/**
 * Progreso de revisión de un mundo a partir de `stats.marks`.
 * Revisadas = todo lo que ya no está "sin revisar".
 */
export function reviewProgress(stats) {
  const marks = stats?.marks ?? {};
  const total = Object.values(marks).reduce((a, b) => a + (Number(b) || 0), 0);
  const revised = total - (Number(marks.unchecked) || 0);
  return { revised, total, percent: total ? Math.round((revised / total) * 100) : 0 };
}
