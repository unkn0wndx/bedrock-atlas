// Avisos de algo que no se pudo guardar, entre el encabezado y el mapa: así no los tapa el
// panel de detalle. Se quedan hasta que se cierran o el reintento sale bien.

import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../map/icons.jsx';
import { rescueFocus } from './rescue-focus.js';

function Alert({ text, onRetry, onClose }) {
  const [busy, setBusy] = useState(false);
  async function retry() {
    if (busy) return;
    setBusy(true);
    await onRetry();
    setBusy(false);
  }
  return (
    <div className="map-alert">
      <Icon name="warning" size={18} />
      <span className="map-alert-text">{text}</span>
      {onRetry && (
        <button type="button" className="map-btn-secondary" aria-disabled={busy || undefined} onClick={retry}>
          {busy ? 'Reintentando…' : 'Reintentar'}
        </button>
      )}
      <button type="button" className="map-icon-btn" aria-label="Cerrar aviso" title="Cerrar" onClick={onClose}>
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** @param {{ alerts: import('./use-notices.js').MapAlert[] }} props */
export default function MapAlerts({ alerts }) {
  const countRef = useRef(0);
  useEffect(() => {
    if (alerts.length < countRef.current) rescueFocus();
    countRef.current = alerts.length;
  }, [alerts.length]);
  return (
    <div role="alert" className="map-alerts">
      {alerts.map((a) => (
        <Alert key={a.id} {...a} />
      ))}
    </div>
  );
}
