// El mundo abierto, con el que se cambia a otro. Va en la barra lateral y, en el teléfono, arriba
// de Inicio (allá la barra no lo muestra).

import Icon from './Icon.jsx';
import WorldThumbnail from './WorldThumbnail.jsx';
import { PLATFORM_LABELS } from './format.js';

/** @param {{ world: import('../../../core/api/contract.mjs').World|null, onOpen: () => void }} props */
export default function WorldSwitch({ world, onOpen }) {
  return (
    <button type="button" className="world-switch" onClick={onOpen} title="Cambiar de mundo">
      {world ? (
        <>
          <WorldThumbnail world={world} className="world-switch-thumb" />
          <span className="world-switch-text">
            <span className="visually-hidden">Mundo actual: </span>
            <span className="world-switch-name">{world.name}</span>
            <span className="world-switch-meta">
              {PLATFORM_LABELS[world.platform] ?? world.platform} · {world.gameVersion ? `Bedrock ${world.gameVersion}` : 'versión sin anotar'}
            </span>
          </span>
        </>
      ) : (
        <span className="world-switch-text">
          <span className="world-switch-name">Sin mundo</span>
          <span className="world-switch-meta">Agrega uno para ver su mapa</span>
        </span>
      )}
      <Icon name="chevronsUpDown" size={16} strokeWidth={2} color="var(--muted)" />
    </button>
  );
}
