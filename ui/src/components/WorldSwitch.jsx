// El mundo abierto, con el que se cambia a otro. Va en la barra lateral y, en el teléfono, arriba
// de Inicio (allá la barra no lo muestra).

import Icon from './Icon.jsx';
import WorldThumbnail from './WorldThumbnail.jsx';
import { PLATFORM_LABELS } from './format.js';
import { t } from '../../../core/i18n/index.mjs';

/** @param {{ world: import('../../../core/api/contract.mjs').World|null, onOpen: () => void }} props */
export default function WorldSwitch({ world, onOpen }) {
  return (
    <button type="button" className="world-switch" onClick={onOpen} title={t('Cambiar de mundo')}>
      {world ? (
        <>
          <WorldThumbnail world={world} size="small" className="world-switch-thumb" />
          <span className="world-switch-text">
            <span className="visually-hidden">{t('Mundo actual:')} </span>
            <span className="world-switch-name">{world.name}</span>
            <span className="world-switch-meta">
              {PLATFORM_LABELS()[world.platform] ?? world.platform} · {world.gameVersion ? `Bedrock ${world.gameVersion}` : t('versión sin anotar')}
            </span>
          </span>
        </>
      ) : (
        <span className="world-switch-text">
          <span className="world-switch-name">{t('Sin mundo')}</span>
          <span className="world-switch-meta">{t('Agrega uno para ver su mapa')}</span>
        </span>
      )}
      <Icon name="chevronsUpDown" size={16} strokeWidth={2} color="var(--muted)" />
    </button>
  );
}
