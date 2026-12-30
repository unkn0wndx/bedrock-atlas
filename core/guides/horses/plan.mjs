// Las cuentas de la guía de caballos: qué cría sale, cuántas hacen falta, qué tan bueno es un caballo
// por lo que se mide jugando y lo que se recuerda. Lógica pura. Fuentes: docs/guides/horses.md.

import { inVersion } from '../version.mjs';
import { COLORS, MARKS, NEW_BREEDING, RANDOM_CHANCE, STATS, colorById, kinById, markById } from './data.mjs';

/** @typedef {import('./data.mjs').ColorId} ColorId  @typedef {import('./data.mjs').MarkId} MarkId  @typedef {import('./data.mjs').StatId} StatId */
/** @typedef {{ color: ColorId, mark: MarkId }} Look */

/** ¿Las crías pueden salir de otro color y mejores que sus padres? */
export const newBreeding = (version) => inVersion({ since: NEW_BREEDING }, version);

// ---------- color y manchas ----------

/** Lo que sale de una de las dos cosas: a medias entre los padres o, a veces, cualquiera al azar. */
function inherit(ids, a, b, random) {
  return new Map(ids.map((id) => [id, (1 - random) * (((a === id) + (b === id)) / 2) + random / ids.length]));
}

/** @returns {Map<ColorId, number>} la probabilidad de cada color; suman 1 */
export const colorOdds = (a, b, version) => inherit(COLORS().map((c) => c.id), a, b, newBreeding(version) ? RANDOM_CHANCE.color : 0);
/** @returns {Map<MarkId, number>} */
export const markOdds = (a, b, version) => inherit(MARKS().map((m) => m.id), a, b, newBreeding(version) ? RANDOM_CHANCE.mark : 0);

/**
 * Cómo puede salir la cría, de lo más probable a lo menos. El color y las manchas se sortean aparte.
 * @param {Look} a
 * @param {Look} b
 * @returns {{ color: ColorId, mark: MarkId, chance: number }[]}  solo lo que puede salir
 */
export function foalLooks(a, b, version) {
  const marks = [...markOdds(a.mark, b.mark, version)];
  return [...colorOdds(a.color, b.color, version)]
    .flatMap(([color, pc]) => marks.map(([mark, pm]) => ({ color, mark, chance: pc * pm })))
    .filter((x) => x.chance > 0)
    .sort((x, y) => y.chance - x.chance);
}

/**
 * Lo que sale de copiar a los padres, y todo lo demás junto.
 * @returns {{ looks: ReturnType<typeof foalLooks>, rest: number }}
 */
export function likelyFoals(a, b, version) {
  const from = (x) => (x.color === a.color || x.color === b.color) && (x.mark === a.mark || x.mark === b.mark);
  const looks = foalLooks(a, b, version).filter(from);
  return { looks, rest: Math.max(0, 1 - looks.reduce((sum, x) => sum + x.chance, 0)) };
}

/**
 * La probabilidad de una cría en especial.
 * @param {{ color: ColorId|null, mark: MarkId|null }} want  null: cualquiera
 */
export function wantChance(want, a, b, version) {
  return (want.color ? colorOdds(a.color, b.color, version).get(want.color) : 1) * (want.mark ? markOdds(a.mark, b.mark, version).get(want.mark) : 1);
}

/** Cuántas crías para que salga con esa seguridad (0.5: la mitad de las veces). Infinity si no puede salir. */
export function foalsFor(chance, sure) {
  if (chance <= 0) return Infinity;
  if (chance >= sure) return 1;
  return Math.ceil(Math.log(1 - sure) / Math.log(1 - chance) - 1e-9);
}

// ---------- corazones, velocidad y salto ----------

/** Lo que camina en un segundo por cada unidad de velocidad que guarda el juego. */
const BLOCKS_PER_SECOND = 43.17;
/** El largo de la pista para medir. */
export const TRACK_BLOCKS = 100;

export const heartsOf = (health) => health / 2;
export const speedOf = (movement) => movement * BLOCKS_PER_SECOND;
export const trackSeconds = (movement) => TRACK_BLOCKS / speedOf(movement);

/** Bloques que sube con esa fuerza: cada tic pierde 0.08 y lo que queda se frena un 2 %. */
export function jumpBlocks(strength) {
  let height = 0;
  for (let v = strength; v > 0; v = (v - 0.08) * 0.98) height += v;
  return height;
}

/** La fuerza que hace falta para subir esos bloques. */
export function strengthFor(blocks) {
  let low = 0;
  let high = 2;
  for (let i = 0; i < 40; i++) {
    const mid = (low + high) / 2;
    if (jumpBlocks(mid) < blocks) low = mid;
    else high = mid;
  }
  return high;
}

/**
 * Lo que se anota de un caballo, como se ve jugando: `hearts`, los segundos que tarda en 100 bloques y
 * la pared más alta que salta. `best`: hacia dónde es mejor.
 * @type {Record<StatId, { min: number, max: number, step: number, usual: number, best: 'high'|'low', inside: (seen: number) => number }>}
 */
