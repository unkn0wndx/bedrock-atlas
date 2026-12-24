// Abre atlas.db con node:sqlite (integrado en Node 22+ y Electron 45). Solo la
// plataforma abre archivos; core/db recibe la conexión ya abierta.

import { closeSync, copyFileSync, existsSync, openSync, readSync, renameSync, rmSync, statSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { readBackupSummary } from '../../core/backup/index.mjs';
import { SQLITE, getSchemaVersion, sqliteErrorCode } from '../../core/db/index.mjs';
import { t } from '../../core/i18n/index.mjs';
import { flushToDisk } from './flush.mjs';

/** Archivos que SQLite deja junto a una base mientras está abierta (o si no se cerró bien). */
const SIDECARS = ['-wal', '-shm', '-journal'];

/**
 * atlas.db está dañada. El proceso principal lo reconoce por `code` y ofrece restaurar un
 * respaldo (recovery.mjs). `openable`: el daño está en una parte y la app igual se puede abrir.
 * `missing`: el archivo no está, aunque esta PC ya tenía datos.
 */
export class DamagedDatabaseError extends Error {
  constructor(message = t('El archivo de tus datos (atlas.db) está dañado.'), { cause, openable = false, missing = false } = {}) {
    super(message, { cause });
    this.name = 'DamagedDatabaseError';
    this.code = 'ATLAS_DB_DAMAGED';
    this.openable = openable;
    this.missing = missing;
  }
}

/** ¿El error (o lo que lo causó) es porque la base está dañada? */
export function isDamagedError(error) {
  for (let e = error; e; e = e.cause) {
    if (e.code === 'ATLAS_DB_DAMAGED' || [SQLITE.CORRUPT, SQLITE.NOTADB].includes(sqliteErrorCode(e))) return true;
  }
  return false;
}

/** Con estos códigos el archivo puede estar bien: es el sistema el que no lo deja leer. */
const UNAVAILABLE = [SQLITE.PERM, SQLITE.BUSY, SQLITE.LOCKED, SQLITE.IOERR, SQLITE.CANTOPEN];

/**
 * ¿No se pudo leer *ahora*? Otro programa tiene abierto el archivo o la nube no lo ha bajado. No dice
 * nada de si está dañado.
 */
export function isUnavailableError(error) {
  for (let e = error; e; e = e.cause) if (UNAVAILABLE.includes(sqliteErrorCode(e))) return true;
  return false;
}

const HEADER = 'SQLite format 3\0';

/**
 * Falla si el archivo existe pero no empieza como una base de SQLite (vacío o con basura, por un
 * apagón). Hay que verlo antes de abrirla: SQLite puede tomarla por nueva y borrar su -wal, que
 * tiene los últimos cambios.
 */
export function assertDatabaseHeader(path) {
  if (!existsSync(path)) return;
  const bytes = Buffer.alloc(HEADER.length);
  const fd = openSync(path, 'r');
  try {
    readSync(fd, bytes, 0, bytes.length, 0);
  } finally {
    closeSync(fd);
  }
  if (bytes.toString('latin1') !== HEADER) throw new DamagedDatabaseError();
}

/** Revisión rápida de una base abierta: ¿se puede leer entera? */
export function isIntact(db) {
  try {
    const row = db.prepare('PRAGMA quick_check(1)').get();
    return !!row && Object.values(row)[0] === 'ok';
  } catch (error) {
    if (isDamagedError(error)) return false;
    throw error;
  }
}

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
  for (const suffix of SIDECARS) rmSync(`${path}${suffix}`, { force: true });
}

/**
 * Copia `source` encima de la base `path`, que tiene que estar cerrada. Primero copia al lado y
 * luego renombra: si algo falla (otro programa la tiene abierta, no hay espacio), `path` queda
 * como estaba.
 */
export function replaceDatabase(path, source) {
  const tmp = `${path}.restore`;
  rmSync(tmp, { force: true });
  try {
    copyFileSync(source, tmp);
    flushToDisk(tmp);
    // Al cerrarse, SQLite pasa el -wal a la base y lo borra. Si sigue ahí con algo, otro programa
    // la tiene abierta y ese -wal todavía tiene cambios.
    if (existsSync(`${path}-wal`) && statSync(`${path}-wal`).size > 0) throw Object.assign(new Error('atlas.db sigue abierta'), { code: 'EBUSY' });
    removeSidecarFiles(path);
    renameSync(tmp, path);
  } catch (error) {
    rmSync(tmp, { force: true });
    throw error;
  }
}

/** Copia una base cerrada tal cual, con los cambios que hayan quedado en su -wal. Sirve aunque esté dañada. */
export function copyDatabase(from, to) {
  for (const suffix of ['-wal', '-journal', '']) {
    if (existsSync(`${from}${suffix}`)) copyFileSync(`${from}${suffix}`, `${to}${suffix}`);
  }
}

/** ¿Hay algo de una base en `path`? Cuenta también lo que SQLite deja a su lado. */
export const hasDatabaseFiles = (path) => [...SIDECARS, ''].some((suffix) => existsSync(`${path}${suffix}`));

/** Mueve una base cerrada con todos sus archivos. Si uno no se puede mover, los devuelve todos. */
export function moveDatabase(from, to) {
  const moved = [];
  try {
    // La base al final: nunca queda sola con archivos que no son suyos.
    for (const suffix of [...SIDECARS, '']) {
      if (!existsSync(`${from}${suffix}`)) continue;
      renameSync(`${from}${suffix}`, `${to}${suffix}`);
      moved.push(suffix);
    }
  } catch (error) {
    for (const suffix of moved.reverse()) renameSync(`${to}${suffix}`, `${from}${suffix}`);
    throw error;
  }
}

/** ¿El sistema no dejó tocar el archivo porque otro programa lo tiene abierto? */
export const isFileBusy = (error) => ['EPERM', 'EBUSY', 'EACCES'].includes(error?.code);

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
    throw unreadableBackup(error, t('No se pudo abrir el respaldo: {message}', { message: error.message }));
  }
  try {
    let schemaVersion;
    try {
      schemaVersion = getSchemaVersion(db);
    } catch (error) {
      throw unreadableBackup(error, t('El archivo no es un respaldo de Bedrock Atlas o está dañado'));
    }
    if (check) {
      const result = db.prepare('PRAGMA quick_check').get();
      if (!result || Object.values(result)[0] !== 'ok') throw new Error(t('El respaldo está dañado'));
    }
    return { schemaVersion, summary: readBackupSummary(db) };
  } finally {
    db.close();
  }
}

/** El error de un respaldo que no se pudo leer: `message`, o que por ahora no se puede. */
function unreadableBackup(error, message) {
  return new Error(isUnavailableError(error) ? t('Ahora no se puede leer ese respaldo: otro programa lo tiene abierto o la nube todavía no lo baja. Inténtalo en un rato.') : message, { cause: error });
}

/** Las generaciones que usa un respaldo, para saber si este motor las conoce todas. */
export function backupGenVersions(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    return ['world', 'structure_mark', 'snapshot'].flatMap((table) => db.prepare(`SELECT DISTINCT gen_version AS v FROM ${table}`).all().map((r) => r.v));
  } finally {
    db.close();
  }
}
