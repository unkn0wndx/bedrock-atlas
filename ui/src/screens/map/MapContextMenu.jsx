// Menú de un punto del mapa: se abre con clic derecho (o manteniendo el dedo) y ofrece
// agregar un marcador ahí, medir desde ahí, lo de cada herramienta que sirve en esta
// dimensión (pointMenuItems en map-tools.mjs) y copiar las coordenadas.
// MapView pone la mira en el punto y atiende el primer clic sobre el mapa (solo cierra el
// menú). El resto (teclado, ubicación, cerrar) está en MapMenu.jsx.

import MapMenu from './MapMenu.jsx';

/**
 * @param {{
 *   point: { x: number, z: number, sx: number, sy: number, markerId?: string },
 *   items: { id: string, label: string, icon: string }[],
 *   onAction: (id: string, p: { x: number, z: number, markerId?: string }) => void,
 *   onClose: () => void,
 * }} props
 *   point: bloque y pixel dentro del mapa; markerId si se abrió sobre un marcador.
 */
export default function MapContextMenu({ point, items, onAction, onClose }) {
  const p = point.markerId ? { x: point.x, z: point.z, markerId: point.markerId } : { x: point.x, z: point.z };
  return (
    <MapMenu
      anchor={{ sx: point.sx, sy: point.sy }}
      title={`X ${point.x} · Z ${point.z}`}
      items={items}
      onAction={(id) => onAction(id, p)}
      onClose={onClose}
    />
  );
}
