// "En esta zona" del panel de detalle: cuántas estructuras de cada tipo y cuántos marcadores
// de cada categoría hay en lo que se ve, con sus íconos. Cada tipo es también un filtro (el
// mismo de "Filtros" sobre el mapa): tocarlo lo oculta del mapa y tocarlo otra vez lo muestra.
// Un tipo que ocultas desde aquí se queda en su lugar (como "Oculto") para que lo puedas
// volver a prender; los demás tipos ocultos salen abajo como botones chicos. Al prender uno,
// su renglón espera un momento a que lleguen sus números (KEEP_MS) antes de irse si no hay.
// La lista de una por una (children) queda en "Ver la lista".

import { useEffect, useId, useRef, useState } from 'react';
import { StructureIcon } from '../../map/icons.jsx';
import { MarkerIconArt } from '../../map/MarkerBadge.jsx';
import { markerIconId } from '../../map/marker-style.mjs';
import { isUnreliable, countByCategory, countByType } from '../../map/type-filter.mjs';
import { typeInfo } from '../../map/structure-types.mjs';
import { ToggleTile } from './StructureFilter.jsx';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const KEEP_MS = 2500;

/**
 * @param {{
 *   items: { type: string }[],
 *   markers: { category: string }[],
 *   typeFilter: { types: string[], enabled: Set<string>, farTypes: Set<string>, onToggle: (type: string) => void } | null,
 *   statusFiltered: boolean,
 *   children: import('react').ReactNode,
 * }} props
 */
export default function ZoneSummary({ items, markers, typeFilter, statusFiltered, children }) {
  const titleId = useId();
  const titleRef = useRef(null);
  // Tipos que ocultaste desde aquí, con cuántos había (para que no cambien de lugar).
  const [kept, setKept] = useState(() => new Map());

  const counted = countByType(items);
  const enabled = typeFilter?.enabled ?? null;
  const counts = new Map(counted.map((r) => [r.type, r.count]));

  const timers = useRef(new Map());
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const forgetLater = (type) => {
    clearTimeout(timers.current.get(type));
    timers.current.set(
      type,
      setTimeout(() => {
        timers.current.delete(type);
        setKept((k) => {
          if (!k.has(type)) return k;
          const next = new Map(k);
          next.delete(type);
          return next;
        });
      }, KEEP_MS),
    );
  };

  // Un tipo que volviste a prender y ya tiene sus números deja de necesitar su lugar guardado.
  useEffect(() => {
    if (!enabled || !kept.size) return;
    const stale = [...kept.keys()].filter((t) => enabled.has(t) && counts.has(t));
    if (!stale.length) return;
    setKept((k) => {
      const next = new Map(k);
      for (const t of stale) next.delete(t);
      return next;
    });
  });

  const rows = [...counted.map((r) => ({ ...r, sortCount: r.count }))];
  for (const [type, last] of kept) {
    if (!counts.has(type)) rows.push({ type, label: typeInfo(type).label, count: 0, sortCount: last });
  }
  rows.sort((a, b) => b.sortCount - a.sortCount || a.label.localeCompare(b.label, 'es'));

  const hidden = typeFilter ? typeFilter.types.filter((t) => !enabled.has(t) && !kept.has(t)) : [];
  const far = typeFilter ? typeFilter.types.filter((t) => typeFilter.farTypes.has(t)) : [];
  const categories = countByCategory(markers);

  // Si el botón tocado desaparece, el foco se queda en el título de la zona.
  const keepFocus = () =>
    requestAnimationFrame(() => {
      const a = document.activeElement;
      if (!a || a === document.body) titleRef.current?.focus({ preventScroll: true });
    });

  function toggleRow(type) {
    if (!typeFilter) return;
    if (enabled.has(type)) {
      clearTimeout(timers.current.get(type));
      setKept((k) => new Map(k).set(type, counts.get(type) ?? k.get(type) ?? 0));
    } else {
      forgetLater(type);
    }
    typeFilter.onToggle(type);
    keepFocus();
  }

  function showHidden(type) {
    setKept((k) => new Map(k).set(type, 0));
    forgetLater(type);
    typeFilter.onToggle(type);
    keepFocus();
  }

  return (
    <section className="map-zone" aria-labelledby={titleId}>
      <h3 id={titleId} ref={titleRef} tabIndex={-1} className="map-zone-title">
        En esta zona: {plural(items.length, 'estructura', 'estructuras')}
        {markers.length > 0 && ` y ${plural(markers.length, 'marcador', 'marcadores')}`}
        {statusFiltered && ' (con filtro)'}
      </h3>
      {statusFiltered && <p className="map-zone-hint">Algunos estados están ocultos. Cámbialo en la leyenda, abajo del mapa.</p>}

      {rows.length > 0 && (
        <ul className="map-zone-types" aria-label="Por tipo. Toca un tipo para ocultarlo o mostrarlo en el mapa.">
          {rows.map((r) => {
            const on = enabled ? enabled.has(r.type) : true;
            return (
              <li key={r.type}>
                <ToggleTile
                  icon={<StructureIcon type={r.type} size={32} />}
                  label={r.label}
                  on={on}
                  count={on ? r.count : null}
                  hint={on ? null : 'Oculto en el mapa'}
                  title={on ? `Ocultar en el mapa: ${r.label}` : `Mostrar en el mapa: ${r.label}`}
                  onClick={() => toggleRow(r.type)}
                />
              </li>
            );
          })}
        </ul>
      )}

      {categories.length > 0 && (
        <ul className="map-zone-cats" aria-label="Mis marcadores por categoría">
          {categories.map((c) => (
            <li key={c.category} className="map-zone-cat">
              <MarkerIconArt icon={markerIconId(null, c.category)} size={16} />
              <span>{c.label}</span>
              <strong>{c.count}</strong>
            </li>
          ))}
        </ul>
      )}

      {far.length > 0 && (
        <p className="map-zone-hint map-zone-icons">
          <span>Acércate para ver:</span>
          {far.map((t) => (
            <span key={t} className="map-zone-mini" title={typeInfo(t).label}>
              <StructureIcon type={t} size={16} />
              <span className="map-sr-only">{typeInfo(t).label}</span>
            </span>
          ))}
        </p>
      )}

      {hidden.length > 0 && (
        <div className="map-zone-hidden">
          <span className="map-zone-hint" id={`${titleId}-hidden`}>
            Ocultos en el mapa:
          </span>
          <div className="map-zone-hidden-list" role="group" aria-labelledby={`${titleId}-hidden`}>
            {hidden.map((t) => {
              const label = typeInfo(t).label;
              const warn = isUnreliable(t) ? ' (poco confiable)' : '';
              return (
                <button
                  key={t}
                  type="button"
                  className="map-zone-show"
                  aria-label={`Mostrar en el mapa: ${label}${warn}`}
                  title={`Mostrar en el mapa: ${label}${warn}`}
                  onClick={() => showHidden(t)}
                >
                  <StructureIcon type={t} size={16} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <details className="map-zone-more">
        <summary>Ver la lista ({items.length + markers.length})</summary>
        {children}
      </details>
    </section>
  );
}
