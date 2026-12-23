// Filtros del mapa: un botón arriba a la izquierda ("Filtros · 14 de 18 estructuras") que
// abre un panel con un botón por tipo de estructura de esta dimensión (ícono y nombre) y
// otros para mis marcadores, el spawn, los chunks de slimes y la cuadrícula.
// El panel no tapa el mapa todo el tiempo: se cierra con Esc, con la X, tocando afuera o con
// el botón Atrás del teléfono. Estilos en map-filters.css.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import { Glyph, ICONS, Icon, StructureIcon } from '../../map/icons.jsx';
import { typeInfo } from '../../map/structure-types.mjs';

/**
 * Botón que prende o apaga una capa: ícono, nombre, un aviso opcional y una palomita (o el
 * número de la zona). Prendido: borde de acento y palomita; apagado: borde punteado y tenue.
 */
export function ToggleTile({ icon, label, on, hint, count, title, warn, onClick, buttonRef }) {
  return (
    <button
      ref={buttonRef}
      type="button"
      className="map-toggle"
      aria-pressed={Boolean(on)}
      data-warn={warn ? 'true' : undefined}
      title={title}
      onClick={onClick}
    >
      <span className="map-toggle-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="map-toggle-text">
        <span className="map-toggle-label">{label}</span>
        {hint && <span className="map-toggle-hint">{hint}</span>}
      </span>
      {count != null ? (
        <span className="map-toggle-count">{count}</span>
      ) : (
        <span className="map-toggle-check" aria-hidden="true">
          {on && <Glyph d={ICONS.check} size={14} strokeWidth={2.6} />}
        </span>
      )}
    </button>
  );
}

/**
 * @param {{
 *   sections: { id: string, label: string, hint?: string, unreliable?: boolean, types: string[] }[],
 *   enabled: Set<string>,
 *   farTypes: Set<string>,
 *   onToggleType: (type: string) => void,
 *   onShowAll: (types: string[]) => void,
 *   onHideAll: (types: string[]) => void,
 *   extras: { key: string, label: string, on: boolean, icon: import('react').ReactNode, hint?: string|null, onToggle: () => void }[],
 *   gridOn?: boolean,
 * }} props
 * Con la cuadrícula prendida (gridOn) el botón se corre para no tapar sus etiquetas.
 */
export default function StructureFilter({ sections, enabled, farTypes, onToggleType, onShowAll, onHideAll, extras, gridOn = false }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const types = sections.flatMap((s) => s.types);
  const shown = types.filter((t) => enabled.has(t)).length;
  const anyFar = types.some((t) => farTypes.has(t));

  const close = useCallback((focusButton) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }, []);

  // Tocar fuera del panel lo cierra. Si ese toque cae en el mapa, solo cierra el panel:
  // no quita la selección ni elige un pin (ver dismissPress).
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (rootRef.current?.contains(e.target)) return;
      setOpen(false);
      if (pressIsOnMap(e.target)) dismissPress(e);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open]);

  useBackHandler(open, () => close(true));

  function onKeyDown(e) {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    close(true);
  }

  const count = types.length ? `${shown} de ${types.length} ${types.length === 1 ? 'estructura' : 'estructuras'}` : '';

  return (
    <div
      className="map-filter"
      data-map-overlay
      data-open={open ? 'true' : undefined}
      data-grid={gridOn ? 'true' : undefined}
      ref={rootRef}
      onKeyDown={onKeyDown}
    >
      <div className="map-filter-bar">
        <button
          ref={buttonRef}
          type="button"
          className="map-filter-btn"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          <Icon name="filter" size={16} />
          <span className="map-filter-btn-label">Filtros</span>
          {count && <span className="map-filter-btn-count">{count}</span>}
        </button>
        {anyFar && !open && <span className="map-filter-hint">Acércate para ver más estructuras</span>}
      </div>

      {open && (
        <section id={panelId} className="map-filter-panel" aria-labelledby={`${panelId}-title`}>
          <div className="map-filter-head">
            <h2 id={`${panelId}-title`}>Qué mostrar en el mapa</h2>
            <button type="button" className="map-icon-btn" aria-label="Cerrar filtros" title="Cerrar" onClick={() => close(true)}>
              <Icon name="close" size={18} />
            </button>
          </div>

          {types.length > 0 ? (
            <div className="map-filter-actions">
              <button type="button" className="map-btn-secondary" title="Menos las poco confiables, que se prenden una por una" onClick={() => onShowAll(types)}>
                Mostrar todas
              </button>
              <button type="button" className="map-btn-ghost" onClick={() => onHideAll(types)}>
                Ocultar todas
              </button>
            </div>
          ) : (
            <p className="map-filter-note">Buscando qué estructuras hay en esta dimensión…</p>
          )}

          {sections.map((s) => (
            <div key={s.id} className="map-filter-section" role="group" aria-labelledby={`${panelId}-${s.id}`}>
              <h3 id={`${panelId}-${s.id}`} className="map-filter-title" data-warn={s.unreliable ? 'true' : undefined}>
                {s.unreliable && <Icon name="warning" size={14} />}
                {s.label}
              </h3>
              {s.hint && <p className="map-filter-note">{s.hint}</p>}
              <div className="map-filter-grid">
                {s.types.map((t) => (
                  <ToggleTile
                    key={t}
                    icon={<StructureIcon type={t} size={32} />}
                    label={typeInfo(t).label}
                    on={enabled.has(t)}
                    hint={farTypes.has(t) ? 'Acércate para verlas' : null}
                    warn={s.unreliable}
                    onClick={() => onToggleType(t)}
                  />
                ))}
              </div>
            </div>
          ))}

          {extras.length > 0 && (
            <div className="map-filter-section" role="group" aria-labelledby={`${panelId}-extras`}>
              <h3 id={`${panelId}-extras`} className="map-filter-title">
                En el mapa
              </h3>
              <div className="map-filter-grid">
                {extras.map((x) => (
                  <ToggleTile key={x.key} icon={x.icon} label={x.label} on={x.on} hint={x.hint} onClick={x.onToggle} />
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** Un toque sobre el mapa mismo (pines incluidos), no sobre sus botones flotantes. */
function pressIsOnMap(target) {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('.map-section')) && !target.closest('[data-map-overlay]');
}

/**
 * El toque que cierra el panel no llega al mapa: así no quita la selección (eso pasa al soltar
 * sobre el mapa vacío) ni abre el pin que esté debajo (su clic se descarta).
 * Corre en la fase de captura del documento, antes de que React lo reparta.
 */
function dismissPress(e) {
  e.stopPropagation();
  const swallowClick = (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
  };
  const stop = () => {
    // El clic llega justo después de soltar; se deja de descartar en la siguiente vuelta.
    setTimeout(() => document.removeEventListener('click', swallowClick, true), 0);
    document.removeEventListener('pointerup', stop, true);
    document.removeEventListener('pointercancel', stop, true);
  };
  document.addEventListener('click', swallowClick, true);
  document.addEventListener('pointerup', stop, true);
  document.addEventListener('pointercancel', stop, true);
}
