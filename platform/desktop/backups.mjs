// Archivos de respaldo en disco. Un respaldo es una copia de atlas.db hecha con la
// API de respaldo en línea de SQLite (consistente aunque la base esté abierta) y
// guardada como un solo archivo .db en modo de diario DELETE (sin -wal ni -shm).

import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import { formatBackupName, parseBackupName } from '../../core/backup/index.mjs';
import { removeSidecarFiles } from './database.mjs';

/**
 * Carpeta por defecto: `OneDrive\Bedrock Atlas\Respaldos` si hay OneDrive, si no
 * `Documentos\Bedrock Atlas\Respaldos`. Las rutas salen del entorno que se pasa (para probar).
 */
export function defaultBackupFolder(env = process.env) {
  const oneDrive = env.OneDrive || env.ONEDRIVE || env.OneDriveConsumer || env.OneDriveCommercial;
  if (oneDrive) return join(oneDrive, 'Bedrock Atlas', 'Respaldos');
  const home = env.USERPROFILE || env.HOME || homedir();
  return join(home, 'Documents', 'Bedrock Atlas', 'Respaldos');
}

/**
 * Copia la base abierta `db` a un respaldo nuevo en `folder`.
 * Escribe primero `<nombre>.tmp` y lo renombra al final: un respaldo a medias nunca
 * aparece en la lista.
 * @returns {Promise<{ id: string, path: string, kind: string, createdAt: string, seq: number, sizeBytes: number, mtimeMs: number }>}
 */
export async function writeBackup(db, folder, kind, date) {
  mkdirSync(folder, { recursive: true });
  let seq = 1;
  let id = formatBackupName(date, kind, seq);
  while (existsSync(join(folder, id))) id = formatBackupName(date, kind, ++seq);

  const path = join(folder, id);
  const tmp = `${path}.tmp`;
  const cleanup = () => {
    rmSync(tmp, { force: true });
    removeSidecarFiles(tmp);
  };
  cleanup();
  try {
    await backup(db, tmp);
    const copy = new DatabaseSync(tmp);
    try {
      copy.exec('PRAGMA journal_mode = DELETE'); // un solo archivo, sin -wal
      const check = copy.prepare('PRAGMA quick_check').get();
      if (!check || Object.values(check)[0] !== 'ok') throw new Error('la copia quedó dañada');
    } finally {
      copy.close();
    }
    renameSync(tmp, path);
  } catch (error) {
    cleanup();
    throw error;
  }
  return describeFile(folder, id);
}

function describeFile(folder, id) {
  const parsed = parseBackupName(id);
  if (!parsed) return null;
  const path = join(folder, id);
  const st = statSync(path);
  if (!st.isFile()) return null;
  return {
    id,
    path,
    kind: parsed.kind,
    createdAt: parsed.createdAt.toISOString(),
    seq: parsed.seq,
    sizeBytes: st.size,
    mtimeMs: st.mtimeMs,
  };
}

/** Respaldos de la app que hay en `folder` (los demás archivos se ignoran). */
export function listBackupFiles(folder) {
  let names;
  try {
    names = readdirSync(folder);
  } catch {
    return []; // la carpeta todavía no existe o no se puede leer
  }
  const out = [];
  for (const name of names) {
    if (!parseBackupName(name)) continue;
    try {
      const file = describeFile(folder, name);
      if (file) out.push(file);
    } catch {
      // se borró mientras se leía
    }
  }
  return out;
}

/** Ruta de un respaldo a partir de su id, revisando que sea un nombre válido (sin carpetas). */
export function backupFilePath(folder, id) {
  if (!parseBackupName(id)) throw new Error('Ese respaldo no es válido');
  const path = join(folder, id);
  if (!existsSync(path)) throw new Error('Ese respaldo ya no está en la carpeta');
  return path;
}
