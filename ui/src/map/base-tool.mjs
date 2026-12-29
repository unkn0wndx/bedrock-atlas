// "Dónde hacer mi base" en el mapa: qué se puede pedir cerca, qué estructuras cuentan según tus
// marcas, los lugares que encontró base-search.mjs, lo que se dibuja y los textos. Funciones puras
// (base-tool.test.mjs).
//
// Con las estructuras mandan tus marcas, igual que en "Lo más cercano" (AGENTS.md, regla 5): "No
// existe" no cuenta, la que corregiste cuenta donde está de verdad y una huérfana solo si la viste.
// Lo que el mapa solo aproxima se dice en su renglón: puede no existir.

import { planTravel } from '../../../core/tools/index.mjs';
import { BIOMES, SURFACE_Y, biomeLabel, biomeSearchY, biomesFor } from './biomes.mjs';
import { ME_ID, SPAWN_ID, sameTarget } from './map-tools.mjs';
import { toItem } from './marks.mjs';
import { formatBlocks } from './measure.mjs';
import { nearestOptions, targetLabel, travelText } from './nearest-tool.mjs';
import { isSlowType } from './structure-density.mjs';
import { toward } from './tool-text.js';
import { isUnreliable } from './type-filter.mjs';
import { listAnd, perLanguage, t, tn } from '../../../core/i18n/index.mjs';

/**
 * @typedef {import('./map-tools.mjs').BaseTool} BaseTool
 * @typedef {import('./map-tools.mjs').NearestTarget} NearestTarget
 * @typedef {import('./base-search.mjs').BaseSearch} BaseSearch
 *
 * @typedef {object} BaseThing  algo de lo que pediste, visto desde un lugar
 * @property {NearestTarget} target
 * @property {number} x
 * @property {number} z
 * @property {import('../../../core/tools/travel.mjs').Travel} travel  desde el lugar
 * @property {boolean} met        queda tan cerca como pediste
 * @property {import('./marks.mjs').StructureItem} [item]  la estructura
 * @property {boolean} [maybe]    el mapa solo la aproxima y todavía no la viste
 *
 * @typedef {object} BasePlace
 * @property {number} x
 * @property {number} z
 * @property {string} biome       en qué bioma queda
 * @property {import('../../../core/tools/travel.mjs').Travel} travel  desde el punto de partida
 * @property {(BaseThing|null)[]} things  en el orden pedido; null si no hay en lo que se buscó
 *
 * @typedef {object} BaseResult
 * @property {BasePlace[]} places
 * @property {number} at
 * @property {BasePlace|null} place
 * @property {boolean} complete   los lugares cumplen todo
 * @property {NearestTarget[]} absent  lo que no hay en todo lo que se buscó
 * @property {number} reach
 * @property {number} limit
 * @property {boolean} done
 * @property {number} unknown     de cuántas no se sabe qué hay adentro, si se pidió algo de adentro
 */

/** "Mar": cualquier océano. No es un bioma del motor: solo existe en esta herramienta. */
export const SEA = 'any_ocean';
/** Qué tan cerca se puede pedir, en bloques. Caminando son como 1, 2 y 4 minutos. */
export const NEAR_CHOICES = Object.freeze([250, 500, 1000]);

/** Que existan depende de la altura del terreno, que el motor solo aproxima (AGENTS.md). */
export const TERRAIN_TYPES = Object.freeze(['desert_pyramid', 'jungle_pyramid', 'mansion']);

const structure = (id) => ({ kind: /** @type {const} */ ('structure'), id });
const biome = (id) => ({ kind: /** @type {const} */ ('biome'), id });

/** Combinaciones listas para empezar con un toque. */
export const BASE_IDEAS = perLanguage(() => Object.freeze([
  { id: 'village-sea', label: t('Aldea junto al mar'), wishes: [structure('village'), biome(SEA)] },
  { id: 'village-cherry', label: t('Aldea entre cerezos'), wishes: [structure('village'), biome('cherry_grove')] },
  { id: 'village-snow', label: t('Aldea en la nieve'), wishes: [structure('village'), biome('snowy_plains')] },
  { id: 'trials', label: t('Aldea y cámaras de desafío'), wishes: [structure('village'), structure('trial_chambers')] },
  { id: 'everything', label: t('Aldea, cerezos, mar y cámaras'), wishes: [structure('village'), biome('cherry_grove'), biome(SEA), structure('trial_chambers')] },
]));

