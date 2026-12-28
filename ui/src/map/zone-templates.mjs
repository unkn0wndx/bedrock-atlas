// Las plantillas de "Zonas": medidas del juego que se ponen con un toque. Funciones puras
// (zone-templates.test.mjs).
//
// Cada número sale de la Minecraft Wiki, de lo que dice de Bedrock Edition, o del juego mismo. De dónde
// salió cada uno está en docs/tools.md, en "Zonas". Sin una fuente, no va una plantilla.
//
// Las esquinas van sobre las líneas entre bloques: "50 bloques al este" de un bloque termina 51 líneas
// después de su orilla oeste. Por eso cada plantilla dice sus lados por separado.

import { PORTAL_SEARCH_RADIUS } from '../../../core/tools/nether.mjs';
import { sameArea, zoneFromCircle, zoneFromPoints, zoneFromRect } from '../../../core/zones/area.mjs';
import { perLanguage, t } from '../../../core/i18n/index.mjs';

/**
 * @typedef {{ x: number, z: number }} Block
 * @typedef {import('../../../core/zones/area.mjs').Point} Point
 * @typedef {{ x: number, z: number, area: import('../../../core/api/contract.mjs').MarkerArea }} Zone
 * @typedef {{ id: string, label: string, name: string, hint: string, place?: string, category?: string, zoneAt: (center: Block) => Zone|null }} TemplateSize
 *   label: lo que dice su botón. name: el nombre que se sugiere al guardarla. place: si va en otro lado que las demás
 * @typedef {{ id: string, label: string, icon: string, ask: string|null, place: string, dims: string[], step?: number, sizes: TemplateSize[] }} ZoneTemplate
 *   ask: la pregunta que responden sus medidas; null si solo tiene una. place: en qué lugar se pone. step: de a
 *   cuántos bloques se mueve, si va por chunks. La primera medida es la que se pone al elegirla
 */

const CHUNK = 16;
const EVERYWHERE = ['overworld', 'nether', 'end'];

const chunkStart = (n) => Math.floor(n / CHUNK) * CHUNK;

const circle = (r) => ({ x, z }) => zoneFromCircle(x, z, x + r, z);
/** Un cuadro alrededor de un bloque: cuántas líneas hacia el noroeste y cuántas hacia el sureste. */
const around = (before, after) => ({ x, z }) => zoneFromRect(x - before, z - before, x + after, z + after);
/** Un cuadro de chunks completos, con el del bloque en medio. */
const chunks = (side) => ({ x, z }) => {
  const reach = ((side - 1) / 2) * CHUNK;
  return around(reach, reach + CHUNK)({ x: chunkStart(x), z: chunkStart(z) });
};

/**
 * Los chunks que siguen activos alrededor del tuyo: los que quedan a n + 1 chunks o menos, contando los pasos
 * de lado y los de frente, sin pasar de n en línea recta. Por eso la orilla va en escalones: 8n − 4 esquinas,
 * que con 12 son 92 (AREA_POINTS_MAX).
 */
function simulationOutline(n) {
  const quarter = []; // de la punta del este a la del sur, en chunks desde la esquina sureste del tuyo
  for (let k = 1; k <= n; k++) {
    const wide = n + 1 - k;
    quarter.push([wide, k]);
    if (k < n) quarter.push([wide - 1, k]);
  }
  const corners = [];
  // Cada cuarto es el de antes con una vuelta: (x, z) → (−z, x), alrededor del centro del chunk.
  let turn = quarter.map(([x, z]) => [(x + 0.5) * CHUNK, (z + 0.5) * CHUNK]);
  for (let side = 0; side < 4; side++) {
    corners.push(...turn);
    turn = turn.map(([x, z]) => [-z, x]);
  }
  return corners;
}

const simulation = (n) => ({ x, z }) => {
  const [cx, cz] = [chunkStart(x) + CHUNK / 2, chunkStart(z) + CHUNK / 2];
  return zoneFromPoints(simulationOutline(n).map(([dx, dz]) => [cx + dx, cz + dz]));
};

const SIMULATION_DISTANCES = [4, 6, 8, 10, 12];
/** Hasta dónde llega un Faro, por su nivel. Al norte y al oeste, un bloque más. */
const BEACON_REACH = [20, 30, 40, 50];

