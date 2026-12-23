// Menú del botón "Herramientas" del mapa (junto a "Medir"): las herramientas que sirven en
// esta dimensión (toolsForDim en map-tools.mjs), con la abierta marcada. Tocar el mapa lo
// cierra sin quitar la selección ni elegir un pin.

import { toolsForDim } from '../../map/map-tools.mjs';
import MapMenu from './MapMenu.jsx';

const toggle = () => document.querySelector('[data-tools-toggle]');

/**
 * @param {{
 *   anchor: { sx: number, sy: number },
 *   dim: 'overworld'|'nether'|'end',
 *   active: string|null,
 *   onStart: (id: string) => void,
 *   onClose: () => void,
 * }} props
 */
export default function MapToolsMenu({ anchor, dim, active, onStart, onClose }) {
  const items = toolsForDim(dim).map((t) => ({ id: t.id, label: t.label, icon: t.icon, checked: active === t.id }));
  return (
    <MapMenu
      anchor={anchor}
      title="Herramientas"
      items={items}
      onAction={onStart}
      onClose={onClose}
      closeOnMapPress
      ignoreSelector="[data-tools-toggle]"
      focusBack={toggle}
    />
  );
}
