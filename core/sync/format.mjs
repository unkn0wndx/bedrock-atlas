// Archivo de cada dispositivo en la carpeta de sincronización (ADR 0009).
//
// Cada dispositivo escribe solo el suyo, `atlas-sync-<deviceId>.json`, con todo lo que
// se sincroniza (mundos, marcas de estructuras, marcadores y lápidas) y lee los de los
// demás. Sin dependencias de plataforma: leer y escribir en disco es trabajo de la plataforma.
//
// Formato 1 (texto UTF-8, JSON):
//   { kind: "bedrock-atlas-sync", format: 1, app: { version }, device: { id, name }, writtenAt,
//     worlds:  [{ id, aliases, name, seed, platform, platformAt, gameVersion, genVersion, isCustomMap, realMap, realMapAt, createdAt, updatedAt }],
//     marks:   [{ worldId, dim, type, predX, predZ, status, realX, realY, realZ, note, hidden, added, photos, photosAt, genVersion, updatedAt }],
//     markers: [{ id, worldId, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photosAt, area, createdAt, updatedAt }],
//     deleted: { worlds: [{ id, deletedAt }], markers: [{ id, worldId, deletedAt }],
//                marks: [{ worldId, dim, type, predX, predZ, deletedAt }] } }
//
// `platformAt` y el `worldId` de los marcadores borrados llegaron con el ADR 0014: la versión
// 0.5.0 no los escribe (se leen como null) y los ignora si vienen. Lo mismo `realMap` y `realMapAt`,
// que llegaron con el mapa real (ADR 0031), y `photos` y `photosAt` de los marcadores (ADR 0036): es solo la
// referencia; los datos van en archivos aparte. `added` solo va en las estructuras que agregó el usuario (ADR 0037):
// si falta puede ser que la escribiera una versión que no lo conoce, así que no dice que no lo sea. Lo oculto va en
// `hidden`: en una marca, junto a un estado que cualquier versión lee (`markStatus`); en un marcador va siempre, y si
// falta es que no se sabe. Igual `area` (ADR 0038): null si el marcador no abarca nada; si falta, o si trae una forma que
// no se entiende, no se sabe.
//
// Las estructuras llevan `photos` y `photosAt` desde el ADR 0042, y solo si alguna vez tuvieron una foto: sin ellos, no se
// sabe. El estado "moved" de las versiones anteriores se lee como "found" (ADR 0041).
//
// No lleva las fotos del mapa, ajustes, respaldos, la carpeta del juego ni la última vez que
// se abrió un mundo: son de cada dispositivo. Los campos que no se conocen se ignoran;
// un cambio que una versión vieja no pueda leer sube `format`.

import { DIMENSIONS, PLATFORMS, SYNC_FILE_FORMAT, platformFileFormat } from '../api/contract.mjs';
import { bool, gameVersionText, genVersionText, int, oneOf, requiredText } from '../db/validate.mjs';
import { badMark, badMarker, inFile, isPlainObject, isoText, markKeyOf, markStatus, parseList, parseMark, parseMarker, seedFromFile } from '../worlds/atlas-file.mjs';
import { cleanReference } from '../real-map/format.mjs';
import { cleanArea } from '../zones/area.mjs';
import { t } from '../i18n/index.mjs';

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
 * @property {import('../api/contract.mjs').WorldRealMap|null} [realMap]   Su mapa real (ADR 0031).
 * @property {string|null} [realMapAt]   Cuándo se ligó o se quitó; null si nunca tuvo uno.
 * @property {boolean} [realMapUnread]   Tiene uno que esta versión no entiende. Solo al leer: no se escribe.
 * @property {string} createdAt
 * @property {string} updatedAt
 *
 * @typedef {import('../worlds/atlas-file.mjs').WorldFileMark & { worldId: string }} SyncMark
 *   photosAt: sin él, nunca tuvo fotos o no se sabe. photosUnread: como en SyncMarker.
 * @typedef {Omit<Marker, 'hidden'|'area'> & { hidden?: boolean, area?: Marker['area'], photosAt?: string|null, photosUnread?: boolean }} SyncMarker
 *   hidden, area: sin él, no se sabe. photosAt: cuándo se cambiaron sus fotos; null si nunca tuvo. photosUnread: tiene unas que esta versión no
 *   entiende (solo al leer: no se escribe).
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
  if (!isDeviceId(deviceId)) throw new Error(t('Id de dispositivo no válido'));
  return `atlas-sync-${deviceId}.json`;
}

