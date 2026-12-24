// Panel de "Medir": cada punto con lo que mide el tramo que llega a él, el total y lo
// mismo en la otra dimensión (por el Nether ÷ 8, en la superficie × 8).
// Va en lugar del detalle mientras se mide (al lado del mapa o en el panel de abajo).

import { Glyph, Icon } from '../../map/icons.jsx';
import { MEASURE_GLYPH } from '../../map/MeasureLayer.jsx';
import { formatBlocks, measureRoute, otherDimension } from '../../map/measure.mjs';
import { isTouch } from './is-touch.js';
import { t } from '../../../../core/i18n/index.mjs';

const c = (axis, v) => `${axis}\u00a0${v}`;

/**
 * @param {{
 *   points: {x: number, z: number}[],
 *   dim: 'overworld'|'nether'|'end',
 *   onRemoveLast: () => void,
 *   onClear: () => void,
 *   onEnd: () => void,
 * }} props
 */
export default function MeasurePanel({ points, dim, onRemoveLast, onClear, onEnd }) {
  const { segments, total } = measureRoute(points);
  const other = otherDimension(total, dim);
  const touch = isTouch();

  return (
    <aside className="map-panel map-measure-panel" aria-label={t('Medir distancia')}>
      <div className="map-detail-head">
        <span className="map-detail-icon">
          <Glyph d={MEASURE_GLYPH} size={22} />
        </span>
        <div className="map-detail-title">
          <h2 tabIndex={-1}>{t('Medir distancia')}</h2>
          <p>{touch ? t('Toca el mapa para agregar puntos. Arrastra un punto para moverlo.') : t('Haz clic o toca el mapa para agregar puntos. Arrastra un punto para moverlo.')}</p>
        </div>
        <button type="button" className="map-icon-btn" aria-label={t('Terminar de medir')} title={t('Terminar')} onClick={onEnd}>
          <Icon name="close" size={18} />
        </button>
      </div>

      <div className="map-measure-total" aria-live="polite">
        <span className="map-label">{t('Total')}</span>
        <span className="map-measure-total-value">{formatBlocks(total)}</span>
        {other && (
          <span className="map-measure-other">
            {other.label}: <strong>{formatBlocks(other.blocks)}</strong>
          </span>
        )}
        <span className="map-measure-note">{t('En línea recta entre los puntos, sin contar la altura.')}</span>
      </div>

      {points.length === 0 ? (
        <p className="map-zone-hint">
          {touch ? t('Todavía no hay puntos. Toca el mapa, o una estructura, para poner el primero.') : t('Todavía no hay puntos. Haz clic en el mapa, o en una estructura, para poner el primero.')}
        </p>
      ) : (
        <ol className="map-measure-list">
          {points.map((p, i) => (
            <li key={i}>
              <span className="map-measure-num" data-first={i === 0 ? 'true' : undefined} aria-hidden="true">
                {i + 1}
              </span>
              <span className="map-measure-coords">
                <span className="map-sr-only">{t('Punto {i}:', { i: i + 1 })} </span>
                {c('X', p.x)} · {c('Z', p.z)}
              </span>
              <span className="map-measure-seg">
                {i === 0 ? (
                  t('Inicio')
                ) : (
                  <>
                    <span className="map-sr-only">{t('Tramo desde el punto {i}:', { i })} </span>
                    {formatBlocks(segments[i - 1].blocks)}
                  </>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
      {points.length === 1 && <p className="map-zone-hint">{t('Agrega otro punto para ver la distancia.')}</p>}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" disabled={!points.length} onClick={onRemoveLast}>
          {t('Quitar el último punto')}
        </button>
        <button type="button" className="map-btn-secondary" disabled={!points.length} onClick={onClear}>
          {t('Borrar todo')}
        </button>
      </div>
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onEnd}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
