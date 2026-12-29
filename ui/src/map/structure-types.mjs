// Nombres, íconos y capas de cada tipo de estructura del motor.
//
// La llave siempre es el nombre del motor ("village"), nunca su id numérico
// (los ids cambian entre versiones del motor; ver AGENTS.md, regla 3).
// En el mapa, el panel y la lista de la zona cada tipo se dibuja con su ícono
// en pixel art (pixel-icons.mjs, misma llave). "glyph" es el trazo de 24×24 del
// diseño en Main.dc.html; queda para la búsqueda del encabezado y como respaldo.

import { perLanguage, t } from '../../../core/i18n/index.mjs';

const GENERIC_GLYPH = 'M5 5h14v14H5zM9 9h6v6H9z';

/** @type {() => Record<string, { label: string, glyph: string }>} */
export const STRUCTURE_TYPES = perLanguage(() => ({
  village: { label: t('Aldea'), glyph: 'M4 11l8-6 8 6v9H4zM10 20v-5h4v5' },
  igloo: { label: t('Iglú'), glyph: 'M3 18a9 9 0 0 1 18 0zM10 18v-3a2 2 0 0 1 4 0v3' },
  pillager_outpost: { label: t('Puesto de saqueadores'), glyph: 'M8 21V9h8v12M6 9h12M8 5v4M12 5v4M16 5v4' },
  ancient_city: { label: t('Ciudad antigua'), glyph: 'M3 9l9-5 9 5zM5 9v11M19 9v11M9.5 9v11M14.5 9v11M3 20h18' },
  trail_ruins: { label: t('Ruinas de un camino'), glyph: 'M4 20h16M7 20v-9M12 20v-6M17 20V9' },
  trial_chambers: { label: t('Cámaras de desafío'), glyph: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8' },
  ruined_portal: { label: t('Portal en ruinas'), glyph: 'M6 21V3h12v18M9.5 7h5v10h-5z' },
  ruined_portal_nether: { label: t('Portal en ruinas'), glyph: 'M6 21V3h12v18M9.5 7h5v10h-5z' },
  shipwreck: { label: t('Naufragio'), glyph: 'M3 15h18l-3 5H6zM12 15V4M12 5l6 7h-6' },
  ocean_ruin: { label: t('Ruinas oceánicas'), glyph: 'M5 20h14M7 20V10M12 20V10M17 20V10M5 10h14M8 6h8' },
  desert_pyramid: { label: t('Templo del desierto'), glyph: 'M3 20L12 4l9 16zM9 20l3-5 3 5' },
  jungle_pyramid: { label: t('Templo de la selva'), glyph: 'M4 20h16M6 20v-4h12v4M8 16v-4h8v4M10 12V8h4v4' },
  swamp_hut: { label: t('Cabaña de bruja'), glyph: 'M5 11l7-6 7 6M7 10v6h10v-6M8 16v4M16 16v4' },
  monument: { label: t('Monumento oceánico'), glyph: 'M4 17l8-12 8 12zM2 21c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0' },
  mansion: { label: t('Mansión del bosque'), glyph: 'M3 21V10l9-6 9 6v11zM3 21h18M10 21v-5h4v5M7 12h2M15 12h2' },
  stronghold: { label: t('Fortaleza'), glyph: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z' },
  desert_well: { label: t('Pozo del desierto'), glyph: 'M4 10h16M6 10v10h12V10M8 10V6h8v4M12 3v3' },
  abandoned_camp: { label: t('Campamento abandonado'), glyph: 'M3 20L12 5l9 15zM12 5v15M8 20l4-6 4 6' },
  buried_treasure: { label: t('Tesoro enterrado'), glyph: 'M4 11h16v9H4zM5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M10 14h4' },
  mineshaft: { label: t('Mina abandonada'), glyph: 'M4 9a12 12 0 0 1 16 0M12 6v14M9 20h6' },
  dungeon: { label: t('Mazmorra'), glyph: 'M5 4h14v16H5zM9 4v16M15 4v16M5 12h14' },
  amethyst_geode: { label: t('Geoda de amatista'), glyph: 'M12 3l6 6-6 12-6-12zM6 9h12M12 3v18' },
  lavalake: { label: t('Lago de lava'), glyph: 'M12 3s-5 6-5 9a5 5 0 0 0 10 0c0-3-5-9-5-9zM3 21c2-1 4-1 6 0s4 1 6 0 4-1 6 0' },
  ravine: { label: t('Barranco'), glyph: 'M3 5h6l2 6-2 9M21 5h-6l-2 6 2 9' },
  fortress: { label: t('Fortaleza del Nether'), glyph: 'M4 21V8h3V5h3v3h4V5h3v3h3v13zM10 21v-5h4v5' },
  bastion_remnant: { label: t('Bastión en ruinas'), glyph: 'M3 21l2-12h14l2 12zM7 9V5h3v4M14 9V5h3v4M10 21v-4h4v4' },
  end_city: { label: t('Ciudad del End'), glyph: 'M8 21V9l4-5 4 5v12M5 21h14M10 13h4M10 17h4' },
  end_gateway: { label: t('Portal del End'), glyph: 'M12 3l7 9-7 9-7-9zM12 8l3 4-3 4-3-4z' },
}));

/**
 * Tipos que el motor nombra pero no calcula (sus posiciones siempre salen vacías): los portales
 * del End. No salen en los filtros ni en la búsqueda, salvo que ya tengas marcas de estos tipos
 * (las agregaste tú, un mundo importado, otra versión).
 * structure-types.test.mjs avisa si una versión nueva del motor ya los calcula.
 */
export const UNLISTED_TYPES = Object.freeze(['end_gateway']);

/** true si el tipo se ofrece siempre en los filtros y en la búsqueda. */
export function isListedType(type) {
  return !UNLISTED_TYPES.includes(type);
}

/** ¿Es un tipo que la app conoce? Para lo que viene de afuera, como un enlace compartido. */
export const isKnownType = (type) => Object.hasOwn(STRUCTURE_TYPES(), type);

/** Nombre en español y trazo del ícono. Un tipo nuevo del motor sale con un ícono genérico. */
export function typeInfo(type) {
  return STRUCTURE_TYPES()[type] ?? { label: type, glyph: GENERIC_GLYPH };
}

/** El nombre de una mazmorra según el monstruo de su generador. */
export const DUNGEON_NAMES = perLanguage(() => ({
  zombie: t('Mazmorra de zombis'),
  skeleton: t('Mazmorra de esqueletos'),
  spider: t('Mazmorra de arañas'),
}));

/** Cómo se llama una estructura del mapa: su tipo y, si se sabe, de qué monstruo es. */
export const itemName = ({ type, mob = undefined }) => (mob && DUNGEON_NAMES()[mob]) || typeInfo(type).label;

/**
 * Capas de tipos de estructura. En el mapa cada tipo se prende o apaga por separado
 * (type-filter.mjs); la capa le da sus valores:
 * - defaultOn: si arranca prendido. Los muy numerosos y los poco confiables, no.
 * - unreliable: siguen el ajuste settings.showUnreliable.
 * @type {() => { id: string, label: string, types: string[], defaultOn: boolean, unreliable?: boolean }[]}
 */
export const LAYER_GROUPS = perLanguage(() => [
  { id: 'villages', label: t('Aldeas'), types: ['village', 'pillager_outpost'], defaultOn: true },
  { id: 'temples', label: t('Templos e iglús'), types: ['desert_pyramid', 'jungle_pyramid', 'swamp_hut', 'igloo'], defaultOn: true },
  { id: 'portals', label: t('Portales en ruinas'), types: ['ruined_portal', 'ruined_portal_nether'], defaultOn: true },
  { id: 'chambers', label: t('Cámaras y ciudades'), types: ['trial_chambers', 'ancient_city', 'trail_ruins'], defaultOn: true },
  { id: 'ocean', label: t('Océano'), types: ['ocean_ruin', 'shipwreck', 'monument'], defaultOn: true },
  { id: 'nether', label: t('Fortalezas y bastiones'), types: ['fortress', 'bastion_remnant'], defaultOn: true },
  { id: 'end', label: t('Estructuras del End'), types: ['end_city', 'end_gateway'], defaultOn: true },
  { id: 'other', label: t('Otras estructuras'), types: ['mansion', 'stronghold', 'desert_well', 'abandoned_camp'], defaultOn: true },
  { id: 'numerous', label: t('Minas y tesoros'), types: ['mineshaft', 'buried_treasure', 'dungeon'], defaultOn: false },
  { id: 'unreliable', label: t('Poco confiables'), types: ['amethyst_geode', 'lavalake', 'ravine'], defaultOn: false, unreliable: true },
]);

/** Capa de un tipo. Un tipo que no está en ninguna capa cae en "Otras estructuras". */
export function groupOf(type) {
  return LAYER_GROUPS().find((g) => g.types.includes(type)) ?? LAYER_GROUPS().find((g) => g.id === 'other');
}

/** Estados de una estructura, en el orden del diseño. Que esté movida no es uno: va aparte (ADR 0041). */
export const STATUS_INFO = perLanguage(() => [
  { key: 'unchecked', label: t('Sin revisar') },
  { key: 'found', label: t('Encontrada') },
  { key: 'completed', label: t('Completada') },
  { key: 'missing', label: t('No existe') },
  { key: 'hidden', label: t('Oculto') },
]);

/** El que no tiene sentido en una que agregaste: si no existe, se quita. */
const NOT_FOR_ADDED = ['missing'];

/**
 * Los estados que se le pueden poner a una estructura. El que ya tiene sale siempre.
 * @param {{ added?: boolean, status?: string }} item
 */
export function statusChoices(item) {
  return item.added ? STATUS_INFO().filter((s) => !NOT_FOR_ADDED.includes(s.key) || s.key === item.status) : STATUS_INFO();
}

export function statusLabel(status) {
  return STATUS_INFO().find((s) => s.key === status)?.label ?? t('Sin revisar');
}

/** Categorías de marcadores (MARKER_CATEGORIES del contrato) en español. */
export const MARKER_CATEGORY_LABELS = perLanguage(() => ({
  base: t('Base'),
  storage: t('Almacén'),
  portal: t('Portal'),
  farm: t('Granja'),
  other: t('Otro'),
}));

export const DIM_LABELS = perLanguage(() => ({ overworld: t('Superficie'), nether: 'Nether', end: 'End' }));