/**
 * Id del dispositivo dueño de un archivo, o null si el archivo no es de sincronización.
 * Cuentan también las copias "atlas-sync-… (1).json" que hace Google Drive cuando hay dos con el
 * mismo nombre: se unen todas (ver `onePerDevice`). No cuentan los `.tmp` ni las
 * copias de conflicto de OneDrive ("atlas-sync-…-PC.json"), que siempre son la versión vieja.
 */
export function deviceIdFromFileName(name) {
  const m = typeof name === 'string' ? FILE_RE.exec(name) : null;
  return m ? m[1] : null;
}

/** Nombre del dispositivo, limpio: sin saltos de línea y con largo máximo. */
export function cleanDeviceName(value, fallback = t('Otro dispositivo')) {
  if (typeof value !== 'string') return fallback;
  const text = value.replace(/\s+/g, ' ').trim().slice(0, DEVICE_NAME_MAX).trim();
  return text || fallback;
}

// ---------------------------------------------------------------- forma canónica

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const markOrder = (a, b) =>
  cmp(a.worldId, b.worldId) || cmp(a.dim, b.dim) || cmp(a.type, b.type) || a.predX - b.predX || a.predZ - b.predZ;

const filePhotos = (photos) => (photos ?? []).map((p) => ({ id: p.id, width: p.width, height: p.height, sizeBytes: p.sizeBytes }));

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
        realMap: w.realMap ? { id: w.realMap.id, name: w.realMap.name, readAt: w.realMap.readAt, parts: w.realMap.parts, sizeBytes: w.realMap.sizeBytes } : null,
        realMapAt: w.realMapAt ?? null,
        ...(w.realMapUnread && { realMapUnread: true }),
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
        ...(m.added && { added: true }),
        ...(m.photosAt != null && { photos: filePhotos(m.photos), photosAt: m.photosAt }),
        ...(m.photosUnread && { photosUnread: true }),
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
        ...(typeof m.hidden === 'boolean' && { hidden: m.hidden }),
        photos: filePhotos(m.photos),
        photosAt: m.photosAt ?? null,
        ...(m.photosUnread && { photosUnread: true }),
        ...(m.area !== undefined && { area: cleanArea(m.area) }),
        createdAt: m.createdAt,
        updatedAt: m.updatedAt,
      }))
      .sort((a, b) => cmp(a.id, b.id)),
    deleted: {
      worlds: deleted.worlds.map((tomb) => ({ id: tomb.id, deletedAt: tomb.deletedAt })).sort((a, b) => cmp(a.id, b.id)),
      markers: deleted.markers.map((tomb) => ({ id: tomb.id, worldId: tomb.worldId ?? null, deletedAt: tomb.deletedAt })).sort((a, b) => cmp(a.id, b.id)),
      marks: deleted.marks
        .map((tomb) => ({ worldId: tomb.worldId, dim: tomb.dim, type: tomb.type, predX: tomb.predX, predZ: tomb.predZ, deletedAt: tomb.deletedAt }))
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
  if (!isDeviceId(device?.id)) throw new Error(t('Id de dispositivo no válido'));
  return {
    kind: SYNC_FILE_KIND,
    format: platformFileFormat(state.worlds.map((w) => w.platform)),
    app: { version: String(appVersion) },
    device: { id: device.id, name: cleanDeviceName(device.name, t('Sin nombre')) },
    writtenAt,
    state: canonicalState(state),
  };
}

