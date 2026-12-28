// Lo que mide y lo que tiene adentro una zona. Lo comparten el panel para dibujarla (ZoneToolPanel.jsx) y su
// detalle (ZoneDetail.jsx).

import { useId, useState } from 'react';
import { zoneSize } from '../../../../core/zones/area.mjs';
import { formatNumber, t, tn } from '../../../../core/i18n/index.mjs';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { formatBlocks } from '../../map/measure.mjs';
import { markerKindText } from '../../map/detail-text.mjs';
import { countByType } from '../../map/type-filter.mjs';
import { typeInfo } from '../../map/structure-types.mjs';
import { markerName } from '../../map/tool-text.js';
import { chunksText, sizeText } from '../../map/zone-tool.mjs';
import ItemButton, { axis } from './ItemButton.jsx';

/** Lo que se lista de una vez; lo demás, con "Ver más". */
const FEW = 6;
const PAGE = 60;

/** @param {{ zone: import('../../map/zone-templates.mjs').Zone }} props */
export function ZoneMeasures({ zone }) {
  const { width, depth, blocks, chunks } = zoneSize(zone);
  const round = zone.area.shape === 'circle';
  return (
    <div className="zone-facts">
      <strong className="zone-facts-size">{sizeText(zone)}</strong>
      <span className="zone-facts-note">{round ? t('{n} bloques de lado a lado', { n: formatNumber(width) }) : t('este a oeste × norte a sur, en bloques')}</span>
      <dl className="zone-facts-list">
        <div>
          <dt>{tn(blocks, 'Bloque', 'Bloques')}</dt>
          <dd>{formatNumber(blocks)}</dd>
        </div>
        <div>
          <dt>{tn(chunks, 'Chunk que toca', 'Chunks que toca')}</dt>
          <dd>{formatNumber(chunks)}</dd>
        </div>
      </dl>
      <span className="map-sr-only">{t('Mide {width} por {depth} bloques', { width: formatNumber(width), depth: formatNumber(depth) })}</span>
    </div>
  );
}

/** Lo mismo en un renglón, con lo que hay adentro: para ver mientras se dibuja. */
export function ZoneBrief({ zone, inside }) {
  const { blocks, chunks } = zoneSize(zone);
  return (
    <div className="zone-facts zone-brief">
      <strong className="zone-facts-size">{sizeText(zone)}</strong>
      <span className="zone-facts-note">{[formatBlocks(blocks), chunksText(chunks)].join(' · ')}</span>
      <ZoneInsideCount inside={inside} />
    </div>
  );
}

/** Cuántas de cada tipo, con sus íconos: se lee de un vistazo. */
function ZoneInsideCount({ inside }) {
  const types = countByType(inside.items);
  const nothing = !types.length && !inside.markers.length;
  return (
    <div className="zone-inside-count" role="group" aria-label={t('Qué hay adentro')}>
      <span className="map-label">{t('Qué hay adentro')}</span>
      {nothing ? (
        <span className="map-zone-hint">{t('Nada de lo que tienes prendido en Filtros.')}</span>
      ) : (
        <ul>
          {inside.markers.length > 0 && (
            <li title={t('Mis marcadores')}>
              <Icon name="pin" size={20} />
              <strong>{formatNumber(inside.markers.length)}</strong>
              <span className="map-sr-only">{t('Mis marcadores')}</span>
            </li>
          )}
          {types.map(({ type, count }) => (
            <li key={type} title={typeInfo(type).label}>
              <StructureIcon type={type} size={24} />
              <strong>{formatNumber(count)}</strong>
              <span className="map-sr-only">{typeInfo(type).label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Todo lo que hay adentro, para ir a cada cosa.
 * @param {{
 *   inside: ReturnType<typeof import('./use-zone-contents.js').useZoneContents>,
 *   onPickItem: (item: object) => void,
 *   onPickMarker: (marker: object) => void,
 * }} props
 */
export function ZoneInsideList({ inside, onPickItem, onPickMarker }) {
  const id = useId();
  const [limit, setLimit] = useState(FEW);
  const { items, markers, farTypes } = inside;
  const total = items.length + markers.length;
  const shownMarkers = markers.slice(0, limit);
  const shownItems = items.slice(0, limit - shownMarkers.length);
  const left = total - shownMarkers.length - shownItems.length;
  return (
    <section className="map-inside" aria-labelledby={id}>
      <h3 id={id} className="map-label">
        {total ? t('Qué hay adentro ({count})', { count: formatNumber(total) }) : t('Qué hay adentro')}
      </h3>
      {!total && <p className="map-zone-hint">{t('Nada de lo que tienes prendido en Filtros.')}</p>}
      {total > 0 && (
        <ul className="map-zone-list">
          {shownMarkers.map((m) => (
            <li key={m.id}>
              <button type="button" className="map-zone-item" onClick={() => onPickMarker(m)}>
                <MarkerChip marker={m} />
                <span className="map-zone-text">
                  <span className="map-zone-name">{markerName(m)}</span>
                  <span className="map-zone-meta">{[markerKindText(m), axis('X', m.x), axis('Z', m.z)].join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
          {shownItems.map((it) => (
            <li key={it.key}>
              <ItemButton item={it} selected={false} onPick={onPickItem} />
            </li>
          ))}
        </ul>
      )}
      {left > 0 && (
        <button type="button" className="map-btn-secondary map-inside-more" onClick={() => setLimit((n) => n + PAGE)}>
          {t('Ver {n} más', { n: formatNumber(Math.min(left, PAGE)) })}
        </button>
      )}
      {farTypes.size > 0 && <p className="map-inside-note">{t('Es una zona muy grande: aquí solo se cuentan los tipos de estructura que se ven de lejos.')}</p>}
    </section>
  );
}
