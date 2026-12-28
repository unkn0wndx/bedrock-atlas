// Lo que una zona guardada tiene de más que un marcador: lo que mide, lo que hay adentro y cómo cambiarla. Va
// dentro del detalle de su marcador (MarkerDetail en DetailPanel.jsx), debajo del título; su nota, sus fotos,
// ocultarla y borrarla son las de cualquier marcador.

import { Icon } from '../../map/icons.jsx';
import { t } from '../../../../core/i18n/index.mjs';
import { useZoneContents } from './use-zone-contents.js';
import { ZoneInsideList, ZoneMeasures } from './ZoneFacts.jsx';

/**
 * @param {{
 *   marker: import('../../../../core/api/contract.mjs').Marker & { area: object },
 *   contents: Omit<Parameters<typeof useZoneContents>[0], 'zone'|'zoneId'>,
 *   onReshape?: (marker: object) => void,
 *   onShowWhole: (marker: object) => void,
 *   onRemoveArea: (marker: object) => void,
 *   onPickItem: (item: object) => void,
 *   onPickMarker: (marker: object) => void,
 * }} props
 */
export default function ZoneDetail({ marker, contents, onReshape, onShowWhole, onRemoveArea, onPickItem, onPickMarker }) {
  const inside = useZoneContents({ ...contents, zone: marker, zoneId: marker.id });
  return (
    <>
      <ZoneMeasures zone={marker} />
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onShowWhole(marker)}>
          <Icon name="target" size={18} />
          {t('Ver completa en el mapa')}
        </button>
        <button type="button" className="map-btn-secondary" onClick={() => onReshape(marker)}>
          <Icon name="shape_free" size={18} art={16} />
          {t('Cambiar forma')}
        </button>
      </div>
      <ZoneInsideList inside={inside} onPickItem={onPickItem} onPickMarker={onPickMarker} />
      <button type="button" className="zone-link" onClick={() => onRemoveArea(marker)}>
        {t('Quitar la zona y dejar solo el marcador')}
      </button>
    </>
  );
}
