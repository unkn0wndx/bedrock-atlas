// El mundo abierto, con el que se cambia a otro sin salir de donde estás: el botón abre la lista de
// tus mundos. Va en la barra lateral y, en el teléfono, arriba de Inicio (allá la barra no lo muestra).

import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import WorldThumbnail from './WorldThumbnail.jsx';
import { PLATFORM_LABELS } from './format.js';
import { useMenu } from './use-menu.js';
import { t } from '../../../core/i18n/index.mjs';

/** Dónde se juega y con qué versión. En el botón, sin "Bedrock": ahí cabe en un renglón. */
function metaOf(world, short) {
  const version = world.gameVersion ? `${short ? '' : 'Bedrock '}${world.gameVersion}` : t('versión sin anotar');
  return `${PLATFORM_LABELS()[world.platform] ?? world.platform} · ${version}`;
}

function WorldText({ world, prefix = null }) {
  return (
    <>
      <WorldThumbnail world={world} size="small" className="world-switch-thumb" />
      <span className="world-switch-text">
        {prefix && <span className="visually-hidden">{prefix} </span>}
        <span className="world-switch-name">{world.name}</span>
        <span className="world-switch-meta">{metaOf(world, Boolean(prefix))}</span>
      </span>
    </>
  );
}

/**
 * @param {{
 *   world: import('../../../core/api/contract.mjs').World|null,
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   onPick: (id: string) => void,
 *   onManage: () => void,
 *   compact?: boolean,
 * }} props
 *   El botón corta un nombre largo; completo sale en la lista y al pasar el puntero.
 *   compact: solo el dibujo (la barra lateral encogida). onPick: cambia de mundo. onManage: Mis mundos, para agregar o cambiar alguno.
 */
export default function WorldSwitch({ world, worlds, onPick, onManage, compact = false }) {
  const { open, close, buttonProps, menuProps } = useMenu({ align: 'start' });
  if (!world) {
    return (
      <button type="button" className="world-switch" title={compact ? t('Agrega uno para ver su mapa') : undefined} onClick={onManage}>
        {compact && <Icon name="plus" size={18} />}
        <span className="world-switch-text">
          <span className="world-switch-name">{t('Sin mundo')}</span>
          <span className="world-switch-meta">{t('Agrega uno para ver su mapa')}</span>
        </span>
        <Icon name="chevronsUpDown" size={16} color="var(--muted)" />
      </button>
    );
  }
  return (
    <>
      <button type="button" className="world-switch" title={world.name} data-spot="switch-world" {...buttonProps}>
        <WorldText world={world} prefix={t('Mundo actual:')} />
        <Icon name="chevronsUpDown" size={16} color="var(--muted)" />
      </button>
      {open &&
        createPortal(
          <div aria-label={t('Cambiar de mundo')} className="menu world-menu" {...menuProps}>
            <div className="world-menu-list">
              {worlds.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={w.id === world.id}
                  tabIndex={-1}
                  onClick={() => {
                    close();
                    if (w.id !== world.id) onPick(w.id);
                  }}
                >
                  <WorldText world={w} />
                  {w.id === world.id && <Icon name="check" size={16} color="var(--accent)" />}
                </button>
              ))}
            </div>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
                onManage();
              }}
            >
              <Icon name="worlds" size={24} art={32} />
              {t('Ir a Mis mundos')}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}
