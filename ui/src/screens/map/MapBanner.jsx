// El aviso entre el encabezado y el mapa: que el mundo no salió de su semilla o que su mapa real no
// está en este dispositivo. Qué dice en cada caso: ui/src/map/real-text.mjs.

import { useCapabilities } from '../../api/capabilities.js';
import { useSyncStatus } from '../../components/sync-status.js';
import { Icon } from '../../map/icons.jsx';
import { mapNotice } from '../../map/real-text.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{ custom: boolean, real: import('./use-real-map.js').RealMapState, on: boolean, canLink: boolean, onLink: () => void }} props
 */
export default function MapBanner({ custom, real, on, canLink, onLink }) {
  const { sync: canSync } = useCapabilities();
  const { status } = useSyncStatus();
  const notice = mapNotice({ custom, real, on, canLink, canSync, sync: status });
  if (!notice) return null;
  return (
    <div className="map-banner" role="note">
      <Icon name="warning" size={16} />
      <p>
        {notice.text}
        {notice.more && ` ${notice.more}`}
      </p>
      {notice.link && (
        <button type="button" className="map-btn-secondary" onClick={onLink}>
          {t('Usar el mapa de una copia')}
        </button>
      )}
    </div>
  );
}
