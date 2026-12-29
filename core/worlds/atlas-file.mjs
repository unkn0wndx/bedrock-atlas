// Archivo de un mundo (`.atlas.json`): armarlo, leerlo, validarlo y decidir qué cambia al importarlo.
//
// Sin dependencias de plataforma: lo usan los servicios de escritorio y la API en memoria,
// y lo podrá usar el teléfono. Leer y escribir el archivo en disco es trabajo de la plataforma.
//
// Formato 1 (texto UTF-8, JSON):
//   { format: 1, app: { version }, exportedAt,
//     world: { name, seed, platform, gameVersion, genVersion, isCustomMap },
//     marks: [{ dim, type, predX, predZ, status, realX, realY, realZ, note, hidden, added, photos, photosAt, genVersion, updatedAt }],
//     markers: [{ id, dim, category, name, x, y, z, color, icon, note, contents, hidden, photos, photosAt, area, createdAt, updatedAt }],
//     snapshots: [{ dim, genVersion, x0, z0, x1, z1, scale, createdAt, png }],   ← png en base64
//     photos: [{ id, data }] }   ← las imágenes de los marcadores y las estructuras, en base64 (ADR 0036)
//
// `photos` y `photosAt` llegaron con el ADR 0036: las versiones de antes los ignoran, y un archivo sin ellos no
// toca las fotos que ya hay. `added` solo va en las estructuras que agregó el usuario (ADR 0037): las versiones de
// antes lo ignoran y las muestran como marcas huérfanas. Lo oculto va en `hidden`: el estado de una estructura oculta
// se escribe "unchecked" (`markStatus`), porque esas versiones rechazan el archivo entero si traen un estado que no conocen.
// Las estructuras llevan `photos` y `photosAt` desde el ADR 0042, y solo si alguna vez tuvieron una foto. Hasta la 0.17.1
// había un estado "moved": al leerlo queda "found", con sus coordenadas reales (`currentStatus`, ADR 0041).
// `area` es lo que abarca un marcador (ADR 0038), o null si no abarca nada. Si falta, o si trae una forma que no se entiende,
// no se sabe: se queda la que ya había.
//
// El formato 2 es igual y además trae plataformas que el 1 no conocía (PlayStation, Switch, teléfono).
// Solo se usa cuando hace falta (`platformFileFormat`).
//
// Los campos que no se conocen se ignoran. Un cambio que una versión vieja no pueda leer
// sube `format`, y esa versión vieja lo rechaza con "Lo hizo una versión más nueva de la app".

import { DIMENSIONS, MARKER_CATEGORIES, PLATFORMS, STRUCTURE_STATUS, WORLD_FILE_EXTENSION, WORLD_FILE_FORMAT, currentStatus, platformFileFormat } from '../api/contract.mjs';
import { MAX_SNAPSHOT_BYTES } from '../db/snapshots.mjs';
import { isPhotoId, photoBytes, readPhotos } from '../photos/format.mjs';
import { cleanArea, fileArea } from '../zones/area.mjs';
import { bool, gameVersionText, genVersionText, int, oneOf, optionalInt, optionalText, requiredText } from '../db/validate.mjs';
import { perLanguage, t } from '../i18n/index.mjs';

/** Un archivo más grande que esto no se intenta leer (las fotos pesan, pero no tanto). */
export const WORLD_FILE_MAX_BYTES = 256 * 1024 * 1024;

