// Los textos de la pantalla que dependen de las cuentas de core/guides/mining: comparaciones
// entre alturas, niveles y listas. Funciones puras (mining.test.mjs).

import { flatLand, rangeText } from '../../../../../core/guides/mining/advice.mjs';
import { aboveLava, bestHeights, hasOldHeights, levelRanges, worldShape } from '../../../../../core/guides/mining/distribution.mjs';

/** Cada nivel con su palabra y cuántos cuadros llena: no depende del color. */
export const LEVELS = Object.freeze({
  best: { label: 'Excelente', blocks: 4 },
  good: { label: 'Va bien', blocks: 3 },
  some: { label: 'Hay algo', blocks: 2 },
  few: { label: 'Casi nada', blocks: 1 },
});

const LIST = new Intl.ListFormat('es-MX', { type: 'conjunction' });
/** "hierro, oro y cobre". */
export const listText = (items) => LIST.format(items);

/** Cuánto hay ahí comparado con la altura que se anuncia. */
export function compareText(ratio) {
  if (ratio >= 2) return 'hay más del doble';
  if (ratio > 1.1) return 'hay más';
  if (ratio >= 0.9) return 'hay casi lo mismo';
  return ratio >= 0.5 ? 'hay un poco menos' : 'hay menos de la mitad';
}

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
  if (lava) out.push({ y: lava.y, text: `Arriba de la lava: más seguro y ${compareText(lava.share)}.` });
  const flat = flatLand(ore, version, biome);
  if (flat) out.push({ y: flat.y, text: `Si no hay cerros cerca: ${compareText(flat.share)}.` });
  for (const p of others) {
    const ratio = p.amount / main.amount;
    if (ratio < 0.5) continue;
    out.push({ y: p.y, text: sea !== null && p.y > sea ? `En una montaña alta: ${compareText(ratio)}.` : `Ahí ${compareText(ratio)}.` });
  }
  return out;
}

/** "Van bien: hierro y lapislázuli." para el lector de pantalla y para decidir de un vistazo. */
export function goodHereText(list) {
  const good = list.filter((o) => o.level === 'best' || o.level === 'good').map((o) => o.ore.noun);
  return good.length ? `Van bien: ${listText(good)}.` : 'Aquí ninguno va muy bien.';
}

/** Los que no salen a esa altura, o null si salen todos. */
export function missingText(list) {
  const none = list.filter((o) => o.level === 'none').map((o) => o.ore.noun);
  return none.length ? `No sale: ${listText(none)}.` : null;
}

/** Algo que conviene saber de esa altura, o null. */
export function heightNote(y, dim, version) {
  const { sea, lava, rockFrom } = worldShape(dim, version);
  if (dim === 'nether') return y <= lava ? 'Aquí está el mar de lava: entra por la roca, no por la orilla.' : null;
  if (y <= lava) return 'Aquí las cuevas están llenas de lava.';
  if (y > sea) return 'Aquí solo hay roca en los cerros y las montañas.';
  return y < rockFrom + 5 ? 'Muy cerca de la roca madre.' : null;
}

/** Los tramos de cada nivel, para leerlos sin el dibujo. */
export function rangeRows(ore, version, biome) {
  const ranges = levelRanges(ore, version, biome);
  return Object.entries(LEVELS)
    .map(([level, { label }]) => ({ level, label, text: ranges.filter((r) => r.level === level).map(rangeText).join(', ') }))
    .filter((r) => r.text);
}

/** Qué cambió en la 1.18, según de qué lado se esté. */
export function oldWorldText(version) {
  return hasOldHeights(version)
    ? 'En la 1.18 el mundo se hizo más hondo y todas estas alturas cambiaron.'
    : '¿Tu mundo empezó antes de la 1.18? Lo que ya habías explorado conserva los minerales de antes: estas alturas son para zonas nuevas.';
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
