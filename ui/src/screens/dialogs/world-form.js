// Lo que comparten "Agregar mundo" y "Editar": opciones, revisión de los campos y textos. Sin DOM.

import { PLATFORMS } from '../../../../core/api/contract.mjs';
import { normalizeGameVersion } from '../../../../core/worlds/game-version.mjs';
import { compareVersions, gameUpTo, gameVersionChoices, genForGame } from '../../api/generations.js';
import { parseGameVersion, parseSeedInput, parseWorldName } from '../../api/validate.js';
import { PLATFORM_LABELS } from '../../components/format.js';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/** Dónde se puede jugar, en el orden del contrato. */
export const PLATFORM_CHOICES = perLanguage(() => PLATFORMS.map((id) => ({ id, label: PLATFORM_LABELS()[id] ?? id })));

const STORAGE_PLATFORM = 'atlas.lastPlatform';

/** Última plataforma elegida en este equipo, o null la primera vez (entonces hay que elegir). */
export function readLastPlatform(storage) {
  try {
    const saved = (storage ?? localStorage).getItem(STORAGE_PLATFORM);
    return PLATFORMS.includes(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveLastPlatform(platform, storage) {
  try {
    (storage ?? localStorage).setItem(STORAGE_PLATFORM, platform);
  } catch {
    // Sin almacenamiento local solo hay que volver a elegirla.
  }
}

/** Opción "Mi versión no está en la lista": la versión se escribe. */
export const OTHER_VERSION = 'other';

/**
 * Versiones que se ofrecen. Mientras el motor no carga (o si no carga), unas pocas conocidas.
 * @param {string[]|null} genVersions
 * @param {string|null} newestGenVersion
 */
export function versionOptions(genVersions, newestGenVersion) {
  return genVersions?.length ? gameVersionChoices(genVersions) : [gameUpTo(newestGenVersion ?? '26.60'), '1.21.132', '1.21.120'];
}

/**
 * Valor inicial del campo de versión para una versión ya guardada.
 * @param {string[]} options
 * @param {string|null} gameVersion
 * @returns {{ choice: string, custom: string }}
 */
export function versionValue(options, gameVersion) {
  const version = normalizeGameVersion(gameVersion);
  if (version && options.includes(version)) return { choice: version, custom: '' };
  return { choice: OTHER_VERSION, custom: version ?? '' };
}

/**
 * Con qué empieza el formulario de agregar: los datos del mundo que se corrige (`from`), lo que se
 * dejó escrito (`draft`) o vacío, con la última plataforma usada.
 * @param {string[]} options
 * @param {{ from?: { platform: string, name: string, seed: string, gameVersion: string|null }|null, draft?: object|null, lastPlatform?: string|null }} [sources]
 * @returns {{ platform: string|null, name: string, seed: string, version: { choice: string, custom: string } }}
 */
export function startValues(options, { from = null, draft = null, lastPlatform = null } = {}) {
  if (from) return { platform: from.platform, name: from.name, seed: from.seed, version: versionValue(options, from.gameVersion) };
  return { platform: lastPlatform, name: '', seed: '', version: { choice: options[0], custom: '' }, ...draft };
}

/** Versión elegida o escrita (ver parseGameVersion). */
export function readVersion({ choice, custom }) {
  return parseGameVersion(choice === OTHER_VERSION ? custom : choice);
}

/**
 * Con qué generación se va a calcular el mapa, o null si todavía no se sabe.
 * @param {string[]|null} genVersions
 * @param {{ choice: string, custom: string }} value
 */
export function generationNote(genVersions, value) {
  const read = readVersion(value);
  if (!genVersions?.length || !read.ok) return null;
  const gen = genForGame(genVersions, read.version);
  if (!gen) return null;
  if (!read.version) return t('Sin la versión, el mapa se calculará con la generación más nueva que conoce la app ({gen}).', { gen });
  if (compareVersions(read.version, gen) > 0 && compareVersions(read.version, gameUpTo(gen)) <= 0) {
    return t('El mapa se calculará con la generación {gen}, que también sirve para la {version}.', { gen, version: read.version });
  }
  const isNewest = gen === genVersions[genVersions.length - 1] && compareVersions(read.version, gen) > 0;
  return isNewest
    ? t('El mapa se calculará con la generación {gen}, la más nueva que conoce la app.', { gen })
    : t('El mapa se calculará con la generación {gen}.', { gen });
}

/** Campos del formulario de agregar, en el orden en que se ven: el foco va al primero con error. */
export const ADD_FIELDS = /** @type {const} */ (['platform', 'name', 'seed', 'version']);

/**
 * Revisa el formulario de agregar.
 * @param {{ platform: string|null, name: string, seed: string, version: { choice: string, custom: string } }} values
 * @param {{ wrongSeed?: string|null }} [options]  wrongSeed: la semilla que se está corrigiendo; repetirla es un error
 * @returns {{ errors: Record<string, string>, input: { name: string, seed: string, platform: string, gameVersion: string|null }|null }}
 */
export function readAddForm({ platform, name, seed, version }, { wrongSeed = null } = {}) {
  const errors = /** @type {Record<string, string>} */ ({});
  const n = parseWorldName(name);
  const s = parseSeedInput(seed);
  const v = readVersion(version);
  if (!PLATFORMS.includes(platform)) errors.platform = t('Elige dónde juegas.');
  if (!n.ok) errors.name = n.error;
  if (!s.ok) errors.seed = s.error;
  else if (wrongSeed != null && s.seed === wrongSeed) errors.seed = t('Es la misma semilla que ya tenía. Escribe la correcta.');
  if (!v.ok) errors.version = v.error;
  if (Object.keys(errors).length) return { errors, input: null };
  return { errors, input: { name: n.name, seed: s.seed, platform, gameVersion: v.version } };
}

/**
 * Revisa el formulario de editar y arma solo lo que cambió. `platform` y `version` pueden no venir
 * (en un mundo de esta PC los da el juego); si está hecho a mano lo decide siempre el usuario.
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @param {{ name: string, isCustomMap?: boolean, platform?: string, version?: { choice: string, custom: string } }} values
 * @returns {{ errors: Record<string, string>, patch: { name?: string, isCustomMap?: boolean, platform?: string, gameVersion?: string|null }|null }}
 */
export function readEditForm(world, { name, isCustomMap, platform, version }) {
  const errors = /** @type {Record<string, string>} */ ({});
  const patch = /** @type {{ name?: string, isCustomMap?: boolean, platform?: string, gameVersion?: string|null }} */ ({});
  const n = parseWorldName(name);
  if (!n.ok) errors.name = n.error;
  else if (n.name !== world.name) patch.name = n.name;
  if (isCustomMap !== undefined && isCustomMap !== Boolean(world.isCustomMap)) patch.isCustomMap = isCustomMap;
  if (platform !== undefined && platform !== world.platform) patch.platform = platform;
  if (version !== undefined) {
    const v = readVersion(version);
    if (!v.ok) errors.version = v.error;
    else if (v.version !== normalizeGameVersion(world.gameVersion)) patch.gameVersion = v.version;
  }
  return { errors, patch: Object.keys(errors).length ? null : patch };
}