const NOT_OURS = perLanguage(() => t('Este archivo no es de Bedrock Atlas.'));
const INT64_MIN = -(2n ** 63n);
const INT64_MAX = 2n ** 63n - 1n;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:?\d{2})$/;
/** Entre estas fechas pasó todo lo que puede traer un archivo, aun con el reloj del dispositivo mal. */
const MIN_DATE = Date.UTC(1970, 0, 1);
const MAX_DATE = Date.UTC(2100, 0, 1);
const MARKER_ID_RE = /^[\w.:-]{1,100}$/;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/**
 * @typedef {import('../api/contract.mjs').StructureMark} StructureMark
 * @typedef {import('../api/contract.mjs').Marker} Marker
 *
 * @typedef {object} WorldFileWorld
 * @property {string} name
 * @property {string} seed
 * @property {import('../api/contract.mjs').Platform} platform
 * @property {string|null} gameVersion
 * @property {string} genVersion
 * @property {boolean} isCustomMap
 *
 * @typedef {Omit<StructureMark, 'photos'> & Partial<MarkerPhotos> & { photosUnread?: true }} WorldFileMark
 *   photosAt: sin él, nunca tuvo fotos, o el archivo no las lleva.
 *
 * @typedef {Omit<Marker, 'worldId'|'hidden'|'area'> & { hidden?: boolean, area?: Marker['area'], photosAt?: string|null, photosUnread?: true }} WorldFileMarker
 *   hidden, area: sin él, no se sabe.
 *   photosAt: cuándo se cambiaron sus fotos; null si nunca tuvo, o si el archivo no las lleva.
 *
 * @typedef {object} WorldFileSnapshot
 * @property {import('../api/contract.mjs').Dimension} dim
 * @property {string} genVersion
 * @property {number} x0
 * @property {number} z0
 * @property {number} x1
 * @property {number} z1
 * @property {number} scale
 * @property {string} createdAt
 * @property {Uint8Array} png
 *
 * @typedef {{ photos: import('../api/contract.mjs').MarkerPhoto[], photosAt: string|null }} MarkerPhotos
 *
 * @typedef {object} WorldFile          Archivo ya validado (las fotos como bytes).
 * @property {number} format
 * @property {{ version: string }} app
 * @property {string} exportedAt
 * @property {WorldFileWorld} world
 * @property {WorldFileMark[]} marks
 * @property {WorldFileMarker[]} markers
 * @property {WorldFileSnapshot[]} snapshots
 * @property {Array<{ id: string, bytes: Uint8Array }>} photos   Las imágenes de los marcadores y las estructuras.
 */

// ---------------------------------------------------------------- armar

/**
 * Arma el contenido del archivo con solo los campos del formato (sin ids de la base,
 * sin la carpeta del juego, sin estadísticas).
 * @param {{
 *   appVersion: string,
 *   exportedAt: string,
 *   world: { name: string, seed: string, platform: string, gameVersion: string|null, genVersion: string, isCustomMap: boolean },
 *   marks: WorldFileMark[],
 *   markers: WorldFileMarker[],
 *   snapshots: Array<Omit<WorldFileSnapshot, 'png'> & { png: Uint8Array }>,
 *   photos?: Array<{ id: string, bytes: Uint8Array }>|null,
 * }} input
 *   - photos: las imágenes de los marcadores y las estructuras. Null: el archivo no dice nada de fotos.
 */
export function buildWorldFile({ appVersion, exportedAt, world, marks, markers, snapshots, photos = null }) {
  return {
    format: platformFileFormat([world.platform]),
    app: { version: String(appVersion) },
    exportedAt,
    world: {
      name: world.name,
      seed: String(world.seed),
      platform: world.platform,
      gameVersion: world.gameVersion ?? null,
      genVersion: world.genVersion,
      isCustomMap: !!world.isCustomMap,
    },
    marks: marks.map((m) => ({
      dim: m.dim,
      type: m.type,
      predX: m.predX,
      predZ: m.predZ,
      ...markStatus(m),
      realX: m.realX ?? null,
      realY: m.realY ?? null,
      realZ: m.realZ ?? null,
      note: m.note ?? null,
      ...(m.added && { added: true }),
      ...(photos && m.photosAt != null && { photos: m.photos ?? [], photosAt: m.photosAt }),
      genVersion: m.genVersion,
      updatedAt: m.updatedAt,
    })),
    markers: markers.map((m) => ({
      id: m.id,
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
      hidden: Boolean(m.hidden),
      ...(photos && m.photosAt != null && { photos: m.photos ?? [], photosAt: m.photosAt }),
      ...(m.area !== undefined && { area: cleanArea(m.area) }),
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
    })),
    snapshots: snapshots.map((s) => ({
      dim: s.dim,
      genVersion: s.genVersion,
      x0: s.x0,
      z0: s.z0,
      x1: s.x1,
      z1: s.z1,
      scale: s.scale,
      createdAt: s.createdAt,
      png: encodeBase64(s.png),
    })),
    ...(photos?.length && { photos: photos.map((p) => ({ id: p.id, data: encodeBase64(p.bytes) })) }),
  };
}

