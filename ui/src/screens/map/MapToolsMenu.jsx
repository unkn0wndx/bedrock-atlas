// Menú del botón "Herramientas" del mapa (junto a "Medir"): las herramientas que sirven en
// esta dimensión, "Morí aquí", agregar una estructura y, en la PC, la ventana compañera, por grupos (toolMenuItems en map-tools.mjs), con la
// abierta marcada. Tocar el mapa lo cierra sin quitar la selección ni elegir un pin.

import { useCapabilities } from '../../api/capabilities.js';
import { toolMenuItems } from '../../map/map-tools.mjs';
import MapMenu from './MapMenu.jsx';
import { t } from '../../../../core/i18n/index.mjs';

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
  const { companion } = useCapabilities();
  const items = toolMenuItems(dim, { companion }).map((item) => ({ ...item, checked: active === item.id }));
  return (
    <MapMenu
      anchor={anchor}
      title={t('Herramientas')}
      items={items}
      onAction={onStart}
      onClose={onClose}
      closeOnMapPress
      ignoreSelector="[data-tools-toggle]"
      focusBack={toggle}
    />
  );
}
