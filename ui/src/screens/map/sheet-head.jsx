// Lo que dice la manija del panel en una ventana chica (MapSheet.jsx): qué está elegido, qué herramienta está
// abierta o qué hay en la zona. Es el título del panel: adentro no se repite.

import { markerPlaceText, structurePlaceText, toolNoteText } from '../../map/detail-text.mjs';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { toolDef } from '../../map/map-tools.mjs';
import { statusLabel, typeInfo } from '../../map/structure-types.mjs';
import { zoneProgress, zoneTitle } from '../../map/zone-text.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @typedef {object} SheetHead
 * @property {import('react').ReactNode} [icon]
 * @property {string} title
 * @property {string|null} [note]     cerrado: lo que más importa
 * @property {string|null} [detail]   abierto, si dice otra cosa: el estado ya se ve en sus botones
 * @property {() => void} [onClose]   quita lo elegido o cierra la herramienta; sin esto no hay botón
 * @property {string} [closeLabel]
 */

/** @param {import('../../map/marks.mjs').StructureItem} item @returns {SheetHead} */
export const structureHead = (item, spawn, onClose) => ({
  icon: <StructureIcon type={item.type} size={32} />,
  title: typeInfo(item.type).label,
  note: item.orphan ? t('Huérfana') : statusLabel(item.status),
  detail: structurePlaceText(item, spawn),
  onClose,
  closeLabel: t('Quitar selección'),
});

/** @param {import('../../../../core/api/contract.mjs').Marker} marker @returns {SheetHead} */
export const markerHead = (marker, spawn, onClose) => ({
  icon: <MarkerChip marker={marker} size={32} />,
  title: marker.name,
  note: markerPlaceText(marker, spawn),
  onClose,
  closeLabel: t('Quitar selección'),
});

/** `summary`: lo que lleva la herramienta (tool-views.mjs). @returns {SheetHead} */
export function toolHead(id, summary, onClose) {
  const { label, icon } = toolDef(id);
  return { icon: <Icon name={icon} size={32} art={32} />, title: label, note: toolNoteText(summary, label), onClose, closeLabel: t('Cerrar «{label}»', { label }) };
}

/** @param {Parameters<typeof zoneTitle>[0] & { progress: { checked: number, total: number } }} zone @returns {SheetHead} */
export const zoneHead = (zone) => ({ title: zoneTitle(zone), note: zoneProgress(zone) });
