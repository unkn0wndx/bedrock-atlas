// Qué hay adentro de una estructura, en palabras de quien juega, y las condiciones con las que se
// puede buscar una ("Ciudad del End con barco"). Los datos los da el motor (structureDetails) y qué
// tan confiable es cada uno está en docs/decisions/0024-que-hay-adentro.md. Funciones puras
// (inside.test.mjs); lo dibuja screens/map/InsideSection.jsx.
//
// Un dato que el motor no sabe (null) se dice como "no se sabe": nunca como "no tiene" ni como 0.

import { compareVersions } from '../../../core/worlds/game-version.mjs';
import { perLanguage, t, tn } from '../../../core/i18n/index.mjs';
import { DUNGEON_NAMES } from './structure-types.mjs';

/** Los tipos de los que se sabe algo. */
export const INSIDE_TYPES = Object.freeze(['end_city', 'village', 'igloo', 'stronghold', 'fortress', 'bastion_remnant', 'dungeon']);

/** Antes de esta generación el motor no lo calcula. */
const SINCE = '1.18';
/** Los ojos que lleva el portal. */
const PORTAL_EYES = 12;
/** Con menos, casi cualquier fortaleza cumple; con más, casi ninguna. */
const MANY_EYES = 3;

/** true si con esa generación se puede saber qué hay adentro. */
export const insideKnown = (genVersion) => compareVersions(genVersion, SINCE) >= 0;

/**
 * @typedef {'ship'|'weaponsmith'|'zombie'|'basement'|'treasure'|'housing'|'hoglin_stable'|'bridge'|'eyes'|'zombies'|'skeletons'|'spiders'} WantId
 * @typedef {{ type: string, label: string, words: string, matches: (details: any) => boolean, mob?: 'zombie'|'skeleton'|'spider' }} Want
 *   words: otras palabras con las que se busca, además de las de su tipo. mob: el monstruo de su ícono
 */

/** Con qué condición se puede buscar una estructura. La llave no se traduce. @type {() => Record<WantId, Want>} */
export const WANTS = perLanguage(() => ({
  ship: { type: 'end_city', label: t('Ciudad del End con barco'), words: t('elytra élitros alas nave volar'), matches: (d) => d.ship !== null },
  weaponsmith: { type: 'village', label: t('Aldea con herrero de armas y cofre'), words: t('herrería forja'), matches: (d) => d.weaponsmiths.some((h) => h.chest) },
  zombie: { type: 'village', label: t('Aldea de zombis'), words: t('zombi abandonada infectada'), matches: (d) => d.zombie },
  basement: { type: 'igloo', label: t('Iglú con sótano'), words: t('laboratorio curar escotilla'), matches: (d) => d.basement },
  treasure: { type: 'bastion_remnant', label: t('Bastión del tesoro'), words: t('sala tesoro netherita'), matches: (d) => d.kind === 'treasure' },
  housing: { type: 'bastion_remnant', label: t('Bastión de viviendas'), words: t('casas piglins'), matches: (d) => d.kind === 'housing' },
  hoglin_stable: { type: 'bastion_remnant', label: t('Bastión con establos de hoglins'), words: t('establo'), matches: (d) => d.kind === 'hoglin_stable' },
  bridge: { type: 'bastion_remnant', label: t('Bastión con puente'), words: t('entrada'), matches: (d) => d.kind === 'bridge' },
  eyes: {
    type: 'stronghold',
    label: t('Fortaleza con {n} ojos puestos o más', { n: MANY_EYES }),
    words: t('portal end ojos de ender'),
    matches: (d) => d.eyes !== null && d.eyes >= MANY_EYES,
  },
  zombies: { type: 'dungeon', mob: 'zombie', label: DUNGEON_NAMES().zombie, words: t('generador zombi granja experiencia'), matches: (d) => d.mob === 'zombie' },
  skeletons: { type: 'dungeon', mob: 'skeleton', label: DUNGEON_NAMES().skeleton, words: t('generador esqueleto granja huesos flechas'), matches: (d) => d.mob === 'skeleton' },
  spiders: { type: 'dungeon', mob: 'spider', label: DUNGEON_NAMES().spider, words: t('generador araña granja hilo'), matches: (d) => d.mob === 'spider' },
}));

/** Las condiciones de un tipo de estructura, en su orden. */
export function wantsOf(type) {
  return Object.entries(WANTS()).filter(([, w]) => w.type === type).map(([id, w]) => ({ id, ...w }));
}

/** ¿Cumple la condición? null si no se sabe: eso no es un "no". */
export function fitsWant(want, details) {
  if (!details || (want === 'eyes' && details.eyes === null)) return null;
  return WANTS()[want].matches(details);
}

/** Cuántas se ven por dentro en cada pedido al worker: unos 50 ms, para no atrasar el mapa. */
export const insideBatch = (type) => (type === 'village' ? 8 : 24);

/**
 * @typedef {{ id: string, label: string, x: number, y: number|null, z: number }} InsidePlace
 * @typedef {{ facts: { id: string, text: string }[], places: InsidePlace[], note: string|null }} Inside
 *   note: qué tan seguro es todo lo de arriba, en una sola frase
 */

