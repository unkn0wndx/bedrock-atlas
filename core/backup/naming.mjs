// Nombres de los archivos de respaldo. El nombre es el id del respaldo y dice
// su fecha (hora local, para que se lea bien en la carpeta), su tipo y de qué
// dispositivo es (ADR 0015):
//
//   atlas-2026-12-22T21-05-00-auto_PC de la sala_0b7f6c1e.db
//   atlas-2026-12-22T21-05-00-manual-2_PC de la sala_0b7f6c1e.db   ← segundo del mismo segundo
//   atlas-2026-12-22T21-05-00-auto.db   ← hasta la 0.5.0: no dice de qué dispositivo es
//
// Lo que identifica al dispositivo son los 8 caracteres del final (el principio de su id);
// el nombre es para las personas y puede cambiar.

import { BACKUP_KINDS } from '../api/contract.mjs';
import { t } from '../i18n/index.mjs';

export const BACKUP_EXTENSION = '.db';

const DEVICE_TAG_LENGTH = 8;
const DEVICE_NAME_MAX = 40;

const pad = (n) => String(n).padStart(2, '0');

// El nombre del dispositivo no puede traer nada que sirva para salirse de la carpeta.
const NAME_RE = new RegExp(
  `^atlas-(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2})-(\\d{2})-(\\d{2})-(${BACKUP_KINDS.join('|')})(?:-(\\d{1,4}))?` +
    `(?:_([^\\\\/:*?"<>|\\u0000-\\u001f]{1,80})_([0-9a-f]{${DEVICE_TAG_LENGTH}}))?\\.db$`,
);

/** Lo que identifica a un dispositivo en el nombre de sus respaldos: el principio de su id. */
export function backupDeviceTag(deviceId) {
  const tag = String(deviceId ?? '').slice(0, DEVICE_TAG_LENGTH);
  if (!/^[0-9a-f]{8}$/.test(tag)) throw new Error(t('Id de dispositivo no válido'));
  return tag;
}

/** Nombre del dispositivo como puede ir en un archivo de Windows. */
function fileSafeName(name) {
  const text = String(name ?? '')
    .normalize('NFC')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/[\p{C}\s]+/gu, ' ')
    .trim();
  return [...text].slice(0, DEVICE_NAME_MAX).join('').trim() || 'PC';
}

/**
 * @param {Date} date
 * @param {import('../api/contract.mjs').Backup['kind']} kind
 * @param {number} [seq] 1 para el primero de ese segundo; 2, 3... si ya existe.
 * @param {{ id: string, name: string }|null} [device] quién lo hace
 */
export function formatBackupName(date, kind, seq = 1, device = null) {
  if (!BACKUP_KINDS.includes(kind)) throw new Error(t('Tipo de respaldo no válido: "{kind}"', { kind }));
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) throw new Error(t('Fecha de respaldo no válida'));
  const stamp =
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}-${pad(date.getMinutes())}-${pad(date.getSeconds())}`;
  const owner = device ? `_${fileSafeName(device.name)}_${backupDeviceTag(device.id)}` : '';
  return `atlas-${stamp}-${kind}${seq > 1 ? `-${seq}` : ''}${owner}${BACKUP_EXTENSION}`;
}

/**
 * @param {string} name nombre del archivo, sin carpeta
 * @returns {{ id: string, kind: import('../api/contract.mjs').Backup['kind'], createdAt: Date, seq: number, device: { tag: string, name: string }|null } | null}
 *   null si el archivo no es un respaldo de la app. `device` es null en los nombres viejos.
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
  return {
    id: name,
    kind: /** @type {any} */ (m[7]),
    createdAt,
    seq: m[8] ? Number(m[8]) : 1,
    device: m[10] ? { tag: m[10], name: m[9] } : null,
  };
}

/**
 * ¿Lo hizo este dispositivo? Un nombre viejo, que no dice de quién es, cuenta como ajeno.
 * @param {{ device?: { tag: string }|null }} backup
 * @param {string} deviceId
 */
export function isOwnBackup(backup, deviceId) {
  return !!backup.device && backup.device.tag === backupDeviceTag(deviceId);
}

/** Ordena del más nuevo al más viejo. Acepta `createdAt` como Date o texto ISO. */
export function compareNewestFirst(a, b) {
  const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  return diff || (b.seq ?? 1) - (a.seq ?? 1) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);
}
