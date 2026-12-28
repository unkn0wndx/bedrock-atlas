// Las opciones que se repiten en las listas del mapa (components/Select.jsx), con su dibujo: las
// dimensiones, las categorías de un marcador, los tipos de estructura y los lugares de donde se parte o a donde se va.

import { MARKER_CATEGORIES } from '../../../../core/api/contract.mjs';
import { perLanguage } from '../../../../core/i18n/index.mjs';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { addableTypes } from '../../map/added-structures.mjs';
import { ME_ID, SPAWN_ID } from '../../map/map-tools.mjs';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { DIM_LABELS, MARKER_CATEGORY_LABELS } from '../../map/structure-types.mjs';

const DIM_ICONS = {
  overworld: <Icon name="worlds" size={24} art={16} />,
  nether: <Icon name="portal" size={24} art={16} />,
  end: <StructureIcon type="end_city" size={16} />,
};

export const dimOptions = perLanguage(() => Object.entries(DIM_LABELS()).map(([value, label]) => ({ value, label, icon: DIM_ICONS[value] })));

export const categoryOptions = perLanguage(() => MARKER_CATEGORIES.map((c) => ({ value: c, label: MARKER_CATEGORY_LABELS()[c] ?? c, icon: <MarkerChip marker={{ category: c }} /> })));

/** Los tipos de estructura que se pueden agregar en una dimensión. */
export const structureOptions = (dim) => addableTypes(dim).map(({ type, label }) => ({ value: type, label, icon: <StructureIcon type={type} size={16} /> }));

const PLACE_ICONS = {
  [ME_ID]: <Icon name="here" size={24} art={16} />,
  [SPAWN_ID]: <Icon name="spawn" size={24} art={16} />,
};

/**
 * @param {{ id: string, label: string, dim?: string, marker?: object }[]} places
 * @param {(place: object) => string} [labelOf]
 */
export const placeOptions = (places, labelOf = (p) => p.label) =>
  places.map((p) => ({ value: p.id, label: labelOf(p), icon: p.marker ? <MarkerChip marker={p.marker} /> : PLACE_ICONS[p.id] }));