/** El estado de una marca como va en un archivo (también en el de sincronización). `parseMark` lo regresa. */
export const markStatus = (m) => (m.status === 'hidden' || m.hidden === true ? { status: 'unchecked', hidden: true } : { status: m.status });

/** Texto del archivo, listo para escribir como UTF-8. */
export function serializeWorldFile(file) {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * ¿La marca tiene algo del usuario? Las "sin revisar", sin nota ni fotos, quedan al deshacer un estado: viajan
 * en el archivo, pero no cuentan como anotadas.
 */
export function isAnnotatedMark(mark) {
  return mark.status !== 'unchecked' || !!mark.added || !!mark.note || !!mark.photos?.length || mark.realX != null || mark.realY != null || mark.realZ != null;
}

/** Cuántas estructuras anotadas, marcadores, fotos del mapa y fotos de marcadores y estructuras trae. */
export function worldFileCounts(file) {
  return { marks: file.marks.filter(isAnnotatedMark).length, markers: file.markers.length, snapshots: file.snapshots.length, photos: file.photos?.length ?? 0 };
}

/**
 * Agrega `.atlas.json` si el nombre no lo trae. Un `.json` a secas se respeta:
 * el diálogo de guardar lo ofrece como opción.
 */
export function withWorldFileExtension(path) {
  const text = String(path);
  return /\.json$/i.test(text) ? text : `${text}${WORLD_FILE_EXTENSION}`;
}

// ---------------------------------------------------------------- leer y validar

/**
 * Lee y valida un archivo. Nunca devuelve algo a medias: o todo está bien o lanza un
 * error con un mensaje que puede ver el usuario.
 * @param {string|Uint8Array} input texto del archivo o sus bytes (UTF-8)
 * @returns {WorldFile}
 */
export function parseWorldFile(input) {
  let text = input;
  if (input instanceof Uint8Array) {
    if (input.length > WORLD_FILE_MAX_BYTES) throw new Error(t('El archivo es demasiado grande para ser de Bedrock Atlas.'));
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(input);
    } catch {
      throw new Error(NOT_OURS());
    }
  }
  if (typeof text !== 'string') throw new Error(NOT_OURS());
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // el Bloc de notas agrega un BOM

  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error(t('Este archivo no es de Bedrock Atlas. No se pudo leer: o es otro tipo de archivo o está incompleto.'));
  }
  if (!isPlainObject(raw) || !isPlainObject(raw.world) || !('format' in raw)) throw new Error(NOT_OURS());
  if (!Number.isSafeInteger(raw.format) || raw.format < 1) throw new Error(NOT_OURS());
  if (raw.format > WORLD_FILE_FORMAT) {
    throw new Error(t('Lo hizo una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas para importarlo.', { format: raw.format }));
  }

  const app = isPlainObject(raw.app) ? raw.app : {};
  return {
    format: raw.format,
    app: { version: typeof app.version === 'string' && app.version.trim() ? app.version.trim().slice(0, 32) : 'desconocida' },
    exportedAt: inFile(() => isoText(raw.exportedAt, t('Fecha de exportación')), t('Los datos del archivo no son válidos')),
    world: inFile(() => parseWorld(raw.world), t('Los datos del mundo no son válidos')),
    marks: parseList(raw.marks, 'marks', parseMark, { where: badMark, keyOf: markKeyOf, repeated: t('Hay dos marcas de la misma estructura') }),
    markers: parseList(raw.markers, 'markers', parseMarker, { where: badMarker, keyOf: (m) => m.id, repeated: t('Hay dos marcadores con el mismo id') }),
    snapshots: parseList(raw.snapshots, 'snapshots', parseSnapshot, { where: (n) => t('El archivo tiene un error en la foto {n}', { n }) }),
    photos: parseList(raw.photos ?? [], 'photos', parsePhoto, { where: (n) => t('El archivo tiene un error en la foto de un lugar, la {n}', { n }), keyOf: (p) => p.id, repeated: t('Hay dos fotos con el mismo id') }),
  };
}

