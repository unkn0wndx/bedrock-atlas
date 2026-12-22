// Nombres, íconos y capas de cada tipo de estructura del motor.
//
// La llave siempre es el nombre del motor ("village"), nunca su id numérico
// (los ids cambian entre versiones del motor; ver AGENTS.md, regla 3).
// En el mapa, el panel y la lista de la zona cada tipo se dibuja con su ícono
// en pixel art (pixel-icons.mjs, misma llave). "glyph" es el trazo de 24×24 del
// diseño en Main.dc.html; queda para la búsqueda del encabezado y como respaldo.

const GENERIC_GLYPH = 'M5 5h14v14H5zM9 9h6v6H9z';

/** @type {Record<string, { label: string, glyph: string }>} */
export const STRUCTURE_TYPES = {
  village: { label: 'Aldea', glyph: 'M4 11l8-6 8 6v9H4zM10 20v-5h4v5' },
  igloo: { label: 'Iglú', glyph: 'M3 18a9 9 0 0 1 18 0zM10 18v-3a2 2 0 0 1 4 0v3' },
  pillager_outpost: { label: 'Puesto de saqueadores', glyph: 'M8 21V9h8v12M6 9h12M8 5v4M12 5v4M16 5v4' },
  ancient_city: { label: 'Ciudad antigua', glyph: 'M3 9l9-5 9 5zM5 9v11M19 9v11M9.5 9v11M14.5 9v11M3 20h18' },
  trail_ruins: { label: 'Ruinas de un camino', glyph: 'M4 20h16M7 20v-9M12 20v-6M17 20V9' },
  trial_chambers: { label: 'Cámaras de desafío', glyph: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8' },
  ruined_portal: { label: 'Portal en ruinas', glyph: 'M6 21V3h12v18M9.5 7h5v10h-5z' },
  ruined_portal_nether: { label: 'Portal en ruinas', glyph: 'M6 21V3h12v18M9.5 7h5v10h-5z' },
  shipwreck: { label: 'Naufragio', glyph: 'M3 15h18l-3 5H6zM12 15V4M12 5l6 7h-6' },
  ocean_ruin: { label: 'Ruinas oceánicas', glyph: 'M5 20h14M7 20V10M12 20V10M17 20V10M5 10h14M8 6h8' },
  desert_pyramid: { label: 'Templo del desierto', glyph: 'M3 20L12 4l9 16zM9 20l3-5 3 5' },
  jungle_pyramid: { label: 'Templo de la selva', glyph: 'M4 20h16M6 20v-4h12v4M8 16v-4h8v4M10 12V8h4v4' },
  swamp_hut: { label: 'Cabaña de bruja', glyph: 'M5 11l7-6 7 6M7 10v6h10v-6M8 16v4M16 16v4' },
  monument: { label: 'Monumento oceánico', glyph: 'M4 17l8-12 8 12zM2 21c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0' },
  mansion: { label: 'Mansión del bosque', glyph: 'M3 21V10l9-6 9 6v11zM3 21h18M10 21v-5h4v5M7 12h2M15 12h2' },
  stronghold: { label: 'Fortaleza', glyph: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  desert_well: { label: 'Pozo del desierto', glyph: 'M4 10h16M6 10v10h12V10M8 10V6h8v4M12 3v3' },
  abandoned_camp: { label: 'Campamento abandonado', glyph: 'M3 20L12 5l9 15zM12 5v15M8 20l4-6 4 6' },
  buried_treasure: { label: 'Tesoro enterrado', glyph: 'M4 11h16v9H4zM5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M10 14h4' },
  mineshaft: { label: 'Mina abandonada', glyph: 'M4 9a12 12 0 0 1 16 0M12 6v14M9 20h6' },
  dungeon: { label: 'Mazmorra', glyph: 'M5 4h14v16H5zM9 4v16M15 4v16M5 12h14' },
  amethyst_geode: { label: 'Geoda de amatista', glyph: 'M12 3l6 6-6 12-6-12zM6 9h12M12 3v18' },
  lavalake: { label: 'Lago de lava', glyph: 'M12 3s-5 6-5 9a5 5 0 0 0 10 0c0-3-5-9-5-9zM3 21c2-1 4-1 6 0s4 1 6 0 4-1 6 0' },
  ravine: { label: 'Barranco', glyph: 'M3 5h6l2 6-2 9M21 5h-6l-2 6 2 9' },
  fortress: { label: 'Fortaleza del Nether', glyph: 'M4 21V8h3V5h3v3h4V5h3v3h3v13zM10 21v-5h4v5' },
  bastion_remnant: { label: 'Bastión en ruinas', glyph: 'M3 21l2-12h14l2 12zM7 9V5h3v4M14 9V5h3v4M10 21v-4h4v4' },
  end_city: { label: 'Ciudad del End', glyph: 'M8 21V9l4-5 4 5v12M5 21h14M10 13h4M10 17h4' },
  end_gateway: { label: 'Portal del End', glyph: 'M12 3l7 9-7 9-7-9zM12 8l3 4-3 4-3-4z' },
};

/** Nombre en español y trazo del ícono. Un tipo nuevo del motor sale con un ícono genérico. */
export function typeInfo(type) {
  return STRUCTURE_TYPES[type] ?? { label: type, glyph: GENERIC_GLYPH };
}

/**
 * Capas del mapa (los botones redondos encima del mapa).
 * - maxBpp: más alejado que esto, las predicciones de la capa no se piden
 *   (serían demasiadas para verse). Las estructuras que ya marcaste se ven igual.
 * - defaultOn: si arranca prendida. Las muy numerosas y las poco confiables, no.
 * @type {{ id: string, label: string, types: string[], maxBpp: number, defaultOn: boolean, unreliable?: boolean }[]}
 */
export const LAYER_GROUPS = [
  { id: 'villages', label: 'Aldeas', types: ['village', 'pillager_outpost'], maxBpp: 8, defaultOn: true },
  { id: 'temples', label: 'Templos e iglús', types: ['desert_pyramid', 'jungle_pyramid', 'swamp_hut', 'igloo'], maxBpp: 8, defaultOn: true },
  { id: 'portals', label: 'Portales en ruinas', types: ['ruined_portal', 'ruined_portal_nether'], maxBpp: 8, defaultOn: true },
  { id: 'chambers', label: 'Cámaras y ciudades', types: ['trial_chambers', 'ancient_city', 'trail_ruins'], maxBpp: 8, defaultOn: true },
  { id: 'ocean', label: 'Océano', types: ['ocean_ruin', 'shipwreck', 'monument'], maxBpp: 8, defaultOn: true },
  { id: 'nether', label: 'Fortalezas y bastiones', types: ['fortress', 'bastion_remnant'], maxBpp: 8, defaultOn: true },
  { id: 'end', label: 'Estructuras del End', types: ['end_city', 'end_gateway'], maxBpp: 8, defaultOn: true },
  { id: 'other', label: 'Otras estructuras', types: ['mansion', 'stronghold', 'desert_well', 'abandoned_camp'], maxBpp: 8, defaultOn: true },
  { id: 'numerous', label: 'Minas y tesoros', types: ['mineshaft', 'buried_treasure', 'dungeon'], maxBpp: 2, defaultOn: false },
  { id: 'unreliable', label: 'Poco confiables', types: ['amethyst_geode', 'lavalake', 'ravine'], maxBpp: 1, defaultOn: false, unreliable: true },
];

/** Capa de un tipo. Un tipo que no está en ninguna capa cae en "Otras estructuras". */
export function groupOf(type) {
  return LAYER_GROUPS.find((g) => g.types.includes(type)) ?? LAYER_GROUPS.find((g) => g.id === 'other');
}

/**
 * Capas que tienen algo en esta dimensión, con sus tipos ya filtrados.
 * @param {string[]} typesHere  lo que devuelve world.structureTypesHere()
 */
export function groupsForTypes(typesHere) {
  const here = new Set(typesHere);
  const out = [];
  for (const g of LAYER_GROUPS) {
    const types = g.types.filter((t) => here.has(t));
    if (g.id === 'other') {
      // Tipos que el motor agregue más adelante y todavía no tengan capa.
      for (const t of typesHere) if (!LAYER_GROUPS.some((x) => x.types.includes(t)) && !types.includes(t)) types.push(t);
    }
    if (types.length) out.push({ ...g, types });
  }
  return out;
}

/** Estado inicial de las capas. Las poco confiables siguen el ajuste settings.showUnreliable. */
export function defaultLayers(settings) {
  const on = {};
  for (const g of LAYER_GROUPS) on[g.id] = g.unreliable ? Boolean(settings?.showUnreliable) : g.defaultOn;
  on.markers = true;
  return on;
}

/**
 * Tipos que hay que dibujar con las capas prendidas.
 * @returns {{ predicted: Set<string>, marked: Set<string>, tooFar: boolean }}
 *   predicted: los que se piden al motor a este acercamiento;
 *   marked: los que se dibujan si ya tienen una marca tuya (sin importar el acercamiento);
 *   tooFar: alguna capa prendida quedó oculta por estar muy lejos.
 */
export function activeTypes(groups, layers, bpp) {
  const predicted = new Set();
  const marked = new Set();
  let tooFar = false;
  for (const g of groups) {
    if (!layers[g.id]) continue;
    for (const t of g.types) marked.add(t);
    if (bpp <= g.maxBpp) for (const t of g.types) predicted.add(t);
    else tooFar = true;
  }
  return { predicted, marked, tooFar };
}

/** Estados de una estructura, en el orden del diseño. */
export const STATUS_INFO = [
  { key: 'unchecked', label: 'Sin revisar' },
  { key: 'found', label: 'Encontrada' },
  { key: 'completed', label: 'Completada' },
  { key: 'missing', label: 'No existe' },
  { key: 'moved', label: 'Movida' },
];

export function statusLabel(status) {
  return STATUS_INFO.find((s) => s.key === status)?.label ?? 'Sin revisar';
}

/** Categorías de marcadores (MARKER_CATEGORIES del contrato) en español. */
export const MARKER_CATEGORY_LABELS = {
  base: 'Base',
  storage: 'Almacén',
  portal: 'Portal',
  farm: 'Granja',
  other: 'Otro',
};

export const DIM_LABELS = { overworld: 'Superficie', nether: 'Nether', end: 'End' };