export const MEASURES = Object.freeze({
  health: { min: 7.5, max: 15, step: 0.5, usual: 11, best: 'high', inside: (hearts) => hearts * 2 },
  speed: { min: 6.9, max: 20.6, step: 0.1, usual: 10.3, best: 'low', inside: (seconds) => TRACK_BLOCKS / seconds / BLOCKS_PER_SECOND },
  jump: { min: 1, max: 5.5, step: 0.5, usual: 3, best: 'high', inside: strengthFor },
});
export const STAT_IDS = Object.freeze(Object.keys(MEASURES));

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
/** Lo que mide, como lo guarda el juego, sin salirse de lo posible. */
const inside = (stat, seen) => clamp(MEASURES[stat].inside(seen), STATS[stat].min, STATS[stat].max);

/** Qué tan bueno es: 0 el peor caballo posible, 1 el mejor. */
export function quality(stat, seen) {
  const { min, max } = STATS[stat];
  return (inside(stat, seen) - min) / (max - min);
}

/** La probabilidad de que el promedio de tres números al azar entre 0 y 1 no pase de `x`. */
function averageOfThree(x) {
  const s = clamp(x, 0, 1) * 3;
  if (s <= 1) return s ** 3 / 6;
  if (s <= 2) return (-2 * s ** 3 + 9 * s ** 2 - 9 * s + 3) / 6;
  return 1 - (3 - s) ** 3 / 6;
}

/** Cuánto se puede alejar la cría aunque sus padres sean iguales, como parte de todo el rango. */
const SPREAD = 0.3;

/**
 * Cómo puede salir la cría en una de las tres cosas, de 0 a 1 como quality(). Es la cuenta que se conoce
 * de Java: Bedrock dice que se centra en los padres, pero no publica sus números.
 * @returns {{ usual: number, from: number, to: number, better: number }}
 *   usual: el promedio de los padres; from y to: lo menos y lo más que puede salir; better: la
 *   probabilidad de que salga mejor que los dos
 */
export function foalQuality(stat, seenA, seenB) {
  const a = quality(stat, seenA);
  const b = quality(stat, seenB);
  const usual = (a + b) / 2;
  const spread = Math.abs(a - b) + SPREAD;
  const top = Math.max(a, b);
  // Lo que se pasa del máximo se le resta: arriba de `top` queda lo que cae entre él y su reflejo.
  const under = (q) => averageOfThree((q - usual) / spread + 0.5);
  return {
    usual,
    from: clamp(usual - spread / 2, 0, 1),
    to: clamp(usual + spread / 2, 0, 1),
    better: Math.max(0, under(2 - top) - under(top)),
  };
}

/** De 0 a 1 otra vez a lo que se ve jugando: corazones, segundos en 100 bloques o bloques de alto. */
export function seenFor(stat, q) {
  const { min, max } = STATS[stat];
  const value = min + clamp(q, 0, 1) * (max - min);
  return stat === 'health' ? heartsOf(value) : stat === 'speed' ? trackSeconds(value) : jumpBlocks(value);
}

// ---------- lo que se recuerda ----------

export const VIEWS = Object.freeze(['cross', 'stats', 'care', 'kin']);

const DEFAULT_LOOKS = Object.freeze({ a: { color: 'chestnut', mark: 'white' }, b: { color: 'black', mark: 'white_dots' } });

function cleanHorse(saved, look) {
  const s = saved && typeof saved === 'object' ? saved : {};
  const out = { color: colorById(s.color)?.id ?? look.color, mark: markById(s.mark)?.id ?? look.mark };
  for (const id of STAT_IDS) {
    const { min, max, usual } = MEASURES[id];
    out[id] = Number.isFinite(s[id]) && s[id] >= min && s[id] <= max ? s[id] : usual;
  }
  return out;
}

/**
 * Lo guardado, sin lo que ya no existe o está dañado.
 * @param {unknown} saved
 */
export function cleanHorses(saved) {
  const s = saved && typeof saved === 'object' ? saved : {};
  return {
    view: VIEWS.includes(s.view) ? s.view : 'cross',
    a: cleanHorse(s.a, DEFAULT_LOOKS.a),
    b: cleanHorse(s.b, DEFAULT_LOOKS.b),
    want: { color: colorById(s.want?.color)?.id ?? null, mark: markById(s.want?.mark)?.id ?? null },
  };
}

/** Con lo que se abre: `{ view }`, `{ color }` (el de la cría que se busca) o `{ kin }`. */
export function openHorses(state, params) {
  if (colorById(params?.color)) return { ...state, view: 'cross', want: { color: params.color, mark: null } };
  if (kinById(params?.kin)) return { ...state, view: 'kin' };
  return VIEWS.includes(params?.view) ? { ...state, view: params.view } : state;
}
