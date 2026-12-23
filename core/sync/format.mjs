// Archivo de cada dispositivo en la carpeta de sincronización (ADR 0009).
//
// Cada dispositivo escribe solo el suyo, `atlas-sync-<deviceId>.json`, con todo lo que
// se sincroniza (mundos, marcas de estructuras, marcadores y lápidas) y lee los de los
// demás. Sin dependencias de plataforma: leer y escribir en disco es trabajo de la plataforma.
//
// Formato 1 (texto UTF-8, JSON):
//   { kind: "bedrock-atlas-sync", format: 1, app: { version }, device: { id, name }, writtenAt,
//     worlds:  [{ id, aliases, name, seed, platform, platformAt, gameVersion, genVersion, isCustomMap, createdAt, updatedAt }],
//     marks:   [{ worldId, dim, type, predX, predZ, status, realX, realY, realZ, note, genVersion, updatedAt }],
//     markers: [{ id, worldId, dim, category, name, x, y, z, color, icon, note, contents, createdAt, updatedAt }],
//     deleted: { worlds: [{ id, deletedAt }], markers: [{ id, worldId, deletedAt }],
//                marks: [{ worldId, dim, type, predX, predZ, deletedAt }] } }
//
// `platformAt` y el `worldId` de los marcadores borrados llegaron con el ADR 0014: la versión
// 0.5.0 no los escribe (se leen como null) y los ignora si vienen.
//
// No lleva fotos del mapa, ajustes, respaldos, la carpeta del juego ni la última vez que
// se abrió un mundo: son de cada dispositivo. Los campos que no se conocen se ignoran;
// un cambio que una versión vieja no pueda leer sube `format`.

import { DIMENSIONS, PLATFORMS, SYNC_FILE_FORMAT, platformFileFormat } from '../api/contract.mjs';
import { bool, gameVersionText, genVersionText, int, oneOf, requiredText } from '../db/validate.mjs';
import { inFile, isPlainObject, isoText, markKeyOf, parseList, parseMark, parseMarker, seedFromFile } from '../worlds/atlas-file.mjs';

export const SYNC_FILE_KIND = 'bedrock-atlas-sync';
/** Un archivo de sincronización más grande que esto no se intenta leer (no lleva fotos). */
export const SYNC_FILE_MAX_BYTES = 64 * 1024 * 1024;
/** `code` del error de un archivo que escribió una versión más nueva de la app. */
export const NEWER_FORMAT = 'NEWER_FORMAT';
export const DEVICE_NAME_MAX = 40;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const FILE_RE = /^atlas-sync-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?: \(\d{1,4}\))?\.json$/;
const ID_RE = /^[\w.:-]{1,100}$/;
const MAX_ALIASES = 100;

/**
 * @typedef {import('../api/contract.mjs').StructureMark} StructureMark
 * @typedef {import('../api/contract.mjs').Marker} Marker
 *
 * @typedef {object} SyncWorld
 * @property {string} id
 * @property {string[]} aliases          Otros ids del mismo mundo en otros dispositivos.
 * @property {string} name
 * @property {string} seed
 * @property {import('../api/contract.mjs').Platform} platform
 * @property {string|null} [platformAt]  Cuándo se cambió la plataforma; null si nunca se cambió.
 * @property {string|null} gameVersion
 * @property {string} genVersion
 * @property {boolean} isCustomMap
 * @property {string} createdAt
 * @property {string} updatedAt
 *
 * @typedef {StructureMark & { worldId: string }} SyncMark
 * @typedef {Marker} SyncMarker
 * @typedef {{ worldId: string, dim: string, type: string, predX: number, predZ: number, deletedAt: string }} DeletedMark
 * @typedef {{ id: string, worldId?: string|null, deletedAt: string }} DeletedMarker   worldId: null si no se sabe.
 *
 * @typedef {object} SyncState          Lo que se sincroniza de una base (o lo que trae un archivo).
 * @property {SyncWorld[]} worlds
 * @property {SyncMark[]} marks
 * @property {SyncMarker[]} markers
 * @property {{ worlds: Array<{ id: string, deletedAt: string }>, markers: DeletedMarker[], marks: DeletedMark[] }} deleted
 *
 * @typedef {object} SyncFile
 * @property {string} kind
 * @property {number} format
 * @property {{ version: string }} app
 * @property {{ id: string, name: string }} device
 * @property {string} writtenAt
 * @property {SyncState} state            En el JSON van al primer nivel: worlds, marks, markers, deleted.
 */

