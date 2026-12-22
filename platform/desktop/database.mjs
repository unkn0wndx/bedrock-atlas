// Abre atlas.db con node:sqlite (integrado en Node 22+ y Electron 45). Solo la
// plataforma abre archivos; core/db recibe la conexión ya abierta.

import { rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { readBackupSummary } from '../../core/backup/index.mjs';
import { getSchemaVersion } from '../../core/db/index.mjs';

/** Abre (o crea) la base de la app en modo WAL con llaves foráneas activas. */
export function openDatabase(path) {
  const db = new DatabaseSync(path, { enableForeignKeyConstraints: true });
  try {
    db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
    db.exec('PRAGMA synchronous = NORMAL');
    db.exec('PRAGMA busy_timeout = 5000');
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

/** Borra los archivos que SQLite deja junto a una base (-wal, -shm, -journal). */
export function removeSidecarFiles(path) {
  for (const suffix of ['-wal', '-shm', '-journal']) rmSync(`${path}${suffix}`, { force: true });
}

/**
 * Lee un respaldo sin modificarlo: versión del esquema, resumen y, si se pide,
 * una revisión rápida de integridad.
 * @returns {{ schemaVersion: number, summary: import('../../core/api/contract.mjs').Backup['summary'] }}
 */
export function inspectDatabaseFile(path, { check = false } = {}) {
  let db;
  try {
    db = new DatabaseSync(path, { readOnly: true });
  } catch (error) {
    throw new Error(`No se pudo abrir el respaldo: ${error.message}`);
  }
  try {
    let schemaVersion;
    try {
      schemaVersion = getSchemaVersion(db);
    } catch {
      throw new Error('El archivo no es un respaldo de Bedrock Atlas o está dañado');
    }
    if (check) {
      const result = db.prepare('PRAGMA quick_check').get();
      if (!result || Object.values(result)[0] !== 'ok') throw new Error('El respaldo está dañado');
    }
    return { schemaVersion, summary: readBackupSummary(db) };
  } finally {
    db.close();
  }
}
