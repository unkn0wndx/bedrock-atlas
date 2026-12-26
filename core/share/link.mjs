// i18n: archivo sin textos
// Enlaces para compartir un mapa (ADR 0032). Abren la versión web con la semilla, la generación y, si se
// quiere, un lugar. Todo va después de «#»: el navegador no manda esa parte al servidor, así que la semilla
// solo la conoce quien tiene el enlace. Lógica pura: sin DOM ni Node.

import { normalizeGameVersion } from '../worlds/game-version.mjs';
import { MAX_COORDINATE } from '../tools/coords.mjs';

/** Donde se publica la versión web (docs/web.md). */
export const WEB_APP_URL = 'https://unkn0wndx.github.io/bedrock-atlas/app/';

export const PLACE_NAME_MAX = 60;

const DIMS = ['overworld', 'nether', 'end'];
const MIN_SEED = -(2n ** 63n);
const MAX_SEED = 2n ** 63n - 1n;
const VERSION = /^\d{1,4}(\.\d{1,4}){1,3}$/;

/**
 * @typedef {{ dim: 'overworld'|'nether'|'end', x: number, z: number, type: string|null, name: string|null }} SharedPlace
 *   type: una estructura que el motor marca justo ahí. name: cómo se llama el lugar.
 * @typedef {{ seed: string, genVersion: string, gameVersion: string|null, place: SharedPlace|null }} SharedMap
 */

/**
 * @param {{ seed: string, genVersion: string, gameVersion?: string|null }} world
 * @param {{ dim: string, x: number, z: number, type?: string|null, name?: string|null }|null} [place]
 * @returns {string}
 */
export function shareLink(world, place = null) {
  const data = new URLSearchParams({ seed: world.seed, gen: world.genVersion });
  if (world.gameVersion) data.set('game', world.gameVersion);
  if (place) {
    data.set('dim', place.dim);
    data.set('x', String(place.x));
    data.set('z', String(place.z));
    if (place.type) data.set('type', place.type);
    else if (place.name) data.set('name', [...place.name].slice(0, PLACE_NAME_MAX).join(''));
  }
  return `${WEB_APP_URL}#${data}`;
}

const wholeNumber = (text) => (/^-?\d{1,9}$/.test(text ?? '') && Math.abs(Number(text)) <= MAX_COORDINATE ? Number(text) : null);

/** El lugar, o null si no trae uno que se entienda: con la semilla ya se puede ver el mapa. */
function readPlace(data) {
  const dim = data.get('dim');
  const x = wholeNumber(data.get('x'));
  const z = wholeNumber(data.get('z'));
  if (!DIMS.includes(dim) || x === null || z === null) return null;
  const type = data.get('type');
  // Lo escribió otra persona: sin saltos de línea ni caracteres que cambien el sentido de lo que se lee.
  const name = [...(data.get('name') ?? '').replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim()].slice(0, PLACE_NAME_MAX).join('');
  return { dim, x, z, type: /^[a-z_]{1,40}$/.test(type ?? '') ? type : null, name: name || null };
}

/**
 * Lee un enlace, o solo lo que va desde «#».
 * @param {string} text
 * @returns {SharedMap|'broken'|null}  null si no es de compartir; 'broken' si lo es, pero está cortado o cambiado
 */
export function readShareLink(text) {
  const at = String(text ?? '').indexOf('#');
  if (at < 0) return null;
  const data = new URLSearchParams(text.slice(at + 1));
  const seed = data.get('seed');
  if (seed === null) return null;
  const gen = data.get('gen') ?? '';
  if (!/^-?\d{1,19}$/.test(seed) || !VERSION.test(gen)) return 'broken';
  const value = BigInt(seed);
  if (value < MIN_SEED || value > MAX_SEED) return 'broken';
  const game = data.get('game') ?? '';
  return { seed: value.toString(), genVersion: gen, gameVersion: VERSION.test(game) ? normalizeGameVersion(game) : null, place: readPlace(data) };
}

/**
 * El mundo que ya tiene ese mismo mapa: la misma semilla con la misma generación.
 * @template {{ id: string, seed: string, genVersion: string, isCustomMap: boolean }} W
 * @param {W[]} worlds
 * @param {SharedMap} shared
 * @param {string|null} [currentId]  si hay varios, se prefiere el que está abierto
 * @returns {W|null}
 */
export function worldForShared(worlds, shared, currentId = null) {
  const same = worlds.filter((w) => w.seed === shared.seed && w.genVersion === shared.genVersion && !w.isCustomMap);
  return same.find((w) => w.id === currentId) ?? same[0] ?? null;
}