// ---------------------------------------------------------------- nombres

/** ¿Es un id de dispositivo válido (UUID en minúsculas)? */
export function isDeviceId(value) {
  return typeof value === 'string' && UUID_RE.test(value);
}

/** Nombre del archivo de un dispositivo dentro de la carpeta. */
export function syncFileName(deviceId) {
  if (!isDeviceId(deviceId)) throw new Error('Id de dispositivo no válido');
  return `atlas-sync-${deviceId}.json`;
}

/**
 * Id del dispositivo dueño de un archivo, o null si el archivo no es de sincronización.
 * Cuentan también las copias "atlas-sync-… (1).json" que hace Google Drive cuando hay dos con el
 * mismo nombre: una puede ser la buena (ver `newestPerDevice`). No cuentan los `.tmp` ni las
 * copias de conflicto de OneDrive ("atlas-sync-…-PC.json"), que siempre son la versión vieja.
 */
export function deviceIdFromFileName(name) {
  const m = typeof name === 'string' ? FILE_RE.exec(name) : null;
  return m ? m[1] : null;
}

/** Nombre del dispositivo, limpio: sin saltos de línea y con largo máximo. */
export function cleanDeviceName(value, fallback = 'Otro dispositivo') {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, DEVICE_NAME_MAX).trim();
  return text || fallback;
}

// ---------------------------------------------------------------- forma canónica

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const markOrder = (a, b) =>
  cmp(a.worldId, b.worldId) || cmp(a.dim, b.dim) || cmp(a.type, b.type) || a.predX - b.predX || a.predZ - b.predZ;

/**
 * El estado con siempre las mismas llaves, en el mismo orden y con las listas ordenadas.
 * Así dos estados iguales dan el mismo texto, y escribir el archivo sin cambios no lo toca.
 * @param {SyncState} state
 * @returns {SyncState}
 */
export function canonicalState(state) {
  const deleted = state.deleted ?? { worlds: [], markers: [], marks: [] };
  return {
    worlds: state.worlds
      .map((w) => ({
        id: w.id,
        aliases: [...new Set(w.aliases ?? [])].filter((a) => a !== w.id).sort(cmp),
        name: w.name,
        seed: String(w.seed),
        platform: w.platform,
        platformAt: w.platformAt ?? null,
        gameVersion: w.gameVersion ?? null,
        genVersion: w.genVersion,
        isCustomMap: !!w.isCustomMap,
        createdAt: w.createdAt,
        updatedAt: w.updatedAt,
      }))
      .sort((a, b) => cmp(a.id, b.id)),
    marks: state.marks
      .map((m) => ({
        worldId: m.worldId,
        dim: m.dim,
        type: m.type,
        predX: m.predX,
        predZ: m.predZ,
        status: m.status,
        realX: m.realX ?? null,
        realY: m.realY ?? null,
        realZ: m.realZ ?? null,
        note: m.note ?? null,
        genVersion: m.genVersion,
        updatedAt: m.updatedAt,
      }))
      .sort(markOrder),
    markers: state.markers
      .map((m) => ({
        id: m.id,
        worldId: m.worldId,
        dim: m.dim,
        category: m.category,
        name: m.name,
        x: m.x,
        y: m.y ?? null,
        z: m.z,
        color: m.color ?? null,
        icon: m.icon ?? null,
        note: m.note ?? null,
        contents: m.contents ?? null,
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      }))
      .sort((a, b) => cmp(a.id, b.id)),
    deleted: {
      worlds: deleted.worlds.map((t) => ({ id: t.id, deletedAt: t.deletedAt })).sort((a, b) => cmp(a.id, b.id)),
      markers: deleted.markers.map((t) => ({ id: t.id, worldId: t.worldId ?? null, deletedAt: t.deletedAt })).sort((a, b) => cmp(a.id, b.id)),
      marks: deleted.marks
        .map((t) => ({ worldId: t.worldId, dim: t.dim, type: t.type, predX: t.predX, predZ: t.predZ, deletedAt: t.deletedAt }))
        .sort(markOrder),
    },
  };
}

// ---------------------------------------------------------------- armar

