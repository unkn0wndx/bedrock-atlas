// Las imágenes fijas (miniaturas, el pedazo de Inicio, la foto) cuando el mundo tiene mapa real.
// Qué pedazo sale en cada una está en image-areas.mjs; aquí se juntan sus cuadros y se le piden al
// worker de imágenes.

import { atlas } from '../api/atlas.js';
import { seedAreaUnder } from './image-areas.mjs';
import { readRealTile, realMapIndex } from './real-index.js';
import { fillHoles, hasHoles, levelOf, realTilesIn } from './real-tiles.mjs';

/**
 * El mapa real con el que se dibuja un mundo en una dimensión, o null si toca el de la semilla: no
 * tiene, se eligió otro estilo, no trae esa dimensión o sus datos no están en este dispositivo.
 * @param {{ realMap?: import('../../../core/api/contract.mjs').WorldRealMap|null }} world
 * @param {string} dim
 * @param {{ anyStyle?: boolean }} [options]  anyStyle: aunque en el mapa se haya elegido otro estilo
 * @returns {Promise<import('./real-tiles.mjs').RealView|null>}
 */
export async function realViewOf(world, dim, { anyStyle = false } = {}) {
  if (!world.realMap || dim === 'nether') return null;
  try {
    const [index, settings] = await Promise.all([realMapIndex(world.realMap.id), anyStyle ? null : atlas.settings.get()]);
    return index?.dims[dim] && settings?.showRealMap !== false ? { index, dim } : null;
  } catch {
    return null; // una imagen con el mapa de la semilla es mejor que ninguna
  }
}

/**
 * Pinta un área como se ve en el mapa: con el mapa real si lo hay (`real`, de realViewOf) y, donde no
 * hay nada guardado, con la semilla. En un mundo hecho a mano eso queda transparente.
 * @param {import('./engine-client.mjs').EngineClient} client
 * @param {{ seed: string, genVersion: string, isCustomMap?: boolean }} world
 * @param {string} dim
 * @param {import('./real-tiles.mjs').RealView|null} real
 * @param {import('./image-areas.mjs').ImageArea} area
 * @param {number} [priority]
 * @returns {Promise<{ pixels: Uint8ClampedArray, width: number, height: number }>}
 */
export async function paintMap(client, world, dim, real, area, priority = 0) {
  const paintSeed = (seedArea) => client.call('image', { world: { seed: world.seed, genVersion: world.genVersion }, dim, ...seedArea }, { priority });
  if (!real) return paintSeed(area);
  const image = await paintReal(client, real, area, priority);
  if (world.isCustomMap || !hasHoles(image.pixels)) return image;
  const under = seedAreaUnder(area);
  fillHoles(image.pixels, area, (await paintSeed(under)).pixels, under);
  return image;
}

function paintReal(client, real, area, priority) {
  const { index, dim } = real;
  const level = levelOf(area.scale);
  const rect = { x0: area.x0, z0: area.z0, x1: area.x0 + area.width * area.scale, z1: area.z0 + area.height * area.scale };
  const load = async () => {
    const tiles = await Promise.all(realTilesIn(real, level, rect).map(async ({ tx, tz }) => ({ level, tx, tz, bytes: await readRealTile(index.id, { dim, level, tx, tz }) })));
    return { tiles: tiles.filter((tile) => tile.bytes) };
  };
  const map = { id: index.id, surfaces: index.surfaces, biomes: index.biomes };
  return client.call('realImage', { map, dim, area }, { priority, load });
}
