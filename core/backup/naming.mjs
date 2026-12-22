// Nombres de los archivos de respaldo. El nombre es el id del respaldo y dice
// su fecha (hora local, para que se lea bien en la carpeta) y su tipo:
//
//   atlas-2026-12-22T21-05-00-auto.db
//   atlas-2026-12-22T21-05-00-manual-2.db   ← segundo respaldo del mismo segundo

import { BACKUP_KINDS } from '../api/contract.mjs';

export const BACKUP_EXTENSION = '.db';

const pad = (n) => String(n).padStart(2, '0');

const NAME_RE = new RegExp(
  `^atlas-(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2})-(\\d{2})-(\\d{2})-(${BACKUP_KINDS.join('|')})(?:-(\\d{1,4}))?\\.db$`,
);

/**
 * @param {Date} date
 * @param {import('../api/contract.mjs').Backup['kind']} kind
 * @param {number} [seq] 1 para el primero de ese segundo; 2, 3... si ya existe.
 */
export function formatBackupName(date, kind, seq = 1) {
  if (!BACKUP_KINDS.includes(kind)) throw new Error(`Tipo de respaldo no válido: "${kind}"`);
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new Error('Fecha de respaldo no válida');
  const stamp =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  return `atlas-${stamp}-${kind}${seq > 1 ? `-${seq}` : ''}${BACKUP_EXTENSION}`;
}

/**
 * @param {string} name nombre del archivo, sin carpeta
 * @returns {{ id: string, kind: import('../api/contract.mjs').Backup['kind'], createdAt: Date, seq: number } | null}
 *   null si el archivo no es un respaldo de la app.
 */
export function parseBackupName(name) {
  if (typeof name !== 'string') return null;
  const m = NAME_RE.exec(name);
  if (!m) return null;
  const [y, mo, d, h, mi, s] = m.slice(1, 7).map(Number);
  const createdAt = new Date(y, mo - 1, d, h, mi, s);
  // Rechaza fechas imposibles (31 de febrero, 25 horas...).
  const parts = [createdAt.getFullYear(), createdAt.getMonth() + 1, createdAt.getDate(), createdAt.getHours(), createdAt.getMinutes(), createdAt.getSeconds()];
  if (parts.some((v, i) => v !== [y, mo, d, h, mi, s][i])) return null;
  return { id: name, kind: /** @type {any} */ (m[7]), createdAt, seq: m[8] ? Number(m[8]) : 1 };
}

/** Ordena del más nuevo al más viejo. Acepta `createdAt` como Date o texto ISO. */
export function compareNewestFirst(a, b) {
  const t = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  return t || (b.seq ?? 1) - (a.seq ?? 1) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}
