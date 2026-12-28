// Menú de un punto del mapa: se abre con clic derecho (o manteniendo el dedo). Arriba dice qué hay
// ahí (la estructura o el marcador, el bioma y las coordenadas); si es una estructura, se marca ahí
// mismo. Después, lo del punto: agregar un marcador o una estructura, medir desde ahí, lo de cada herramienta que
// sirve en esta dimensión (pointMenuItems en map-tools.mjs) y copiar las coordenadas.
// MapView pone la mira en el punto y atiende el primer clic sobre el mapa (solo cierra el
// menú). El resto (teclado, ubicación, cerrar) está en MapMenu.jsx.

import { useId } from 'react';
import { StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { StatusBadge } from '../../map/PinImage.jsx';
import { statusChoices, typeInfo } from '../../map/structure-types.mjs';
import { biomeLabel } from '../../map/biomes.mjs';
import MapMenu from './MapMenu.jsx';
import { t } from '../../../../core/i18n/index.mjs';

/** "Movida" no está: pide las coordenadas reales, que se escriben en el panel. */
const quickStatuses = (item) => statusChoices(item).filter((s) => s.key !== 'moved');

function MarkAs({ item, onMark }) {
  const id = useId();
  return (
    <div className="map-point-menu-marks" role="group" aria-labelledby={id}>
      <span className="map-label" id={id}>
        {t('Marcar como')}
      </span>
      {quickStatuses(item).map((s) => (
        <button key={s.key} type="button" role="menuitemradio" aria-checked={item.status === s.key} onClick={() => onMark(s.key)}>
          <StatusBadge status={s.key} size={12} />
          {s.label}
        </button>
      ))}
    </div>
  );
}

/**
 * @param {{
 *   point: { x: number, z: number, sx: number, sy: number, markerId?: string, biome?: string|null },
 *   item?: import('../../map/marks.mjs').StructureItem|null,
 *   marker?: import('../../../../core/api/contract.mjs').Marker|null,
 *   items: { id: string, label: string, icon: string }[],
 *   onAction: (id: string, p: { x: number, z: number, markerId?: string }) => void,
 *   onMark?: (status: import('../../../../core/api/contract.mjs').StructureStatus) => void,
 *   onClose: () => void,
 * }} props
 *   point: bloque y pixel dentro del mapa; markerId si se abrió sobre un marcador. item y marker: qué
 *   hay ahí. onMark: cambia el estado de la estructura; sin él no se puede (tus marcas no han llegado).
 */
export default function MapContextMenu({ point, item = null, marker = null, items, onAction, onMark, onClose }) {
  const p = point.markerId ? { x: point.x, z: point.z, markerId: point.markerId } : { x: point.x, z: point.z };
  const biome = point.biome ? biomeLabel(point.biome) : null;
  const coords = `X ${point.x} · Z ${point.z}`;
  const what = item ? typeInfo(item.type).label : marker?.name ?? biome;
  return (
    <MapMenu
      anchor={{ sx: point.sx, sy: point.sy }}
      title={
        <>
          {what && (
            <span className="map-point-menu-what">
              {item ? <StructureIcon type={item.type} size={24} /> : marker && <MarkerChip marker={marker} size={24} />}
              {what}
            </span>
          )}
          {(item || marker) && biome ? `${biome} · ${coords}` : coords}
        </>
      }
      items={items}
      onAction={(id) => onAction(id, p)}
      onClose={onClose}
    >
      {item && onMark && <MarkAs item={item} onMark={onMark} />}
    </MapMenu>
  );
}
