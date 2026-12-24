// Cómo se llama cada botón de "Buscar en mi mapa" de una misma tarjeta. Si dos se llamarían igual
// (el portal en ruinas de la superficie y el del Nether), dicen su dimensión. Función pura.

import { targetLabel } from '../../../map/nearest-tool.mjs';
import { DIM_LABELS } from '../../../map/structure-types.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * @param {import('./FindOnMap.jsx').MapPlace[]} places
 * @returns {string[]}  un nombre por lugar, en el mismo orden
 */
export function placeNames(places) {
  const names = places.map((p) => targetLabel(p));
  return names.map((name, i) => (names.some((other, k) => k !== i && other === name) ? t('{name} ({dimension})', { name, dimension: DIM_LABELS()[places[i].dim] }) : name));
}
