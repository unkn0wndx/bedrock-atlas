// Los textos de la pantalla que dependen de las cuentas de core/guides/mining: comparaciones
// entre alturas, niveles y listas. Funciones puras (mining.test.mjs).

import { flatLand, rangeText } from '../../../../../core/guides/mining/advice.mjs';
import { aboveLava, bestHeights, hasOldHeights, levelRanges, worldShape } from '../../../../../core/guides/mining/distribution.mjs';
import { listAnd, perLanguage, t } from '../../../../../core/i18n/index.mjs';

/** Cada nivel con su palabra y cuántos cuadros llena: no depende del color. */
export const LEVELS = perLanguage(() => Object.freeze({
  best: { label: t('Excelente'), blocks: 4 },
  good: { label: t('Va bien'), blocks: 3 },
  some: { label: t('Hay algo'), blocks: 2 },
  few: { label: t('Casi nada'), blocks: 1 },
}));

/** Cuánto hay en otra altura comparado con la que se anuncia. */
export function compareAmount(ratio) {
  if (ratio >= 2) return 'double';
  if (ratio > 1.1) return 'more';
  if (ratio >= 0.9) return 'same';
  return ratio >= 0.5 ? 'less' : 'half';
}

/** Cada altura que se ofrece, según dónde es y cuánto hay. */
const SPOTS = perLanguage(() => ({
  lava: {
    same: t('Arriba de la lava: más seguro y hay casi lo mismo.'),
    less: t('Arriba de la lava: más seguro y hay un poco menos.'),
    half: t('Arriba de la lava: más seguro y hay menos de la mitad.'),
  },
  flat: {
    same: t('Si no hay cerros cerca: hay casi lo mismo.'),
    less: t('Si no hay cerros cerca: hay un poco menos.'),
    half: t('Si no hay cerros cerca: hay menos de la mitad.'),
  },
  mountain: {
    double: t('En una montaña alta: hay más del doble.'),
    more: t('En una montaña alta: hay más.'),
    same: t('En una montaña alta: hay casi lo mismo.'),
    less: t('En una montaña alta: hay un poco menos.'),
  },
  other: {
    double: t('Ahí hay más del doble.'),
    more: t('Ahí hay más.'),
    same: t('Ahí hay casi lo mismo.'),
    less: t('Ahí hay un poco menos.'),
  },
}));

/**
 * Las otras alturas que sirven: arriba de la lava, en las montañas o en terreno plano. Las que
 * tienen menos de la mitad no se ofrecen.
 * @returns {{ y: number, text: string }[]}
 */
export function otherSpots(ore, version, biome) {
  const { main, others } = bestHeights(ore, version, biome);
  if (!main) return [];
  const { sea } = worldShape(ore.dim, version);
  const out = [];
  const lava = aboveLava(ore, version, biome);
  if (lava) out.push({ y: lava.y, text: SPOTS().lava[compareAmount(lava.share)] });
  const flat = flatLand(ore, version, biome);
  if (flat) out.push({ y: flat.y, text: SPOTS().flat[compareAmount(flat.share)] });
  for (const p of others) {
    const ratio = p.amount / main.amount;
    if (ratio < 0.5) continue;
    out.push({ y: p.y, text: SPOTS()[sea !== null && p.y > sea ? 'mountain' : 'other'][compareAmount(ratio)] });
  }
  return out;
}

/** "Van bien: hierro y lapislázuli." para el lector de pantalla y para decidir de un vistazo. */
export function goodHereText(list) {
  const good = list.filter((o) => o.level === 'best' || o.level === 'good').map((o) => o.ore.noun);
  return good.length ? t('Van bien: {good}.', { good: listAnd(good) }) : t('Aquí ninguno va muy bien.');
}

/** Los que no salen a esa altura, o null si salen todos. */
export function missingText(list) {
  const none = list.filter((o) => o.level === 'none').map((o) => o.ore.noun);
  return none.length ? t('No sale: {none}.', { none: listAnd(none) }) : null;
}

/** Algo que conviene saber de esa altura, o null. */
export function heightNote(y, dim, version) {
  const { sea, lava, rockFrom } = worldShape(dim, version);
  if (dim === 'nether') return y <= lava ? t('Aquí está el mar de lava: entra por la roca, no por la orilla.') : null;
  if (y <= lava) return t('Aquí las cuevas están llenas de lava.');
  if (y > sea) return t('Aquí solo hay roca en los cerros y las montañas.');
  return y < rockFrom + 5 ? t('Muy cerca de la roca madre.') : null;
}

/** Los tramos de cada nivel, para leerlos sin el dibujo. */
export function rangeRows(ore, version, biome) {
  const ranges = levelRanges(ore, version, biome);
  return Object.entries(LEVELS())
    .map(([level, { label }]) => ({ level, label, text: ranges.filter((r) => r.level === level).map(rangeText).join(', ') }))
    .filter((r) => r.text);
}

/** Qué cambió en la 1.18, según de qué lado se esté. */
export function oldWorldText(version) {
  return hasOldHeights(version)
    ? t('En la 1.18 el mundo se hizo más hondo y todas estas alturas cambiaron.')
    : t('¿Tu mundo empezó antes de la 1.18? Lo que ya habías explorado conserva los minerales de antes: estas alturas son para zonas nuevas.');
}

/** Los renglones del dibujo: cada uno junta varias alturas, para que se vean como bloques. */
export const rowStep = ({ top, bottom }) => (top - bottom > 200 ? 4 : 2);

/** Los números de la orilla. */
export function axisTicks({ top, bottom }) {
  const every = top - bottom > 200 ? 64 : 32;
  const out = [];
  for (let y = Math.floor(top / every) * every; y >= bottom; y -= every) out.push(y);
  return out;
}
