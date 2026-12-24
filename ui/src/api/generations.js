// Generaciones (versiones del motor) que la app sabe calcular.
//
// Sin DOM ni Node: lo usan la interfaz y también la versión en memoria de la API,
// que puede correr en el proceso principal. El motor se carga solo la primera vez
// que se necesita y se comparte.

import { compareVersions, loadEngine, newestVersionFor } from '../../../engine/index.mjs';

export { compareVersions };

/** @type {Promise<any>|null} */
let enginePromise = null;

/** Carga el motor una sola vez y lo comparte. */
export function loadSharedEngine() {
  if (!enginePromise) {
    enginePromise = loadEngine();
    enginePromise.catch(() => {
      enginePromise = null; // permite reintentar si falló la carga
    });
  }
  return enginePromise;
}

/** Nombres de las generaciones que conoce el motor, de la más vieja a la más nueva. */
export async function loadGenVersions() {
  const engine = await loadSharedEngine();
  return engine.versions.map((v) => v.name);
}

/**
 * Generación con la que se calcula una versión del juego: la más nueva que no la pase.
 * La misma regla que `versionForGame()` del motor, con la lista ya cargada.
 * @param {string[]} genVersions  de la más vieja a la más nueva
 * @param {string|null|undefined} gameVersion  sin versión, se usa la más nueva
 * @returns {string|null}
 */
export function genForGame(genVersions, gameVersion) {
  if (!genVersions.length) return null;
  if (!gameVersion) return genVersions[genVersions.length - 1];
  return newestVersionFor(genVersions, gameVersion);
}

/**
 * Generación más nueva que le corresponde a un mundo, si es más nueva que la que tiene fijada.
 * Toma en cuenta la versión del juego: un mundo de 1.21.132 no "necesita" 26.60.
 * @param {{ genVersion: string, gameVersion: string|null }} world
 * @param {string[]} genVersions
 * @returns {string|null}  null si el mundo ya está al día
 */
export function newerGenFor(world, genVersions) {
  const target = genForGame(genVersions, world.gameVersion);
  if (!target) return null;
  return compareVersions(target, world.genVersion) > 0 ? target : null;
}

// La versión más nueva del juego para la que ya se comprobó una generación, si es más nueva que ella.
// 26.70: comparada con Chunkbase el 2026-12-24 (engine/UPSTREAM.md dice qué y con qué resultado).
const CHECKED_UP_TO = Object.freeze({ '26.60': '26.70' });

/**
 * Hasta qué versión del juego sirve una generación.
 * @param {string} genVersion
 * @returns {string}  la misma generación si no se comprobó con una versión más nueva
 */
export const gameUpTo = (genVersion) => CHECKED_UP_TO[genVersion] ?? genVersion;

// Versiones del juego anteriores a la numeración 26.x. Las 26.x salen del motor:
// desde ahí, la versión del juego y la generación se llaman igual, salvo las de CHECKED_UP_TO.
const LEGACY_GAME_VERSIONS = ['1.21.132', '1.21.130', '1.21.120', '1.21.110', '1.21.100', '1.21.90', '1.21.80', '1.21.70', '1.21.60', '1.21.50'];

/**
 * Versiones del juego que se ofrecen al escribir un mundo a mano, de la más nueva a la más vieja.
 * @param {string[]} genVersions
 */
export function gameVersionChoices(genVersions) {
  // El motor también conoce "Beta 1.7" y "Beta 1.8" (de Java): no son versiones de Bedrock.
  const modern = genVersions.filter((v) => /^\d/.test(v) && compareVersions(v, '26') >= 0).reverse();
  const newest = modern[0] && gameUpTo(modern[0]);
  return [...(newest && newest !== modern[0] ? [newest] : []), ...modern, ...LEGACY_GAME_VERSIONS];
}
