// "Lo que anotaste solo está en este teléfono": un aviso que sale una vez (data-care.js).

import { useEffect, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { readStorage, writeStorage } from '../map/storage.js';
import { DATA_CARE_KEY, needsDataCare } from './data-care.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   notes: { marks: any[], markers: any[] },
 *   syncFolder: string|null|undefined,
 *   onNavigate: (screen: string, to?: object) => void,
 * }} props
 */
export default function DataCareNotice({ notes, syncFolder, onNavigate }) {
  const caps = useCapabilities();
  const [seen, setSeen] = useState(() => readStorage(DATA_CARE_KEY) !== null);
  const [unprotected, setUnprotected] = useState(false);
  const needed = needsDataCare({ phone: !caps.backups, syncFolder, seen, ...notes });

  useEffect(() => {
    if (!needed) return undefined;
    let alive = true;
    atlas.app
      .info()
      .then((info) => alive && setUnprotected(info.dataProtected === false))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [needed]);

  if (!needed || !unprotected) return null;

  function close() {
    writeStorage(DATA_CARE_KEY, '1');
    setSeen(true);
  }

  return (
    <aside className="data-care" aria-labelledby="data-care-title">
      <span id="data-care-title" className="strong">
        {t('Lo que anotaste solo está en este teléfono')}
      </span>
      <span className="small muted">
        {caps.googleDrive
          ? t('Si le falta espacio, el sistema podría borrarlo. Conecta tu cuenta de Google y queda una copia fuera.')
          : t('Si le falta espacio, el sistema podría borrarlo. Enciende la sincronización y queda una copia fuera.')}
      </span>
      <span className="notice-actions">
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            close();
            onNavigate('settings', { spot: 'syncFolder', returnTo: { screen: 'home', label: t('Inicio') } });
          }}
        >
          {t('Ir a Sincronización')}
        </button>
        <button type="button" className="btn btn-sm" onClick={close}>
          {t('Ahora no')}
        </button>
      </span>
    </aside>
  );
}