/** Qué marca del archivo tiene el error, para `parseList` (también la usa el archivo de sincronización). */
export const badMark = (n, m) =>
  typeof m?.type === 'string' ? t('El archivo tiene un error en la marca {n} ({type})', { n, type: m.type }) : t('El archivo tiene un error en la marca {n}', { n });

/** Igual, con un marcador. */
export const badMarker = (n, m) =>
  typeof m?.name === 'string' ? t('El archivo tiene un error en el marcador {n} («{name}»)', { n, name: m.name }) : t('El archivo tiene un error en el marcador {n}', { n });

function parseWorld(w) {
  return {
    name: requiredText(w.name, t('Nombre del mundo'), 100),
    seed: seedFromFile(w.seed),
    platform: oneOf(w.platform, PLATFORMS, t('Plataforma')),
    gameVersion: gameVersionText(w.gameVersion),
    genVersion: genVersionText(w.genVersion),
    isCustomMap: w.isCustomMap == null ? false : bool(w.isCustomMap, t('Mapa descargado')),
  };
}

/** La seed va como texto de un entero de 64 bits con signo, escrito sin ceros de más (regla 2). */
export function seedFromFile(value) {
  const bad = t('La semilla debe ser un número entero de 64 bits escrito como texto (por ejemplo "-1835621934").');
  if (typeof value !== 'string' || !/^-?\d{1,20}$/.test(value)) throw new Error(bad);
  const n = BigInt(value);
  if (n < INT64_MIN || n > INT64_MAX) throw new Error(t('La semilla no cabe en 64 bits.'));
  if (n.toString() !== value) throw new Error(bad);
  return value;
}

/** Una marca de estructura del archivo (también la usa el archivo de sincronización). @returns {WorldFileMark} */
export function parseMark(m) {
  const hidden = m.hidden != null && bool(m.hidden, t('Oculto'));
  const { photos, photosAt, photosUnread } = readPhotos(m.photos, m.photosAt, (at) => isoText(at, 'photosAt'));
  return {
    dim: oneOf(m.dim, DIMENSIONS, t('Dimensión')),
    type: requiredText(m.type, t('Tipo de estructura'), 64),
    predX: int(m.predX, t('X predicha')),
    predZ: int(m.predZ, t('Z predicha')),
    status: hidden ? 'hidden' : oneOf(currentStatus(m.status), STRUCTURE_STATUS, t('Estado')),
    realX: optionalInt(m.realX, t('X real')),
    realY: optionalInt(m.realY, t('Y real')),
    realZ: optionalInt(m.realZ, t('Z real')),
    note: optionalText(m.note, t('Nota')),
    added: m.added == null ? false : bool(m.added, t('Agregada por ti')),
    ...(photosAt != null && { photos, photosAt }),
    ...(photosUnread && { photosUnread }),
    genVersion: genVersionText(m.genVersion),
    updatedAt: isoText(m.updatedAt, t('Fecha de cambio')),
  };
}

