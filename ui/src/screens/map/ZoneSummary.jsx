// "En esta zona" del panel de detalle: cuántas estructuras de cada tipo y cuántos marcadores
// de cada categoría hay en lo que se ve, con sus íconos. Tocar un tipo despliega sus
// estructuras, de la más cercana a la más lejana, para ir a una; el botón del ojo, aparte, lo oculta
// o lo muestra en el mapa (el mismo filtro de "Filtros"). Desde dónde se mide se dice una vez, arriba.
// Un tipo que ocultas desde aquí se queda en su lugar (como "Oculto") para que lo puedas
// volver a mostrar; los demás tipos ocultos salen abajo como botones chicos. Al mostrar uno,
// su renglón espera un momento a que lleguen sus números (KEEP_MS) antes de irse si no hay.
// La lista de una por una de todos los tipos (children) queda en "Ver la lista".

import { useEffect, useId, useRef, useState } from 'react';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerIconArt } from '../../map/MarkerBadge.jsx';
import { visibleOfType } from '../../map/map-search.mjs';
import { markerIconId } from '../../map/marker-style.mjs';
import { countByCategory, countByType, isUnreliable } from '../../map/type-filter.mjs';
import { typeInfo } from '../../map/structure-types.mjs';
import { measuredFromText, zoneTitle } from '../../map/zone-text.mjs';
import ItemButton from './ItemButton.jsx';
import { compareText, t } from '../../../../core/i18n/index.mjs';

const KEEP_MS = 2500;
/** Estructuras de un tipo que se listan al desplegarlo. */
const TYPE_LIST_LIMIT = 20;

/** Un tipo: el renglón que se despliega y, aparte, el ojo que lo oculta o lo muestra. */
function TypeRow({ type, label, count, on, open, onToggleOpen, onToggleVisible, items, from, selectedKey, onPick }) {
  const listId = useId();
  const eyeLabel = on ? t('Ocultar en el mapa: {label}', { label }) : t('Mostrar en el mapa: {label}', { label });
  // Con «Mis estructuras», de un tipo apagado siguen a la vista las que marcaste.
  const seen = on || count > 0;
  const listed = seen && open ? visibleOfType(items, type, from) : [];
  return (
    <li className="map-type" data-off={seen ? undefined : 'true'}>
      <div className="map-type-row">
        <button type="button" className="map-type-main" aria-expanded={seen && open} aria-controls={listed.length ? listId : undefined} disabled={count === 0} onClick={onToggleOpen}>
          <span className="map-toggle-icon" aria-hidden="true">
            <StructureIcon type={type} size={32} />
          </span>
          <span className="map-toggle-text">
            <span className="map-toggle-label">{label}</span>
            {!on && <span className="map-toggle-hint">{seen ? t('Solo las que marcaste') : t('Oculto en el mapa')}</span>}
          </span>
          {seen && <span className="map-toggle-count">{count}</span>}
          {count > 0 && (
            <span className="map-type-chevron" aria-hidden="true">
              <Icon name="down" size={16} />
            </span>
          )}
        </button>
        <button type="button" className="map-type-eye" aria-label={eyeLabel} title={eyeLabel} onClick={onToggleVisible}>
          <Icon name={on ? 'eye' : 'eye_off'} size={20} />
        </button>
      </div>
      {listed.length > 0 && (
        <div className="map-type-list" id={listId}>
          <ul className="map-zone-list" aria-label={label}>
            {listed.slice(0, TYPE_LIST_LIMIT).map(({ item }) => (
              <li key={item.key}>
                <ItemButton item={item} selected={selectedKey === item.key} onPick={onPick} from={from} inType />
              </li>
            ))}
          </ul>
          {listed.length > TYPE_LIST_LIMIT && <p className="map-zone-hint">{t('Se muestran las {count} más cercanas. Acércate para ver el resto.', { count: TYPE_LIST_LIMIT })}</p>}
        </div>
      )}
    </li>
  );
}

/**
 * @param {{
 *   items: import('../../map/marks.mjs').StructureItem[],
 *   markers: { category: string }[],
 *   typeFilter: { types: string[], enabled: Set<string>, farTypes: Set<string>, onlyMarked?: boolean, onToggle: (type: string) => void } | null,
 *   statusFiltered: boolean,
 *   from: ReturnType<typeof import('../../map/zone-text.mjs').measureFrom>,
 *   titled?: boolean,
 *   selectedKey: string|null,
 *   onPick: (item: import('../../map/marks.mjs').StructureItem) => void,
 *   onAllMarkers?: () => void,
 *   onPickMany?: () => void,
 *   children: import('react').ReactNode,
 * }} props
 *   from: desde dónde se miden las distancias. titled: false si su título ya se lee arriba (la manija del
 *   panel, en una ventana chica): queda solo para el lector de pantalla.
 *   selectedKey: la estructura elegida (StructureItem.key). onPick: ir a una de la lista. onPickMany: abre
 *   "Marcar varias".
 *   typeFilter.onlyMarked: un mundo hecho a mano, donde solo se ven las que ya marcaste.
 */
