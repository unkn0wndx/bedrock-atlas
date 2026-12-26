// Dónde te quedaste, leído del mundo de esta PC (worlds.player): se pone solo si todavía no hay "Tú" en
// el mapa; si ya hay, se ofrece. También la cama, para ir o guardarla. Es lo de la última vez que el
// juego guardó, así que siempre dice hace cuánto.

import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTimeAgo } from '../../components/format.js';
import { bedMarker, bedName, isSamePlace } from '../../map/here-tool.mjs';
import { Icon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import { axis } from './ItemButton.jsx';
import { t } from '../../../../core/i18n/index.mjs';

const placeText = (p) => `${axis('X', p.x)} · ${axis('Z', p.z)} (${DIM_LABELS()[p.dim]})`;

/**
 * @param {{
 *   read: () => Promise<import('../../../../core/api/contract.mjs').WorldPlayer|null>,
 *   me: import('../../map/map-tools.mjs').Place|null,
 *   dest: import('../../map/map-tools.mjs').Destination|null,
 *   markers: import('../../../../core/api/contract.mjs').Marker[],
 *   onFound: (place: import('../../map/map-tools.mjs').Place) => void,
 *   onHere: (point: { x: number, z: number }, dim: string) => void,
 *   onBed: (bed: import('../../map/map-tools.mjs').Place) => void,
 *   onSaveBed: (marker: object) => void,
 * }} props
 *   onFound: se leyó y no había "Tú". onHere: lo mismo que escribirla.
 */
export default function HereFromGame({ read, me, dest, markers, onFound, onHere, onBed, onSaveBed }) {
  const [state, setState] = useState({ loading: true, player: null, error: null });
  const latest = useRef(null);
  latest.current = { me, onFound };
  const load = useCallback(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    read().then(
      (player) => {
        if (!alive) return;
        setState({ loading: false, player, error: null });
        if (player && !latest.current.me) latest.current.onFound({ dim: player.dim, x: player.x, z: player.z });
      },
      (err) => alive && setState({ loading: false, player: null, error: String(err?.message ?? err) }),
    );
    return () => {
      alive = false;
    };
  }, [read]);
  useEffect(load, [load]);

  const { loading, player, error } = state;
  if (loading && !player && !error) return <p className="map-tool-note">{t('Leyendo dónde te quedaste en el juego…')}</p>;
  if (error) {
    return (
      <div className="map-here-game">
        <p className="map-tool-note" role="alert">
          {error}
        </p>
        <button type="button" className="map-btn-secondary" onClick={load}>
          {t('Reintentar')}
        </button>
      </div>
    );
  }
  if (!player) return <p className="map-tool-note">{t('El juego todavía no guarda dónde estás en este mundo, o el mundo ya no está en esta PC.')}</p>;

  const { bed } = player;
  const there = isSamePlace(me, player);
  const saved = bed && markers.some((m) => isSamePlace(m, bed, 2));
  return (
    <div className="map-here-game">
      <p className="map-tool-note">
        {there
          ? t('Es donde te quedaste en el juego: lo guardó {when}.', { when: formatTimeAgo(player.savedAt) })
          : t('En el juego te quedaste en {place}. Lo guardó {when}.', { place: placeText(player), when: formatTimeAgo(player.savedAt) })}{' '}
        <button type="button" className="map-here-again" disabled={loading} onClick={load}>
          {t('Leer otra vez')}
        </button>
      </p>
      {!there && (
        <button type="button" className="map-btn-secondary" onClick={() => onHere({ x: player.x, z: player.z }, player.dim)}>
          <Icon name="here" size={18} />
          {t('Ponerme ahí')}
        </button>
      )}
      {bed && (
        <div className="map-here-bed">
          <MarkerChip marker={bedMarker(bed)} />
          <span>
            <strong>{bedName(bed.dim)}</strong>
            {placeText(bed)}
          </span>
          {!isSamePlace(dest, bed) && (
            <button type="button" className="map-icon-btn" aria-label={t('Ir a: {name}', { name: bedName(bed.dim) })} title={t('Cómo llegar')} onClick={() => onBed(bed)}>
              <Icon name="target" size={18} />
            </button>
          )}
          {!saved && (
            <button type="button" className="map-icon-btn" aria-label={t('Guardar como marcador: {name}', { name: bedName(bed.dim) })} title={t('Guardar como marcador')} onClick={() => onSaveBed(bedMarker(bed))}>
              <Icon name="pin" size={18} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