/** Las plantillas, de lo que más se arma a lo que menos. */
export const ZONE_TEMPLATES = perLanguage(() => Object.freeze(/** @type {ZoneTemplate[]} */ ([
  {
    id: 'mobs',
    label: t('Dónde aparecen mobs'),
    icon: 'reach_mobs',
    ask: t('¿Qué quieres ver?'),
    place: t('Ponla donde te vas a parar.'),
    dims: EVERYWHERE,
    sizes: [
      { id: 'mobs-44', label: t('Simulación 4'), name: t('Aparición de mobs'), hint: t('Aparecen entre 24 y 44 bloques de ti. Más lejos desaparecen.'), zoneAt: circle(44) },
      {
        id: 'mobs-128',
        label: t('Simulación 6 o más'),
        name: t('Aparición de mobs'),
        hint: t('Aparecen desde 24 bloques de ti. A más de 128 desaparecen, o antes si ahí termina tu simulación.'),
        zoneAt: circle(128),
      },
      { id: 'mobs-none', label: t('Donde no aparecen'), name: t('Sin mobs'), hint: t('A menos de 24 bloques de ti no aparecen mobs por su cuenta.'), zoneAt: circle(24) },
    ],
  },
  {
    id: 'simulation',
    label: t('Distancia de simulación'),
    icon: 'reach_simulation',
    ask: t('¿Cuál tiene tu mundo? Está en sus ajustes, en el juego.'),
    place: t('Ponla donde vas a estar.'),
    dims: EVERYWHERE,
    step: CHUNK,
    sizes: SIMULATION_DISTANCES.map((n) => ({
      id: `simulation-${n}`,
      label: String(n),
      name: t('Simulación de {n} chunks', { n }),
      hint: t('Lo que sigue funcionando mientras estás en el centro: cultivos, hornos y mobs. La orilla va en escalones porque el juego cuenta chunks completos.'),
      zoneAt: simulation(n),
    })),
  },
  {
    id: 'beacon',
    label: t('Faro'),
    icon: 'reach_beacon',
    ask: t('¿Cuántos pisos tiene su pirámide?'),
    place: t('Ponla donde está tu Faro.'),
    dims: EVERYWHERE,
    sizes: BEACON_REACH.map((reach, i) => ({
      id: `beacon-${i + 1}`,
      label: String(i + 1),
      name: t('Faro de nivel {n}', { n: i + 1 }),
      hint: t('Hasta dónde llega el efecto: {near} bloques al sur y al este, {far} al norte y al oeste.', { near: reach, far: reach + 1 }),
      zoneAt: around(reach + 1, reach + 1),
    })),
  },
  {
    id: 'village',
    label: t('Aldea'),
    icon: 'structure',
    ask: t('¿Qué quieres ver?'),
    place: t('Ponla en el centro de la aldea.'),
    dims: ['overworld'],
    sizes: [
      {
        id: 'village-golems',
        label: t('Gólems de hierro'),
        name: t('Gólems de hierro'),
        hint: t('Los gólems de hierro aparecen hasta 8 bloques a cada lado del centro de la aldea.'),
        category: 'farm',
        zoneAt: around(8, 9),
      },
      { id: 'village-new', label: t('Aldea nueva'), name: t('Aldea nueva'), hint: t('Lo que abarca al empezar: 32 bloques a cada lado de la primera cama.'), place: t('Ponla en la primera cama.'), zoneAt: around(32, 32) },
    ],
  },
  {
    id: 'conduit',
    label: t('Conducto'),
    icon: 'reach_conduit',
    ask: t('¿De cuántos bloques es su marco?'),
    place: t('Ponla donde está tu Conducto.'),
    dims: ['overworld', 'end'],
    sizes: [
      { id: 'conduit-32', label: '16', name: t('Conducto'), hint: t('Con 16 bloques en el marco, el efecto llega a 32 bloques.'), zoneAt: circle(32) },
      { id: 'conduit-96', label: '42', name: t('Conducto'), hint: t('Con los 42 bloques del marco, el efecto llega a 96 bloques.'), zoneAt: circle(96) },
    ],
  },
  {
    id: 'portal',
    label: t('Portal del Nether'),
    icon: 'portal',
    ask: null,
    place: t('Ponla donde llegas al cruzar.'),
    dims: ['overworld', 'nether'],
    sizes: [
      {
        id: 'portal-search',
        label: t('Búsqueda'),
        name: t('Búsqueda de portales'),
        hint: t('Al cruzar, el juego busca un portal ya hecho a {n} bloques o menos de donde llegas.', { n: PORTAL_SEARCH_RADIUS.overworld }),
        category: 'portal',
        zoneAt: around(PORTAL_SEARCH_RADIUS.overworld, PORTAL_SEARCH_RADIUS.overworld),
      },
    ],
  },
  {
    id: 'chunks',
    label: t('Chunks completos'),
    icon: 'reach_chunks',
    ask: t('¿Cuántos?'),
    place: t('Ponla en el chunk que quieras marcar.'),
    dims: EVERYWHERE,
    step: CHUNK,
    sizes: [
      { id: 'chunks-1', label: '1', name: t('Un chunk'), hint: t('Un chunk completo: 16 × 16 bloques.'), zoneAt: chunks(1) },
      { id: 'chunks-3', label: '3 × 3', name: t('Nueve chunks'), hint: t('El chunk del centro y los ocho de alrededor.'), zoneAt: chunks(3) },
      { id: 'chunks-5', label: '5 × 5', name: t('25 chunks'), hint: t('25 chunks completos, con el del centro en medio.'), zoneAt: chunks(5) },
    ],
  },
])));

/** Las que sirven en una dimensión. */
export const templatesFor = (dim) => ZONE_TEMPLATES().filter((template) => template.dims.includes(dim));

/** Una medida por su id, con la plantilla a la que pertenece. @returns {(TemplateSize & { template: ZoneTemplate })|null} */
export function templateSize(id) {
  for (const template of ZONE_TEMPLATES()) {
    const size = template.sizes.find((s) => s.id === id);
    if (size) return { ...size, template };
  }
  return null;
}

/**
 * Qué medida es una zona guardada, o null. Un cuadrado de 42 también se dibuja a mano: además de medir lo mismo,
 * tiene que llamarse como se sugirió. La simulación se reconoce sola, por sus escalones.
 * @param {Zone & { name: string }} marker
 */
export function savedSize(marker) {
  for (const template of ZONE_TEMPLATES()) {
    for (const size of template.sizes) {
      const named = marker.name === size.name || marker.name.startsWith(`${size.name} `);
      if ((named || template.id === 'simulation') && sameArea(size.zoneAt(marker).area, marker.area)) return size.id;
    }
  }
  return null;
}