/** Un marcador del archivo (también lo usa el archivo de sincronización). @returns {WorldFileMarker} */
export function parseMarker(m) {
  if (typeof m.id !== 'string' || !MARKER_ID_RE.test(m.id)) throw new Error(t('El id del marcador no es válido'));
  return {
    id: m.id,
    dim: oneOf(m.dim, DIMENSIONS, t('Dimensión')),
    category: oneOf(m.category, MARKER_CATEGORIES, t('Categoría')),
    name: requiredText(m.name, t('Nombre del marcador'), 100),
    x: int(m.x, 'X'),
    y: optionalInt(m.y, 'Y'),
    z: int(m.z, 'Z'),
    color: optionalText(m.color, t('Color'), 32),
    icon: optionalText(m.icon, t('Ícono'), 32),
    note: optionalText(m.note, t('Nota')),
    contents: optionalText(m.contents, t('Contenido')),
    ...(m.hidden != null && { hidden: bool(m.hidden, t('Oculto')) }), // sin él, lo escribió una versión que no lo conoce
    ...readPhotos(m.photos, m.photosAt, (at) => isoText(at, 'photosAt')),
    ...fileArea(m.area),
    createdAt: isoText(m.createdAt, t('Fecha de creación')),
    updatedAt: isoText(m.updatedAt, t('Fecha de cambio')),
  };
}

/** La imagen de un marcador o de una estructura. Que sea la que dice su id se revisa al importar (core/db/photos.mjs). */
function parsePhoto(p) {
  if (!isPhotoId(p.id)) throw new Error(t('El id de la foto no es válido'));
  const bytes = decodeBase64(p.data);
  if (!bytes) throw new Error(t('La imagen de la foto está dañada'));
  return { id: p.id, bytes: photoBytes(bytes) };
}

/** @returns {WorldFileSnapshot} */
function parseSnapshot(s) {
  if (typeof s.scale !== 'number' || !Number.isFinite(s.scale) || s.scale <= 0) {
    throw new Error(t('La escala de la foto debe ser un número mayor que cero'));
  }
  const png = decodeBase64(s.png);
  if (!png) throw new Error(t('La imagen de la foto está dañada'));
  if (png.length < PNG_SIGNATURE.length || !PNG_SIGNATURE.every((b, i) => png[i] === b)) {
    throw new Error(t('La foto del mapa debe ser una imagen PNG'));
  }
  if (png.length > MAX_SNAPSHOT_BYTES) throw new Error(t('La foto del mapa es demasiado grande (máximo 32 MB)'));
  return {
    dim: oneOf(s.dim, DIMENSIONS, t('Dimensión')),
    genVersion: genVersionText(s.genVersion),
    x0: int(s.x0, 'x0'),
    z0: int(s.z0, 'z0'),
    x1: int(s.x1, 'x1'),
    z1: int(s.z1, 'z1'),
    scale: s.scale,
    createdAt: isoText(s.createdAt, t('Fecha de la foto')),
    png,
  };
}

/**
 * Lista de elementos: cada uno se valida y el error dice cuál falló.
 * @template T
 * @param {unknown} value
 * @param {string} key              cómo se llama la lista en el archivo
 * @param {(item: any) => T} parseItem
 * @param {object} options
 * @param {(n: number, item: any) => string} options.where  frase completa que dice cuál es (`n` cuenta desde 1)
 * @param {(parsed: T) => string} [options.keyOf]           si está, no se aceptan dos con la misma llave...
 * @param {string} [options.repeated]                       ...y esto es lo que se dice
 * @returns {T[]}
 */
export function parseList(value, key, parseItem, { where, keyOf, repeated = '' }) {
  if (!Array.isArray(value)) throw new Error(t('El archivo está incompleto: falta la lista "{key}".', { key }));
  const seen = new Set();
  return value.map((item, i) =>
    inFile(() => {
      if (!isPlainObject(item)) throw new Error(t('Faltan los datos'));
      const parsed = parseItem(item);
      const id = keyOf?.(parsed);
      if (id !== undefined && seen.has(id)) throw new Error(repeated);
      seen.add(id);
      return parsed;
    }, where(i + 1, item)),
  );
}

/** Corre `fn` y, si falla, dice antes dónde estaba el error. Son dos frases completas: se pueden traducir. */
export function inFile(fn, where) {
  try {
    return fn();
  } catch (error) {
    throw new Error(`${where}. ${error.message}`);
  }
}