const place = (id, label, { x, y = null, z }) => ({ id: `${id}|${x},${z}`, label, x, y, z });

/** Según el tipo, lo que se dice de lo que dio el motor. */
const READERS = {
  end_city: ({ ship }) => ({
    facts: [{ id: 'ship', text: ship ? t('Tiene barco: ahí está la Elytra.') : t('No tiene barco, así que no hay Elytra.') }],
    places: ship ? [place('ship', t('Barco||ciudad del End'), ship)] : [],
  }),
  village: ({ zombie, buildings, weaponsmiths, armorers, toolsmiths }) => {
    const chests = weaponsmiths.filter((h) => h.chest);
    return {
      facts: [
        ...(zombie ? [{ id: 'zombie', text: t('Es una aldea de zombis: sus aldeanos son zombis.') }] : []),
        {
          id: 'weaponsmith',
          text: chests.length
            ? tn(chests.length, 'Tiene {n} herrero de armas con cofre.', 'Tiene {n} herreros de armas con cofre.')
            : t('No tiene herrero de armas con cofre.'),
        },
        { id: 'buildings', text: tn(buildings, 'Tiene {n} edificio, sin contar granjas ni corrales.', 'Tiene {n} edificios, sin contar granjas ni corrales.') },
      ],
      places: [
        ...chests.map((h) => place('weaponsmith', t('Herrero de armas con cofre'), h)),
        ...weaponsmiths.filter((h) => !h.chest).map((h) => place('weaponsmith', t('Herrero de armas, sin cofre'), h)),
        ...armorers.map((h) => place('armorer', t('Casa del armero'), h)),
        ...toolsmiths.map((h) => place('toolsmith', t('Casa del ferretero'), h)),
      ],
    };
  },
  igloo: ({ basement }) => ({
    facts: [{ id: 'basement', text: basement ? t('Tiene sótano: la entrada está debajo de la alfombra.') : t('No tiene sótano.') }],
    places: [],
  }),
  stronghold: ({ eyes }) => ({ facts: [{ id: 'eyes', text: eyesText(eyes) }], places: [] }),
  fortress: ({ blazeSpawners, wartRooms }) => ({
    facts: wartRooms.length ? [] : [{ id: 'warts', text: t('No salió ningún cuarto con verrugas del Nether.') }],
    places: [
      ...blazeSpawners.map((p) => place('blaze', t('Generador de Blazes'), p)),
      ...wartRooms.map((p) => place('wart', t('Cuarto con verrugas del Nether'), p)),
    ],
  }),
  dungeon: ({ mob, y, chests, x, z }) => ({
    facts: chests.length ? [] : [{ id: 'chests', text: t('Según el cálculo, no tiene cofres.') }],
    places: [place('spawner', SPAWNERS()[mob], { x, y, z }), ...chests.map((c) => place('chest', t('Cofre'), c))],
  }),
  bastion_remnant: ({ kind }) => ({ facts: [{ id: 'kind', text: BASTIONS()[kind] }], places: [] }),
};

const SPAWNERS = perLanguage(() => ({
  zombie: t('Generador de zombis'),
  skeleton: t('Generador de esqueletos'),
  spider: t('Generador de arañas'),
}));

const BASTIONS = perLanguage(() => ({
  treasure: t('Es un bastión del tesoro: el que tiene los mejores cofres.'),
  housing: t('Es un bastión de viviendas.'),
  hoglin_stable: t('Es un bastión con establos de hoglins.'),
  bridge: t('Es un bastión con puente.'),
}));

function eyesText(eyes) {
  if (eyes === null) return t('No se sabe cuántos ojos trae el portal.');
  if (eyes === 0) return t('El portal no trae ningún ojo: lleva los 12.');
  if (eyes === PORTAL_EYES) return t('El portal trae los 12 ojos puestos.');
  const left = PORTAL_EYES - eyes;
  return tn(left, '{eyes} de 12 ojos puestos: falta {n}.', '{eyes} de 12 ojos puestos: faltan {n}.', { eyes });
}

/** Qué tan seguro es que haya una mazmorra donde el mapa la marca (ADR 0043). */
export const dungeonNote = () => t('Es posible, no seguro: al comparar con un mundo de verdad, existían unas 7 de cada 10. También hay muchas que el mapa no ve.');

/** Qué tan seguro es, en una sola frase para todo el panel. */
function noteFor(type, hasPlaces) {
  if (type === 'dungeon') return dungeonNote();
  if (type === 'fortress') return t('Sale del cálculo, no de tu partida. Los generadores de Blazes coincidieron con un mundo de verdad; las verrugas están sin comprobar.');
  return hasPlaces ? t('Sale del cálculo, no de tu partida. Los lugares son aproximados.') : t('Sale del cálculo, no de tu partida.');
}

/**
 * Lo que se dice de una estructura.
 * @param {string} type
 * @param {object|null} details  lo que dio structureDetails(); null si no se sabe
 * @returns {Inside}
 */
export function describeInside(type, details) {
  if (!details) return { facts: [{ id: 'unknown', text: t('De esta no se sabe qué hay adentro.') }], places: [], note: null };
  const { facts, places } = READERS[type](details);
  return { facts, places, note: noteFor(type, places.length > 0) };
}
