import { StructureIcon } from '../../map/icons.jsx';
import { PIN_ICON_PX } from '../../map/pin-sprites.mjs';
import { statusLabel, typeInfo } from '../../map/structure-types.mjs';
import { distance } from '../../map/view.mjs';
import { formatNumber, t, tn } from '../../../../core/i18n/index.mjs';

/** "X 136" sin que el número quede solo en otra línea. */
export const axis = (name, v) => `${name}\u00a0${v}`;

/** "a 1,240 bloques" sin que el número quede solo. */
export const blocksText = (n) => tn(n, 'a {n} bloque', 'a {n} bloques', { n: formatNumber(n) }).replaceAll(' ', '\u00a0');

/**
 * Una estructura en una lista: tocarla la muestra en el mapa y abre su detalle.
 * @param {{
 *   item: import('../../map/marks.mjs').StructureItem,
 *   selected: boolean,
 *   onPick: (item: import('../../map/marks.mjs').StructureItem) => void,
 *   center?: { x: number, z: number }|null,
 *   inType?: boolean,
 * }} props
 *   center: desde dónde se mide la distancia. inType: va dentro de su tipo, así que en lugar
 *   de repetir el nombre pone las coordenadas.
 */
export default function ItemButton({ item, selected, onPick, center = null, inType = false }) {
  const label = typeInfo(item.type).label;
  const coords = `${axis('X', item.x)} · ${axis('Z', item.z)}`;
  const status = item.orphan ? t('Huérfana') : statusLabel(item.status);
  const away = center ? ` · ${blocksText(distance(item.x, item.z, center.x, center.z))}` : '';
  return (
    <button type="button" className="map-zone-item" aria-pressed={selected} onClick={() => onPick(item)}>
      <span className="map-pin-face" data-status={item.status} aria-hidden="true">
        <StructureIcon type={item.type} size={PIN_ICON_PX} tight />
      </span>
      <span className="map-zone-text">
        <span className="map-zone-name">{inType ? coords : label}</span>
        <span className="map-zone-meta">{inType ? `${status}${away}` : `${status} · ${coords}${away}`}</span>
      </span>
    </button>
  );
}
