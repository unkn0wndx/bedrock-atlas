import { PinImage } from '../../map/PinImage.jsx';
import { statusLabel, typeInfo } from '../../map/structure-types.mjs';
import { axis, blocksText } from '../../map/detail-text.mjs';
import { distance } from '../../map/view.mjs';
import { t } from '../../../../core/i18n/index.mjs';

export { axis, blocksText };

/**
 * Una estructura en una lista: tocarla la muestra en el mapa y abre su detalle.
 * @param {{
 *   item: import('../../map/marks.mjs').StructureItem,
 *   selected: boolean,
 *   onPick: (item: import('../../map/marks.mjs').StructureItem) => void,
 *   from?: { x: number, z: number }|null,
 *   inType?: boolean,
 * }} props
 *   from: desde dónde se mide la distancia (measureFrom en zone-text.mjs); sin él no se dice. inType: va dentro de su tipo, así que en lugar
 *   de repetir el nombre pone las coordenadas.
 */
export default function ItemButton({ item, selected, onPick, from = null, inType = false }) {
  const label = typeInfo(item.type).label;
  const coords = `${axis('X', item.x)} · ${axis('Z', item.z)}`;
  const status = [item.orphan ? t('Huérfana') : statusLabel(item.status), item.added && t('Agregada por ti')].filter(Boolean).join(' · ');
  const away = from ? ` · ${blocksText(distance(item.x, item.z, from.x, from.z))}` : '';
  return (
    <button type="button" className="map-zone-item" aria-pressed={selected} onClick={() => onPick(item)}>
      <PinImage look={item} />
      <span className="map-zone-text">
        <span className="map-zone-name">{inType ? coords : label}</span>
        <span className="map-zone-meta">{inType ? `${status}${away}` : `${status} · ${coords}${away}`}</span>
      </span>
    </button>
  );
}