export default function ZoneSummary({ items, markers, typeFilter, statusFiltered, from, titled = true, selectedKey, onPick, onAllMarkers, onPickMany, children }) {
  const titleId = useId();
  const titleRef = useRef(null);
  // Tipos que ocultaste desde aquí, con cuántos había (para que no cambien de lugar).
  const [kept, setKept] = useState(() => new Map());
  const [openTypes, setOpenTypes] = useState(() => new Set());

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

  // Un tipo que volviste a mostrar y ya tiene sus números deja de necesitar su lugar guardado.
  useEffect(() => {
    if (!enabled || !kept.size) return;
    const stale = [...kept.keys()].filter((type) => enabled.has(type) && counts.has(type));
    if (!stale.length) return;
    setKept((k) => {
      const next = new Map(k);
      for (const type of stale) next.delete(type);
      return next;
    });
  });

  const rows = [...counted.map((r) => ({ ...r, sortCount: r.count }))];
  for (const [type, last] of kept) {
    if (!counts.has(type)) rows.push({ type, label: typeInfo(type).label, count: 0, sortCount: last });
  }
  rows.sort((a, b) => b.sortCount - a.sortCount || compareText(a.label, b.label));

  const hidden = typeFilter ? typeFilter.types.filter((type) => !enabled.has(type) && !kept.has(type) && !counts.has(type)) : [];
  const far = typeFilter ? typeFilter.types.filter((type) => typeFilter.farTypes.has(type)) : [];
  const categories = countByCategory(markers);
  const onlyMarked = Boolean(typeFilter?.onlyMarked);

  // Si el botón tocado desaparece, el foco se queda en el título de la zona.
  const keepFocus = () =>
    requestAnimationFrame(() => {
      const a = document.activeElement;
      if (!a || a === document.body) titleRef.current?.focus({ preventScroll: true });
    });

  function toggleVisible(type) {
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

  const toggleOpen = (type) =>
    setOpenTypes((s) => {
      const next = new Set(s);
      if (!next.delete(type)) next.add(type);
      return next;
    });

  return (
    <section className="map-zone" aria-labelledby={titleId}>
      <h3 id={titleId} ref={titleRef} tabIndex={-1} className={titled ? 'map-zone-title' : 'map-sr-only'}>
        {zoneTitle({ items, markers, farTypes: typeFilter?.farTypes ?? null, filtered: statusFiltered, onlyMarked })}
      </h3>
      {onlyMarked && <p className="map-zone-hint">{t('Este mundo no salió de su semilla, así que las estructuras que se calculan con ella no se muestran. Se prenden en Filtros.')}</p>}
      {statusFiltered && <p className="map-zone-hint">{t('Algunos estados están apagados. Se prenden en Filtros.')}</p>}

      {items.length + markers.length > 0 && (
        <div className="map-zone-bar">
          {from && (
            <p className="map-zone-hint map-zone-from">
              <Icon name={from.me ? 'here' : 'target'} size={14} />
              {measuredFromText(from)}
            </p>
          )}
          {onPickMany && items.length > 1 && (
            <button type="button" className="map-btn-ghost map-zone-pick" onClick={onPickMany}>
              <Icon name="pick" size={20} />
              {t('Elegir varias')}
            </button>
          )}
        </div>
      )}

      {rows.length > 0 && (
        <ul className="map-zone-types" aria-label={t('Por tipo')}>
          {rows.map((r) => (
            <TypeRow
              key={r.type}
              type={r.type}
              label={r.label}
              count={r.count}
              on={enabled ? enabled.has(r.type) : true}
              open={openTypes.has(r.type)}
              onToggleOpen={() => toggleOpen(r.type)}
              onToggleVisible={() => toggleVisible(r.type)}
              items={items}
              from={from}
              selectedKey={selectedKey}
              onPick={onPick}
            />
          ))}
        </ul>
      )}

      {categories.length > 0 && (
        <ul className="map-zone-cats" aria-label={t('Mis marcadores por categoría')}>
          {categories.map((c) => (
            <li key={c.category} className="map-zone-cat">
              <MarkerIconArt icon={markerIconId(null, c.category)} size={16} />
              <span>{c.label}</span>
              <strong>{c.count}</strong>
            </li>
          ))}
        </ul>
      )}

      {onAllMarkers && (
        <button type="button" className="map-btn-secondary map-zone-all" onClick={onAllMarkers}>
          <Icon name="pin" size={18} />
          {t('Ver todos mis marcadores')}
        </button>
      )}

      {far.length > 0 && (
        <p className="map-zone-hint map-zone-icons">
          <span>{t('Acércate para ver:')}</span>
          {far.map((type) => (
            <span key={type} className="map-zone-mini" title={typeInfo(type).label}>
              <StructureIcon type={type} size={16} />
              <span className="map-sr-only">{typeInfo(type).label}</span>
            </span>
          ))}
        </p>
      )}

      {hidden.length > 0 && (
        <div className="map-zone-hidden">
          <span className="map-zone-hint" id={`${titleId}-hidden`}>
            {t('Ocultos en el mapa:')}
          </span>
          <div className="map-zone-hidden-list" role="group" aria-labelledby={`${titleId}-hidden`}>
            {hidden.map((type) => {
              const label = typeInfo(type).label;
              const show = isUnreliable(type) ? t('Mostrar en el mapa: {label} (poco confiable)', { label }) : t('Mostrar en el mapa: {label}', { label });
              return (
                <button
                  key={type}
                  type="button"
                  className="map-zone-show"
                  aria-label={show}
                  title={show}
                  onClick={() => showHidden(type)}
                >
                  <StructureIcon type={type} size={28} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <details className="map-zone-more">
        <summary>{t('Ver la lista ({count})', { count: items.length + markers.length })}</summary>
        {children}
      </details>
    </section>
  );
}