/**
 * Fecha ISO 8601 con hora y zona, guardada siempre igual (`toISOString`) para poder compararla.
 * Una fecha absurda (año 9999) no se acepta: en UTC puede pasar de cuatro cifras de año, y ya guardada
 * dejaría a este dispositivo sin poder escribir su archivo de sincronización.
 */
export function isoText(value, label) {
  const at = typeof value === 'string' && ISO_RE.test(value) ? Date.parse(value) : NaN;
  if (Number.isNaN(at)) throw new Error(t('{label}: debe ser una fecha ISO 8601', { label }));
  if (at < MIN_DATE || at >= MAX_DATE) throw new Error(t('{label}: la fecha no es posible', { label }));
  return new Date(at).toISOString();
}

// ---------------------------------------------------------------- importar

/** Llave de una marca dentro de su mundo (regla 5). */
export function markKeyOf(m) {
  return `${m.dim}|${m.type}|${m.predX}|${m.predZ}`;
}

/** Una foto es la misma si coinciden dimensión, generación, área y fecha. */
export function snapshotKeyOf(s) {
  return [s.dim, s.genVersion, s.x0, s.z0, s.x1, s.z1, s.createdAt].join('|');
}

/** ¿La fecha `a` es posterior a `b`? */
export function isNewer(a, b) {
  return Date.parse(a) > Date.parse(b);
}

/**
 * Id de marcador que no depende del azar: el mismo id del archivo en el mismo mundo da
 * siempre el mismo resultado. Se usa cuando el id del archivo ya es de otro mundo de esta
 * base, para que importar el mismo archivo dos veces no duplique el marcador.
 */
