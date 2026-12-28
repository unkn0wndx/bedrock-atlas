// "Qué hay adentro" de la estructura elegida: lo que dice el cálculo del motor (en el worker) y, si
// se sabe dónde queda algo, un botón para verlo en el mapa y otro para copiar sus coordenadas. Qué
// se dice de cada tipo está en ui/src/map/inside.mjs.

import { useEffect, useId, useState } from 'react';
import { INSIDE_TYPES, describeInside, insideKnown } from '../../map/inside.mjs';
import { Icon } from '../../map/icons.jsx';
import { ShipBadge } from '../../map/PinImage.jsx';
import { axis } from './ItemButton.jsx';
import { t } from '../../../../core/i18n/index.mjs';

/** Antes que las estructuras del mapa: es lo que se acaba de tocar. */
const PRIORITY = -120;
/** Una aldea puede tener más de diez casas: se ven las primeras y las demás se piden. */
const FEW_PLACES = 3;

/** Lo que dio el motor: null mientras calcula, { details } o { error }. */
function useDetails(client, world, dim, item, wanted) {
  const { type, predX: x, predZ: z } = item;
  const key = `inside|${world.genVersion}|${world.seed}|${dim}|${type}|${x}|${z}`;
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!client || !wanted) return undefined;
    let live = true;
    const put = (value) => live && setState({ key, ...value });
    client.call('details', { world, dim, type, positions: [{ x, z }] }, { priority: PRIORITY, key }).then(
      (list) => list && put({ details: list[0] }),
      (err) => put({ error: String(err?.message ?? err) }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, wanted, key]);
  return state?.key === key ? state : null;
}

function Place({ place, onShow, onCopy }) {
  const { label, x, y, z } = place;
  return (
    <li className="map-inside-place">
      <span className="map-inside-place-text">
        <span>{label}</span>
        <span className="map-inside-coords">{[axis('X', x), y === null ? null : axis('Y', y), axis('Z', z)].filter(Boolean).join(' · ')}</span>
      </span>
      <button type="button" className="map-icon-btn" aria-label={t('Ver en el mapa: {place}', { place: label })} title={t('Ver en el mapa')} onClick={() => onShow(place)}>
        <Icon name="target" size={18} />
      </button>
      <button type="button" className="map-icon-btn" aria-label={t('Copiar coordenadas: {place}', { place: label })} title={t('Copiar coordenadas')} onClick={() => onCopy(x, y, z)}>
        <Icon name="copy" size={18} />
      </button>
    </li>
  );
}

/**
 * @param {{
 *   client: import('../../map/engine-client.mjs').EngineClient|null,
 *   world: { seed: string, genVersion: string },
 *   dim: 'overworld'|'nether'|'end',
 *   item: import('../../map/marks.mjs').StructureItem,
 *   onShow: (place: import('../../map/inside.mjs').InsidePlace) => void,
 *   onCopy: (x: number, y: number|null, z: number) => void,
 * }} props
 */
export default function InsideSection({ client, world, dim, item, onShow, onCopy }) {
  const id = useId();
  // De una que no existe, que agregaste o que el mapa ya no predice, el cálculo no dice nada.
  const wanted = INSIDE_TYPES.includes(item.type) && insideKnown(world.genVersion) && !item.orphan && !item.added && item.status !== 'missing';
  const state = useDetails(client, world, dim, item, wanted);
  const [all, setAll] = useState(false);
  if (!wanted) return null;

  const inside = state && !state.error ? describeInside(item.type, state.details) : null;
  const places = inside ? (all ? inside.places : inside.places.slice(0, FEW_PLACES)) : [];
  const more = inside ? inside.places.length - places.length : 0;
  return (
    <section className="map-inside" aria-labelledby={id}>
      <h3 id={id} className="map-label">
        {t('Qué hay adentro')}
      </h3>
      {!state && <p className="map-inside-fact">{t('Calculando…')}</p>}
      {state?.error && <p className="map-inside-fact">{t('No se pudo calcular qué hay adentro: {error}', { error: state.error })}</p>}
      {inside?.facts.map((f) => (
        <p key={f.id} className="map-inside-fact">
          {f.id === 'ship' && inside.places.length > 0 && <ShipBadge />}
          {f.text}
        </p>
      ))}
      {places.length > 0 && (
        <ul className="map-inside-places">
          {places.map((p) => (
            <Place key={p.id} place={p} onShow={onShow} onCopy={onCopy} />
          ))}
        </ul>
      )}
      {(more > 0 || all) && (
        <button type="button" className="map-btn-secondary map-inside-more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? t('Ver menos') : t('Ver {n} más', { n: more })}
        </button>
      )}
      {inside?.note && <p className="map-inside-note">{item.moved && inside.places.length > 0 ? t('Sale del cálculo, sin contar la posición que corregiste.') : inside.note}</p>}
    </section>
  );
}