/**
 * @param {{ appVersion: string, device: { id: string, name: string }, writtenAt: string, state: SyncState }} input
 * @returns {SyncFile}
 */
export function buildSyncFile({ appVersion, device, writtenAt, state }) {
  if (!isDeviceId(device?.id)) throw new Error('Id de dispositivo no válido');
  return {
    kind: SYNC_FILE_KIND,
    format: platformFileFormat(state.worlds.map((w) => w.platform)),
    app: { version: String(appVersion) },
    device: { id: device.id, name: cleanDeviceName(device.name, 'Sin nombre') },
    writtenAt,
    state: canonicalState(state),
  };
}

/** Texto del archivo, listo para escribir como UTF-8. */
export function serializeSyncFile(file) {
  const { state, ...head } = file;
  return `${JSON.stringify({ ...head, ...state }, null, 2)}\n`;
}

/**
 * Lo que importa del archivo para saber si cambió: todo menos la fecha en que se escribió
 * y la versión de la app. Si no cambió, no hace falta volver a escribirlo (ni que la nube lo suba).
 */
export function syncFileDataKey(file) {
  return JSON.stringify({ device: file.device, state: canonicalState(file.state) });
}

// ---------------------------------------------------------------- leer y validar

/**
 * Lee y valida el archivo de otro dispositivo. O todo está bien o lanza un error con un
 * mensaje que puede ver el usuario: un archivo a medias (la nube todavía lo está bajando),
 * dañado o de una versión más nueva de la app (`code` NEWER_FORMAT) no se usa y se vuelve a intentar después.
 * @param {string|Uint8Array} input
 * @param {{ expectedDeviceId?: string|null }} [options] el id que dice el nombre del archivo
 * @returns {SyncFile}
 */
export function parseSyncFile(input, { expectedDeviceId = null } = {}) {
  let text = input;
  if (input instanceof Uint8Array) {
    if (input.length > SYNC_FILE_MAX_BYTES) throw new Error('El archivo es demasiado grande para ser de sincronización.');
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(input);
    } catch {
      throw new Error('El archivo está dañado (no es texto).');
    }
  }
  if (typeof text !== 'string') throw new Error('El archivo está dañado.');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('El archivo está incompleto o dañado. Si todavía se está bajando, se arregla solo.');
  }
  if (!isPlainObject(raw) || raw.kind !== SYNC_FILE_KIND) throw new Error('El archivo no es de sincronización de Bedrock Atlas.');
  if (!Number.isSafeInteger(raw.format) || raw.format < 1) throw new Error('El archivo no es de sincronización de Bedrock Atlas.');
  if (raw.format > SYNC_FILE_FORMAT) {
    throw Object.assign(new Error(`Lo escribió una versión más nueva de la app (formato ${raw.format}). Actualiza Bedrock Atlas en este dispositivo.`), {
      code: NEWER_FORMAT,
    });
  }
  if (!isPlainObject(raw.device) || !isDeviceId(raw.device.id)) throw new Error('El archivo no dice de qué dispositivo es.');
  if (expectedDeviceId && raw.device.id !== expectedDeviceId) {
    throw new Error('El archivo dice ser de otro dispositivo: puede ser una copia hecha a mano.');
  }
  const app = isPlainObject(raw.app) ? raw.app : {};
  const deleted = isPlainObject(raw.deleted) ? raw.deleted : null;
  if (!deleted) throw new Error('El archivo está incompleto: falta la lista de borrados ("deleted").');

  const worlds = parseList(raw.worlds, 'worlds', 'los mundos', parseWorldRecord, (w, i) => `el mundo ${i + 1}${typeof w?.name === 'string' ? ` («${w.name}»)` : ''}`, (w) => w.id, 'dos mundos con el mismo id');
  const marks = parseList(
    raw.marks,
    'marks',
    'las marcas de estructuras',
    (m) => ({ worldId: idText(m.worldId, 'el mundo de la marca'), ...parseMark(m) }),
    (m, i) => `la marca ${i + 1}${typeof m?.type === 'string' ? ` (${m.type})` : ''}`,
    (m) => `${m.worldId}|${markKeyOf(m)}`,
    'dos marcas de la misma estructura',
  );
  const markers = parseList(
    raw.markers,
    'markers',
    'los marcadores',
    (m) => ({ ...parseMarker(m), worldId: idText(m.worldId, 'el mundo del marcador') }),
    (m, i) => `el marcador ${i + 1}${typeof m?.name === 'string' ? ` («${m.name}»)` : ''}`,
    (m) => m.id,
    'dos marcadores con el mismo id',
  );

  const state = {
    worlds,
    marks,
    markers,
    deleted: {
      worlds: maxById(parseList(deleted.worlds, 'deleted.worlds', 'mundos borrados', (t) => ({ id: idText(t.id, 'el id'), deletedAt: isoText(t.deletedAt, 'la fecha de borrado') }), (_t, i) => `el mundo borrado ${i + 1}`)),
      markers: maxById(
        parseList(
          deleted.markers,
          'deleted.markers',
          'marcadores borrados',
          (t) => ({
            id: idText(t.id, 'el id'),
            worldId: t.worldId == null ? null : idText(t.worldId, 'el mundo del marcador'),
            deletedAt: isoText(t.deletedAt, 'la fecha de borrado'),
          }),
          (_t, i) => `el marcador borrado ${i + 1}`,
        ),
      ),
      marks: maxByKey(
        parseList(
          deleted.marks,
          'deleted.marks',
          'marcas borradas',
          (t) => ({
            worldId: idText(t.worldId, 'el mundo'),
            dim: oneOf(t.dim, DIMENSIONS, 'Dimensión'),
            type: requiredText(t.type, 'el tipo de estructura', 64),
            predX: int(t.predX, 'la X predicha'),
            predZ: int(t.predZ, 'la Z predicha'),
            deletedAt: isoText(t.deletedAt, 'la fecha de borrado'),
          }),
          (_t, i) => `la marca borrada ${i + 1}`,
        ),
      ),
    },
  };

  return {
    kind: SYNC_FILE_KIND,
    format: raw.format,
    app: { version: typeof app.version === 'string' && app.version.trim() ? app.version.trim().slice(0, 32) : 'desconocida' },
    device: { id: raw.device.id, name: cleanDeviceName(raw.device.name) },
    writtenAt: inFile(() => isoText(raw.writtenAt, 'la fecha del archivo'), 'Los datos del archivo no son válidos'),
    state: canonicalState(state),
  };
}