/** Texto del archivo, listo para escribir como UTF-8. */
export function serializeSyncFile(file) {
  const { state, ...head } = file;
  const marks = state.marks.map((m) => ({ ...m, ...markStatus(m) }));
  return `${JSON.stringify({ ...head, ...state, marks }, null, 2)}\n`;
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
    if (input.length > SYNC_FILE_MAX_BYTES) throw new Error(t('El archivo es demasiado grande para ser de sincronización.'));
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(input);
    } catch {
      throw new Error(t('El archivo está dañado (no es texto).'));
    }
  }
  if (typeof text !== 'string') throw new Error(t('El archivo está dañado.'));
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(t('El archivo está incompleto o dañado. Si todavía se está bajando, se arregla solo.'));
  }
  if (!isPlainObject(raw) || raw.kind !== SYNC_FILE_KIND) throw new Error(t('El archivo no es de sincronización de Bedrock Atlas.'));
  if (!Number.isSafeInteger(raw.format) || raw.format < 1) throw new Error(t('El archivo no es de sincronización de Bedrock Atlas.'));
  if (raw.format > SYNC_FILE_FORMAT) {
    throw Object.assign(new Error(t('Lo escribió una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas en este dispositivo.', { format: raw.format })), {
      code: NEWER_FORMAT,
    });
  }
  if (!isPlainObject(raw.device) || !isDeviceId(raw.device.id)) throw new Error(t('El archivo no dice de qué dispositivo es.'));
  if (expectedDeviceId && raw.device.id !== expectedDeviceId) {
    throw new Error(t('El archivo dice ser de otro dispositivo: puede ser una copia hecha a mano.'));
  }
  const app = isPlainObject(raw.app) ? raw.app : {};
  const deleted = isPlainObject(raw.deleted) ? raw.deleted : null;
  if (!deleted) throw new Error(t('El archivo está incompleto: falta la lista de borrados ("deleted").'));

  const worlds = parseList(raw.worlds, 'worlds', parseWorldRecord, {
    where: (n, w) =>
      typeof w?.name === 'string' ? t('El archivo tiene un error en el mundo {n} («{name}»)', { n, name: w.name }) : t('El archivo tiene un error en el mundo {n}', { n }),
    keyOf: (w) => w.id,
    repeated: t('Hay dos mundos con el mismo id'),
  });
  const marks = parseList(raw.marks, 'marks', (m) => ({ worldId: idText(m.worldId, t('Id del mundo')), ...parseMark(m) }), {
    where: badMark,
    keyOf: (m) => `${m.worldId}|${markKeyOf(m)}`,
    repeated: t('Hay dos marcas de la misma estructura'),
  });
  const markers = parseList(raw.markers, 'markers', (m) => ({ ...parseMarker(m), worldId: idText(m.worldId, t('Id del mundo')) }), {
    where: badMarker,
    keyOf: (m) => m.id,
    repeated: t('Hay dos marcadores con el mismo id'),
  });

  const state = {
    worlds,
    marks,
    markers,
    deleted: {
      worlds: maxById(
        parseList(deleted.worlds, 'deleted.worlds', (tomb) => ({ id: idText(tomb.id, t('Id del mundo')), deletedAt: isoText(tomb.deletedAt, t('Fecha de borrado')) }), {
          where: (n) => t('El archivo tiene un error en el mundo borrado {n}', { n }),
        }),
      ),
      markers: maxById(
        parseList(
          deleted.markers,
          'deleted.markers',
          (tomb) => ({
            id: idText(tomb.id, t('Id del marcador')),
            worldId: tomb.worldId == null ? null : idText(tomb.worldId, t('Id del mundo')),
            deletedAt: isoText(tomb.deletedAt, t('Fecha de borrado')),
          }),
          { where: (n) => t('El archivo tiene un error en el marcador borrado {n}', { n }) },
        ),
      ),
      marks: maxByKey(
        parseList(
          deleted.marks,
          'deleted.marks',
          (tomb) => ({
            worldId: idText(tomb.worldId, t('Id del mundo')),
            dim: oneOf(tomb.dim, DIMENSIONS, t('Dimensión')),
            type: requiredText(tomb.type, t('Tipo de estructura'), 64),
            predX: int(tomb.predX, t('X predicha')),
            predZ: int(tomb.predZ, t('Z predicha')),
            deletedAt: isoText(tomb.deletedAt, t('Fecha de borrado')),
          }),
          { where: (n) => t('El archivo tiene un error en la marca borrada {n}', { n }) },
        ),
      ),
    },
  };

  return {
    kind: SYNC_FILE_KIND,
    format: raw.format,
    app: { version: typeof app.version === 'string' && app.version.trim() ? app.version.trim().slice(0, 32) : 'desconocida' },
    device: { id: raw.device.id, name: cleanDeviceName(raw.device.name) },
    writtenAt: inFile(() => isoText(raw.writtenAt, t('Fecha del archivo')), t('Los datos del archivo no son válidos')),
    state: canonicalState(state),
  };
}