export function deriveMarkerId(id, worldId) {
  const text = `${id}\u0000${worldId}`;
  const hex = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35]
    .map((seed, k) => {
      let h = seed >>> 0;
      for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i) + k;
        h = Math.imul(h, 0x01000193);
      }
      return fmix32(h ^ text.length).toString(16).padStart(8, '0');
    })
    .join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function fmix32(h) {
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * Nombre para un mundo importado como nuevo: el del archivo, o con " (importado)" si ya
 * hay uno igual (sin distinguir mayúsculas), y " (importado 2)", " (importado 3)"... si también.
 * Si el nombre ya traía " (importado)", se cuenta desde ahí en vez de repetirlo. Va en el idioma actual.
 */
export function importedWorldName(name, existingNames, max = 100) {
  const taken = new Set(existingNames.map((n) => String(n).trim().toLocaleLowerCase()));
  if (!taken.has(name.toLocaleLowerCase())) return name;
  const withSuffix = (base, n) => (n === 1 ? t('{name} (importado)', { name: base }) : t('{name} (importado {n})', { name: base, n }));
  const old = /^(.+) \([^()]*?(\d*)\)$/u.exec(name);
  const base = old && withSuffix(old[1], Number(old[2] || 1)) === name ? old[1] : name;
  for (let n = 1; ; n++) {
    const room = max - withSuffix('', n).length;
    const candidate = withSuffix(base.slice(0, room).trimEnd(), n);
    if (!taken.has(candidate.toLocaleLowerCase())) return candidate;
  }
}

/**
 * Decide qué se agrega y qué se actualiza al importar `file` en un mundo. Nunca decide
 * borrar nada (regla 5). Es igual para un mundo nuevo (vacío) y para unir.
 *
 * - Marcas: misma (dimensión, tipo, X y Z predichas) = la misma estructura. Si está en los
 *   dos lados se queda la de `updatedAt` más nuevo; si no está, se agrega. Una que agregó el usuario (`added`)
 *   lo sigue siendo aunque la más nueva no lo diga: puede ser de una versión que no lo conoce. Sus fotos, como las de un
 *   marcador: llevan su propia fecha.
 * - Marcadores: mismo id = el mismo marcador, con la misma regla de `updatedAt`. Si el id ya
 *   es de otro mundo de esta base, se usa `deriveMarkerId(id, worldId)`. Si el mundo ya tiene el
 *   derivado (lo importó así, o la sincronización le cambió el id), ese es el marcador.
 *   Sus fotos llevan su propia fecha (`photosAt`): se quedan las que se cambiaron al último, aunque lo demás sea
 *   más viejo. Un archivo que no dice nada de fotos no quita las que hay, y uno que no dice qué área tiene, tampoco.
 *   Si aquí no se sabe el área (el marcador llegó con una versión que no la conocía), se toma la del archivo
 *   aunque sea de la misma fecha.
 * - Fotos: se agregan salvo que ya haya una igual (`snapshotKeyOf`).
 *
 * Con fechas iguales gana lo que ya está. Importar el mismo archivo dos veces no cambia nada.
 *
 * @param {WorldFile} file
 * @param {{
 *   worldId: string,
 *   marks: Array<{ dim: string, type: string, predX: number, predZ: number, added?: boolean|number, photos?: import('../api/contract.mjs').MarkerPhoto[], photosAt?: string|null, updatedAt: string }>,
 *   markers: Array<{ id: string, updatedAt: string, hidden?: boolean, area?: Marker['area'], photos?: import('../api/contract.mjs').MarkerPhoto[], photosAt?: string|null }>,
 *   snapshots: Array<{ dim: string, genVersion: string, x0: number, z0: number, x1: number, z1: number, createdAt: string }>,
 *   markerOwner: (id: string) => string|null,   mundo dueño de ese id en la base (también si ahí se borró), o null si está libre
 *   aliases?: string[],                         otros ids del mundo en otros dispositivos (sincronización)
 *   newId: () => string,
 * }} target  lo que ya tiene el mundo destino
 */
export function planImport(file, { worldId, marks, markers, snapshots, markerOwner, aliases = [], newId }) {
  const plan = {
    marks: { insert: /** @type {WorldFileMark[]} */ ([]), update: /** @type {WorldFileMark[]} */ ([]), photos: /** @type {Array<{ dim: string, type: string, predX: number, predZ: number } & MarkerPhotos>} */ ([]) },
    markers: { insert: /** @type {WorldFileMarker[]} */ ([]), update: /** @type {WorldFileMarker[]} */ ([]), photos: /** @type {Array<{ id: string } & MarkerPhotos>} */ ([]), areas: /** @type {Array<{ id: string, area: NonNullable<Marker['area']> }>} */ ([]) },
    snapshots: { insert: /** @type {WorldFileSnapshot[]} */ ([]) },
  };

  /** Las fotos que se quedan, y si son las del archivo. */
  const pickPhotos = (m, current) => {
    const isNew = m.photosAt != null && (current.photosAt == null || isNewer(m.photosAt, current.photosAt));
    const { photos = [], photosAt = null } = isNew ? m : current;
    return { isNew, photos, photosAt };
  };

  const marksByKey = new Map(marks.map((m) => [markKeyOf(m), m]));
  for (const m of file.marks) {
    const current = marksByKey.get(markKeyOf(m));
    if (!current) {
      plan.marks.insert.push(m);
      continue;
    }
    const { isNew, photos, photosAt } = pickPhotos(m, current);
    if (isNewer(m.updatedAt, current.updatedAt)) plan.marks.update.push({ ...m, added: m.added || Boolean(current.added), photos, photosAt });
    else if (isNew) plan.marks.photos.push({ dim: m.dim, type: m.type, predX: m.predX, predZ: m.predZ, photos, photosAt });
  }

  const markersById = new Map(markers.map((m) => [m.id, m]));
  const used = new Set();
  const usable = (id) => !used.has(id) && (markersById.has(id) || (markerOwner(id) ?? worldId) === worldId);
  const derivedHere = (id) => [worldId, ...aliases].map((w) => deriveMarkerId(id, w)).find((x) => markersById.has(x) && !used.has(x));
  for (const m of file.markers) {
    let id = markersById.has(m.id) ? m.id : (derivedHere(m.id) ?? m.id);
    if (!usable(id)) id = deriveMarkerId(m.id, worldId);
    if (!usable(id)) id = newId(); // solo si dos ids chocan de verdad
    used.add(id);
    const incoming = { ...m, id };
    const current = markersById.get(id);
    if (!current) {
      plan.markers.insert.push(incoming);
      continue;
    }
    const { isNew: newPhotos, photos, photosAt } = pickPhotos(m, current);
    const area = m.area === undefined ? current.area : m.area;
    if (isNewer(m.updatedAt, current.updatedAt)) {
      plan.markers.update.push({ ...incoming, hidden: m.hidden ?? Boolean(current.hidden), photos, photosAt, ...(area !== undefined && { area }) });
    }
    else {
      if (newPhotos) plan.markers.photos.push({ id, photos, photosAt });
      if (current.area === undefined && m.area) plan.markers.areas.push({ id, area: m.area });
    }
  }

  const snapshotKeys = new Set(snapshots.map(snapshotKeyOf));
  for (const s of file.snapshots) {
    const key = snapshotKeyOf(s);
    if (snapshotKeys.has(key)) continue;
    snapshotKeys.add(key);
    plan.snapshots.insert.push(s);
  }
  return plan;
}

// ---------------------------------------------------------------- base64

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_CODES = Uint8Array.from(B64, (c) => c.charCodeAt(0));
const B64_VALUES = (() => {
  const table = new Int8Array(128).fill(-1);
  for (let i = 0; i < 64; i++) table[B64.charCodeAt(i)] = i;
  return table;
})();

/** Bytes → base64 (con relleno "="). */
export function encodeBase64(bytes) {
  const out = new Uint8Array(Math.ceil(bytes.length / 3) * 4);
  let o = 0;
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out[o++] = B64_CODES[n >> 18];
    out[o++] = B64_CODES[(n >> 12) & 63];
    out[o++] = B64_CODES[(n >> 6) & 63];
    out[o++] = B64_CODES[n & 63];
  }
  const rest = bytes.length - i;
  if (rest > 0) {
    const n = (bytes[i] << 16) | (rest === 2 ? bytes[i + 1] << 8 : 0);
    out[o++] = B64_CODES[n >> 18];
    out[o++] = B64_CODES[(n >> 12) & 63];
    out[o++] = rest === 2 ? B64_CODES[(n >> 6) & 63] : 61;
    out[o++] = 61;
  }
  let text = '';
  for (let k = 0; k < out.length; k += 0x8000) text += String.fromCharCode.apply(null, out.subarray(k, k + 0x8000));
  return text;
}

/** Base64 estricto (sin espacios, con relleno) → bytes, o null si no es base64 válido. */
export function decodeBase64(text) {
  if (typeof text !== 'string' || text.length % 4 !== 0) return null;
  const n = text.length;
  const pad = n && text.charCodeAt(n - 1) === 61 ? (text.charCodeAt(n - 2) === 61 ? 2 : 1) : 0;
  const out = new Uint8Array((n / 4) * 3 - pad);
  const value = (code) => (code < 128 ? B64_VALUES[code] : -1);
  let o = 0;
  for (let i = 0; i < n; i += 4) {
    const last = i + 4 === n;
    const c0 = value(text.charCodeAt(i));
    const c1 = value(text.charCodeAt(i + 1));
    const c2 = last && pad === 2 ? 0 : value(text.charCodeAt(i + 2));
    const c3 = last && pad >= 1 ? 0 : value(text.charCodeAt(i + 3));
    if ((c0 | c1 | c2 | c3) < 0) return null;
    const v = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    out[o++] = v >> 16;
    if (o < out.length) out[o++] = (v >> 8) & 255;
    if (o < out.length) out[o++] = v & 255;
  }
  return out;
}

// ---------------------------------------------------------------- utilidades

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}