/** De cuántos cuadros de ancho es un "mar": 160 bloques. Con menos es una laguna. */
const SEA_CELLS = 5;

/** Nombre de algo que se pide. */
export function wishLabel(target) {
  return target.kind === 'biome' && target.id === SEA ? t('Mar') : targetLabel(target);
}

/** Los océanos que hay en esa generación. */
export const seasOf = (genVersion) => biomesFor('overworld', genVersion).filter((id) => id.endsWith('ocean'));

/**
 * Lo que se puede pedir: lo mismo que en "Lo más cercano", menos los tipos lentos, y "Mar".
 * @param {Parameters<typeof nearestOptions>[0]} map
 * @returns {import('./nearest-tool.mjs').NearestOption[]}
 */
export function baseOptions(map) {
  const options = nearestOptions({ ...map, types: map.types.filter((type) => !isSlowType(type)) });
  const sea = { ...biome(SEA), label: wishLabel(biome(SEA)), others: `${t('mar')} ${biomeLabel('ocean')}` };
  const firstBiome = options.findIndex((o) => o.kind === 'biome');
  return firstBiome < 0 ? options : [...options.slice(0, firstBiome), sea, ...options.slice(firstBiome)];
}

/** Las combinaciones que se pueden buscar en este mundo. */
export function baseIdeas(options) {
  return BASE_IDEAS().filter((idea) => idea.wishes.every((w) => options.some((o) => sameTarget(o, w))));
}

/**
 * Desde dónde busca al abrirse: "Tú", si dijiste que estás en la superficie; si no, el spawn, y
 * mientras no se sepa, el centro del mapa.
 * @param {import('./map-tools.mjs').Place|null} me
 * @param {{ x: number, z: number }|null} spawn
 * @param {{ x: number, z: number }} center
 */
export function baseStart(me, spawn, center) {
  if (me?.dim === 'overworld') return { origin: { x: me.x, z: me.z }, originId: ME_ID };
  return spawn ? { origin: { x: spawn.x, z: spawn.z }, originId: SPAWN_ID } : { origin: center, originId: 'center' };
}

/** Qué cambian tus marcas de lo que predice el motor (BaseRequest.fixes). */
function fixesOf(types, { marks, orphanKeys }) {
  const fixes = Object.fromEntries(types.map((type) => [type, { skip: [], add: [] }]));
  for (const [key, m] of marks) {
    const fix = fixes[m.type];
    if (!fix) continue;
    const orphan = orphanKeys.has(key);
    const item = toItem(m.type, m.predX, m.predZ, m, orphan);
    // Una que ocultaste sigue ahí: cuenta igual. Pero ocultar una huérfana no dice que la hayas visto.
    const seen = item.added || item.moved || (orphan && m.status !== 'unchecked' && m.status !== 'hidden');
    if (m.status !== 'missing' && !seen) continue;
    fix.skip.push(key);
    if (m.status !== 'missing') fix.add.push({ key, x: item.x, z: item.z });
  }
  for (const { skip, add } of Object.values(fixes)) {
    skip.sort();
    add.sort((a, b) => (a.key < b.key ? -1 : 1));
  }
  return fixes;
}

/**
 * Lo que hay que buscar, o null si falta elegir algo.
 * @param {BaseTool} tool
 * @param {{ world: { seed: string, genVersion: string }, dim: string, marks: Map<string, any>, orphanKeys: Set<string> }} ctx
 * @returns {import('./base-search.mjs').BaseRequest|null}
 */
export function baseRequest(tool, { world, dim, marks, orphanKeys }) {
  if (!tool.wishes.length || !tool.origin || !world || dim !== 'overworld') return null;
  const wishes = tool.wishes.map((w) => {
    if (w.kind === 'structure') return w;
    return w.id === SEA ? { ...w, biomes: seasOf(world.genVersion), y: SURFACE_Y, wide: SEA_CELLS } : { ...w, biomes: [w.id], y: biomeSearchY(w.id) };
  });
  const types = tool.wishes.filter((w) => w.kind === 'structure').map((w) => w.id);
  return { world, dim, origin: tool.origin, near: tool.near, wishes, fixes: fixesOf(types, { marks, orphanKeys }) };
}