/** Todas las generaciones que usa un archivo (para revisar que este motor las conozca). */
export function genVersionsIn(state) {
  return [...new Set([...state.worlds.map((w) => w.genVersion), ...state.marks.map((m) => m.genVersion)])];
}

/** @returns {SyncWorld} */
function parseWorldRecord(w) {
  const id = idText(w.id, t('Id del mundo'));
  if (w.aliases != null && !Array.isArray(w.aliases)) throw new Error(t('Los otros ids del mundo deben ser una lista'));
  const aliases = (w.aliases ?? []).map((a) => idText(a, t('Otro id del mundo')));
  if (aliases.length > MAX_ALIASES) throw new Error(t('El mundo tiene demasiados ids'));
  return {
    id,
    aliases,
    name: requiredText(w.name, t('Nombre del mundo'), 100),
    seed: seedFromFile(w.seed),
    platform: oneOf(w.platform, PLATFORMS, t('Plataforma')),
    platformAt: w.platformAt == null ? null : isoText(w.platformAt, t('Fecha de la plataforma')),
    gameVersion: gameVersionText(w.gameVersion),
    genVersion: genVersionText(w.genVersion),
    isCustomMap: w.isCustomMap == null ? false : bool(w.isCustomMap, t('Mapa descargado')),
    ...parseRealMap(w),
    createdAt: isoText(w.createdAt, t('Fecha de creación')),
    updatedAt: isoText(w.updatedAt, t('Fecha de cambio')),
  };
}

/**
 * El mapa real de un mundo. Uno que no se entiende es como si no viniera: no le gana al de aquí, y el resto
 * del archivo sirve igual. `realMapUnread` lo dice: sin saber qué mapa usa, no se borra ninguno de la nube.
 */
function parseRealMap(w) {
  if (w.realMapAt == null) return { realMap: null, realMapAt: null };
  try {
    return { realMap: cleanReference(w.realMap), realMapAt: isoText(w.realMapAt, 'realMapAt') };
  } catch {
    return { realMap: null, realMapAt: null, realMapUnread: true }; // dañado, o de una versión más nueva
  }
}

function idText(value, label) {
  if (typeof value !== 'string' || !ID_RE.test(value)) throw new Error(t('{label}: no es un id válido', { label }));
  return value;
}

/** Si un id se repite, se queda la fecha más nueva. */
function maxById(list) {
  const out = new Map();
  for (const tomb of list) if (!out.has(tomb.id) || tomb.deletedAt > out.get(tomb.id).deletedAt) out.set(tomb.id, tomb);
  return [...out.values()];
}

function maxByKey(list) {
  const out = new Map();
  for (const tomb of list) {
    const key = `${tomb.worldId}|${markKeyOf(tomb)}`;
    if (!out.has(key) || tomb.deletedAt > out.get(key).deletedAt) out.set(key, tomb);
  }
  return [...out.values()];
}
