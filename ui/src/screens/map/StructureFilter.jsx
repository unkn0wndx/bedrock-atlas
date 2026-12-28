// Filtros del mapa: un botón arriba a la izquierda ("Filtros · 14 de 18 tipos") que
// abre un panel con el estilo del mapa (MapStylePicker), un botón por estado (los mismos de la leyenda
// de abajo), otro por tipo de estructura de esta dimensión (ícono y nombre) y otros para mis marcadores, el spawn, los chunks de slimes y la
// cuadrícula. También resalta un bioma (BiomePicker). En un mundo hecho a mano, uno más prende las estructuras que se calculan con la semilla.
// El panel no tapa el mapa todo el tiempo: se cierra con Esc, con la X, tocando afuera o con
// el botón Atrás del teléfono. Estilos en map-filters.css.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { StatusBadge } from '../../map/PinImage.jsx';
import { STATUS_INFO, typeInfo } from '../../map/structure-types.mjs';
import { tnRich } from '../../components/rich-text.js';
import { dismissPress, pressIsOnMap } from './outside-press.js';
import { t } from '../../../../core/i18n/index.mjs';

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
          {on && <Icon name="check" size={14} />}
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
 *   statuses: ReturnType<typeof import('./use-map-filters.js').useStatusFilter>,
 *   extras: { key: string, label: string, on: boolean, icon: import('react').ReactNode, hint?: string|null, onToggle: () => void }[],
 *   gridOn?: boolean,
 *   stylePicker?: import('react').ReactNode,
 *   biomePicker?: import('react').ReactNode,
 *   chip?: import('react').ReactNode,
 *   seed?: { on: boolean, onToggle: () => void }|null,
 *   emptyHint?: ReturnType<typeof import('../../map/type-filter.mjs').emptyViewHint>|null,
 *   onFind?: (type: string) => void,
 *   openKey?: number,
 * }} props
 * openKey: al subir, abre el panel (lo pide otra pantalla: map-intent.mjs).
 * chip: lo que va junto al botón aunque el panel esté cerrado (el bioma que se resalta).
 * seed: en un mundo hecho a mano, si se ven las estructuras que se calculan con la semilla.
 * emptyHint: qué hacer si no hay ninguna estructura a la vista (se dice junto al botón).
 * onFind: busca el más cercano de un tipo.
 * Con la cuadrícula prendida (gridOn) el botón se corre para no tapar sus etiquetas.
 */
export default function StructureFilter({ sections, enabled, farTypes, onToggleType, onShowAll, onHideAll, statuses, extras, gridOn = false, stylePicker = null, biomePicker = null, chip = null, seed = null, emptyHint = null, onFind, openKey = 0 }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const types = sections.flatMap((s) => s.types);
  const shown = types.filter((type) => enabled.has(type)).length;
  const anyFar = types.some((type) => farTypes.has(type));

  const close = useCallback((focusButton) => {
    setOpen(false);
    if (focusButton) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!openKey) return;
    setOpen(true);
    buttonRef.current?.focus();
  }, [openKey]);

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
          <Icon name="filter" size={26} art={32} />
          <span className="map-filter-btn-label">{t('Filtros')}</span>
          {types.length > 0 && !(seed && !seed.on) && (
            <span className="map-filter-btn-count">
              {tnRich(types.length, '{shown} de {n}<unit> tipo</unit>', '{shown} de {n}<unit> tipos</unit>', { shown }, { unit: (inner) => <span className="map-filter-btn-unit">{inner}</span> })}
            </span>
          )}
        </button>
        {!open && chip}
        {(anyFar || emptyHint) && !open && (
          <span className="map-filter-hint" role="status">
            {anyFar ? t('Acércate para ver más estructuras') : emptyHint.text}
          </span>
        )}
        {!anyFar && emptyHint?.find === 'end_city' && !open && (
          <button type="button" className="map-btn-secondary map-filter-find" onClick={() => onFind(emptyHint.find)}>
            {t('Ir a la ciudad del End más cercana')}
          </button>
        )}
      </div>

      {open && (
        <section id={panelId} className="map-filter-panel" aria-labelledby={`${panelId}-title`}>
          <div className="map-filter-head">
            <h2 id={`${panelId}-title`}>{t('Qué mostrar en el mapa')}</h2>
            <button type="button" className="map-icon-btn" aria-label={t('Cerrar filtros')} title={t('Cerrar')} onClick={() => close(true)}>
              <Icon name="close" size={18} />
            </button>
          </div>

          {stylePicker}
          {biomePicker}

          {seed && (
            <ToggleTile
              icon={<StructureIcon type="village" size={32} />}
              label={t('Estructuras calculadas con la semilla')}
              on={seed.on}
              hint={seed.on ? t('Este mundo no salió de su semilla: pueden no existir.') : t('Este mundo no salió de su semilla: solo se ven las que ya marcaste.')}
              warn
              onClick={seed.onToggle}
            />
          )}

          <div className="map-filter-section" role="group" aria-labelledby={`${panelId}-status`}>
            <div className="map-filter-title-row">
              <h3 id={`${panelId}-status`} className="map-filter-title">
                {t('Estado')}
              </h3>
              <button type="button" className="map-legend-link" onClick={statuses.filtered ? statuses.onShowAll : statuses.onOnlyUnchecked}>
                {statuses.filtered ? t('Todos los estados') : t('Solo sin revisar')}
              </button>
            </div>
            <div className="map-filter-grid">
              {STATUS_INFO().map((s) => (
                <ToggleTile
                  key={s.key}
                  icon={<StatusBadge status={s.key} size={26} cell={2} />}
                  label={s.label}
                  on={!statuses.hidden.has(s.key)}
                  hint={s.key === 'hidden' ? t('También tus marcadores') : null}
                  onClick={() => statuses.onToggle(s.key)}
                />
              ))}
            </div>
          </div>

          {types.length === 0 && <p className="map-filter-note">{t('Buscando qué estructuras hay en esta dimensión…')}</p>}

          {sections.map((s, i) => (
            <div key={s.id} className="map-filter-section" role="group" aria-labelledby={`${panelId}-${s.id}`}>
              <h3 id={`${panelId}-${s.id}`} className="map-filter-title" data-warn={s.unreliable ? 'true' : undefined}>
                {s.unreliable && <Icon name="warning" size={14} />}
                {s.label}
              </h3>
              {s.hint && <p className="map-filter-note">{s.hint}</p>}
              {/* Bajo el primer título, para que no parezcan del estado. */}
              {i === 0 && (
                <div className="map-filter-actions">
                  <button type="button" className="map-btn-secondary" title={t('Menos las poco confiables, que se prenden una por una')} onClick={() => onShowAll(types)}>
                    {t('Mostrar todas')}
                  </button>
                  <button type="button" className="map-btn-ghost" onClick={() => onHideAll(types)}>
                    {t('Ocultar todas')}
                  </button>
                </div>
              )}
              <div className="map-filter-grid">
                {s.types.map((type) => (
                  <ToggleTile
                    key={type}
                    icon={<StructureIcon type={type} size={32} />}
                    label={typeInfo(type).label}
                    on={enabled.has(type)}
                    hint={farTypes.has(type) ? t('Acércate para verlas') : null}
                    warn={s.unreliable}
                    onClick={() => onToggleType(type)}
                  />
                ))}
              </div>
            </div>
          ))}

          {extras.length > 0 && (
            <div className="map-filter-section" role="group" aria-labelledby={`${panelId}-extras`}>
              <h3 id={`${panelId}-extras`} className="map-filter-title">
                {t('En el mapa')}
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