/** ¿El mapa solo aproxima esta estructura y todavía no dices que existe? */
function mayNotExist(item) {
  return (TERRAIN_TYPES.includes(item.type) || isUnreliable(item.type)) && ['unchecked', 'hidden'].includes(item.status) && !item.moved && !item.added;
}

function toThing(near, target, place, { marks, orphanKeys }) {
  if (!near) return null;
  const thing = { target, x: near.x, z: near.z, travel: planTravel(place, near), met: near.met };
  if (!near.key) return thing;
  const [type, predX, predZ] = near.key.split('|');
  const item = toItem(type, Number(predX), Number(predZ), marks.get(near.key), orphanKeys.has(near.key));
  return { ...thing, item, maybe: mayNotExist(item) };
}

/**
 * @param {BaseTool} tool
 * @param {{ search: BaseSearch|null, marks: Map<string, any>, orphanKeys: Set<string> }} ctx
 * @returns {BaseResult|null}  null si todavía no hay nada que buscar
 */
export function baseResult(tool, { search, marks, orphanKeys }) {
  if (!tool.wishes.length || !tool.origin || !search) return null;
  const places = search.spots.map((s) => ({
    x: s.x,
    z: s.z,
    biome: s.biome,
    travel: planTravel(tool.origin, s),
    things: s.near.map((q, i) => toThing(q, tool.wishes[i], s, { marks, orphanKeys })),
  }));
  const at = Math.max(0, Math.min(tool.at, places.length - 1));
  return {
    places,
    at,
    place: places[at] ?? null,
    complete: search.complete,
    absent: search.absent.map((i) => tool.wishes[i]),
    reach: search.reach,
    limit: search.limit,
    done: search.done,
    unknown: search.unknown,
  };
}

/** ¿Hay que ver otro anillo? */
export function baseWantsMore(_tool, { search }) {
  return Boolean(search) && !search.done;
}

/** Lo que un lugar no cumple. */
export function lacking(place, wishes) {
  return wishes.filter((_, i) => !place.things[i]?.met);
}

/** Qué tan bueno es un lugar, en una frase. */
export function placeVerdict(tool, r) {
  if (r.complete) return t('Todo queda a {distance} o menos.', { distance: formatBlocks(tool.near) });
  const names = listAnd(lacking(r.place, tool.wishes).map(wishLabel));
  return t('Ningún lugar cumple todo. Este es de los que más se acercan; le falta: {names}.', { names });
}

/** Cuando no hay ningún lugar que enseñar. */
export function noPlaceText(r) {
  const limit = formatBlocks(r.limit);
  if (!r.absent.length) return t('No hay tierra donde construir a menos de {limit}.', { limit });
  return t('No hay a menos de {limit}: {names}.', { limit, names: listAnd(r.absent.map(wishLabel)) });
}

/** Un renglón de lo que hay cerca: "A 320 bloques hacia el norte". */
export function thingText(thing, r) {
  return thing ? travelText(thing.travel) : t('No hay a menos de {limit}', { limit: formatBlocks(r.limit) });
}

/**
 * Lo que conviene saber antes de ir.
 * @param {BasePlace|null} place
 * @param {number} [unknown]  BaseResult.unknown
 * @returns {string[]}
 */
export function baseNotes(place, unknown = 0) {
  const notes = unknown ? [tn(unknown, 'De {n} no se sabe qué hay adentro: no se cuenta.', 'De {n} no se sabe qué hay adentro: no se cuentan.')] : [];
  if (!place) return notes;
  if (place.things.some((x) => x?.maybe)) {
    notes.push(t('«Puede no existir»: depende del terreno, que el mapa solo aproxima. Si llegas y no está, márcala como «No existe» y se busca otro lugar.'));
  }
  for (const x of place.things) {
    if (x?.target.want) notes.push(t('{name}: sale del cálculo, no de tu partida.', { name: wishLabel(x.target) }));
    if (x?.target.kind !== 'biome') continue;
    if (x.target.id === SEA) notes.push(t('«Mar» es el que tiene 160 bloques de ancho o más: las lagunas no cuentan.'));
    const b = BIOMES()[x.target.id];
    if (b?.caveY !== undefined) notes.push(t('{biome}: está bajo tierra. Se busca en Y {y}.', { biome: biomeLabel(x.target.id), y: b.caveY }));
    if (b?.note) notes.push(b.note);
  }
  notes.push(t('Las distancias son en línea recta, sin contar la altura. La app no sabe si el terreno es plano: míralo antes de construir.'));
  return notes;
}

