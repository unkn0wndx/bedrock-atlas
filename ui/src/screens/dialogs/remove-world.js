// Qué se pierde al borrar un mundo. Sin DOM.

import { DIMENSIONS } from '../../../../core/api/contract.mjs';

/** Una marca con algo del usuario. Las "sin revisar" y sin nota no guardan nada (quedan al deshacer un estado). */
const isAnnotated = (mark) => mark.status !== 'unchecked' || !!mark.note || mark.realX != null || mark.realY != null || mark.realZ != null;

/**
 * Cuenta lo anotado en un mundo, para countsInWords().
 * @param {typeof import('../../api/atlas.js').atlas} atlas  solo usa marks.list y snapshots.list
 * @param {import('../../../../core/api/contract.mjs').World} world
 * @returns {Promise<{ marks: number, markers: number, snapshots: number }>}
 */
export async function countContents(atlas, world) {
  const [snapshots, ...byDim] = await Promise.all([atlas.snapshots.list(world.id), ...DIMENSIONS.map((dim) => atlas.marks.list(world.id, dim))]);
  return { marks: byDim.flat().filter(isAnnotated).length, markers: world.stats?.markers ?? 0, snapshots: snapshots.length };
}