/** Todas las generaciones que usa un archivo (para revisar que este motor las conozca). */
export function genVersionsIn(state) {
  return [...new Set([...state.worlds.map((w) => w.genVersion), ...state.marks.map((m) => m.genVersion)])];
}

/** @returns {SyncWorld} */
function parseWorldRecord(w) {
  const id = idText(w.id, 'el id del mundo');
  if (w.aliases != null && !Array.isArray(w.aliases)) throw new Error('Los otros ids del mundo deben ser una lista');
  const aliases = (w.aliases ?? []).map((a) => idText(a, 'otro id del mundo'));
  if (aliases.length > MAX_ALIASES) throw new Error('El mundo tiene demasiados ids');
  return {
    id,
    aliases,
    name: requiredText(w.name, 'el nombre del mundo', 100),
    seed: seedFromFile(w.seed),
    platform: oneOf(w.platform, PLATFORMS, 'Plataforma'),
    platformAt: w.platformAt == null ? null : isoText(w.platformAt, 'la fecha de la plataforma'),
    gameVersion: gameVersionText(w.gameVersion),
    genVersion: genVersionText(w.genVersion),
    isCustomMap: w.isCustomMap == null ? false : bool(w.isCustomMap, 'mapa descargado'),
    createdAt: isoText(w.createdAt, 'la fecha de creación'),
    updatedAt: isoText(w.updatedAt, 'la fecha de cambio'),
  };
}

function idText(value, label) {
  if (typeof value !== 'string' || !ID_RE.test(value)) throw new Error(`${label.charAt(0).toUpperCase()}${label.slice(1)} no es válido`);
  return value;
}

/** Si un id se repite, se queda la fecha más nueva. */
function maxById(list) {
  const out = new Map();
  for (const t of list) if (!out.has(t.id) || t.deletedAt > out.get(t.id).deletedAt) out.set(t.id, t);
  return [...out.values()];
}

function maxByKey(list) {
  const out = new Map();
  for (const t of list) {
    const key = `${t.worldId}|${markKeyOf(t)}`;
    if (!out.has(key) || t.deletedAt > out.get(key).deletedAt) out.set(key, t);
  }
  return [...out.values()];
}