/** Texto para "Copiar coordenadas". */
export function baseCopyText(place) {
  return `${place.x} ~ ${place.z}`;
}

/** El marcador que guarda un lugar, con lo que tiene cerca en la nota. */
export function baseMarker(place) {
  const near = place.things.filter(Boolean).map((x) => [wishLabel(x.target), travelText(x.travel), ...(x.maybe ? [t('Puede no existir')] : [])].join(' · '));
  return { dim: 'overworld', category: 'base', name: t('Lugar para mi base'), x: place.x, y: null, z: place.z, note: near.join('\n').replaceAll('\u00a0', ' ') };
}

/**
 * Figuras para ToolLayer.jsx: el lugar que se ve con una línea a cada cosa, y los demás con su
 * número. `step` es el lugar al que lleva tocar uno (use-map-tool.js).
 * @param {BaseTool} tool
 * @param {BaseResult|null} r
 */
export function baseShapes(tool, r) {
  if (!tool.origin || !tool.wishes.length) return [];
  const origin = { kind: 'point', id: 'origin', ...tool.origin, variant: 'origin', label: t('Desde') };
  if (!r?.place) return [origin];
  const here = { x: r.place.x, z: r.place.z };
  const things = r.place.things.map((x, i) => ({ x, i })).filter(({ x }) => x);
  return [
    ...things
      .filter(({ x }) => x.travel.distance)
      .map(({ x, i }) => ({ kind: 'line', id: `way-${i}`, from: here, to: { x: x.x, z: x.z }, variant: x.met ? 'guide' : 'link-maybe', label: formatBlocks(x.travel.distance) })),
    ...things.map(({ x, i }) => ({ kind: 'point', id: `thing-${i}`, x: x.x, z: x.z, variant: x.item ? 'hit' : 'target', label: wishLabel(x.target) })),
    ...r.places.flatMap((p, i) => (i === r.at ? [] : [{ kind: 'point', id: `place-${i}`, x: p.x, z: p.z, variant: 'place', text: String(i + 1), step: i }])),
    origin,
    // Al final, para que nada la tape.
    { kind: 'point', id: 'base', ...here, variant: 'base', label: t('Lugar {n}', { n: r.at + 1 }) },
  ];
}

/** El lugar y lo que tiene cerca. Lo que quedó muy lejos no aleja el mapa. */
export function baseFocus(tool, r) {
  if (!r?.place) return null;
  const { x, z, things } = r.place;
  const close = things.filter((q) => q && q.travel.distance <= 2 * tool.near);
  // El reflejo de cada punto deja el lugar en medio.
  const points = [{ x, z }, ...close.flatMap((q) => [{ x: q.x, z: q.z }, { x: 2 * x - q.x, z: 2 * z - q.z }])];
  return { key: `${x},${z}|${tool.near}|${tool.wishes.map((w) => w.want ?? w.id).join()}`, points: points.length > 1 ? points : [points[0], points[0]], minBpp: 0.5, maxBpp: 8 };
}

/** Resumen corto para el panel de abajo del teléfono. */
export function baseSummary(tool, r) {
  if (tool.waiting === 'origin') return t('Dónde hacer mi base: toca el punto de partida');
  if (!tool.wishes.length) return t('Dónde hacer mi base: elige qué quieres cerca');
  if (!tool.origin) return t('Dónde hacer mi base: elige desde dónde buscar');
  if (r?.place) {
    const values = { n: r.at + 1, total: r.places.length };
    if (!r.place.travel.distance) return t('Lugar {n} de {total}: justo en ese punto', values);
    return t('Lugar {n} de {total}: a {distance} {toward}', { ...values, distance: formatBlocks(r.place.travel.distance), toward: toward(r.place.travel.direction) });
  }
  return r?.done ? t('Dónde hacer mi base: ningún lugar') : t('Dónde hacer mi base: buscando…');
}

