// "Qué buscas" en "Lo más cercano": un campo con la lista de estructuras y biomas de la
// dimensión que se ve. Se escribe para acortarla y se elige con un toque o con las flechas y
// Enter. Qué se ofrece y cómo coincide: ui/src/map/nearest-tool.mjs.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { StructureIcon } from '../../map/icons.jsx';
import { matchOptions } from '../../map/nearest-tool.mjs';

const GROUPS = [
  { kind: 'structure', label: 'Estructuras' },
  { kind: 'biome', label: 'Biomas' },
];
const isTouch = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;

/** Ícono de una estructura o el color de un bioma en el mapa. */
export function TargetIcon({ target, colors }) {
  if (target.kind === 'structure') {
    return (
      <span className="map-search-icon" aria-hidden="true">
        <StructureIcon type={target.id} size={16} />
      </span>
    );
  }
  return <span className="map-biome-swatch" style={{ background: colors?.[target.id] }} aria-hidden="true" />;
}

/**
 * @param {{
 *   options: import('../../map/nearest-tool.mjs').NearestOption[],
 *   colors: Record<string, string>|null,
 *   dimLabel: string,
 *   onPick: (target: import('../../map/map-tools.mjs').NearestTarget) => void,
 *   onCancel?: () => void,
 * }} props
 *   colors: el color de cada bioma en el mapa. onCancel: Esc cuando ya había algo elegido.
 */
export default function TargetPicker({ options, colors, dimLabel, onPick, onCancel }) {
  const id = useId();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Las dos listas seguidas, como se recorren con las flechas.
  const shown = useMemo(() => {
    const matches = matchOptions(options, text);
    return GROUPS.flatMap((g) => matches.filter((o) => o.kind === g.kind));
  }, [options, text]);
  const at = Math.min(active, shown.length - 1);

  // Con teclado se puede escribir de una vez; con el dedo no, porque el teclado taparía la lista.
  useEffect(() => {
    if (!isTouch()) inputRef.current?.focus({ preventScroll: true });
  }, []);

  function move(to) {
    const next = Math.max(0, Math.min(to, shown.length - 1));
    setActive(next);
    listRef.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  function onKeyDown(e) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      move(at + (e.key === 'ArrowDown' ? 1 : -1));
    } else if (e.key === 'Enter' && shown[at]) {
      e.preventDefault();
      onPick({ kind: shown[at].kind, id: shown[at].id });
    } else if (e.key === 'Escape') {
      if (text) setText('');
      else onCancel?.();
    }
  }

  return (
    <div className="map-target-picker">
      <div className="map-target-search">
        <label className="map-label" htmlFor={`${id}-q`}>
          Qué buscas
        </label>
        <input
          ref={inputRef}
          id={`${id}-q`}
          className="tools-input"
          type="text"
          role="combobox"
          placeholder="Escribe un nombre"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls={`${id}-list`}
          aria-activedescendant={shown[at] ? `${id}-${at}` : undefined}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <span className="map-sr-only" aria-live="polite">
        {text ? `${shown.length} ${shown.length === 1 ? 'opción' : 'opciones'}` : ''}
      </span>
      <div className="map-target-list" id={`${id}-list`} role="listbox" aria-label="Estructuras y biomas" ref={listRef}>
        {GROUPS.map((g) => {
          const start = shown.findIndex((o) => o.kind === g.kind);
          if (start < 0) return null;
          return (
            <div key={g.kind} role="group" aria-labelledby={`${id}-${g.kind}`}>
              <div className="map-target-group" id={`${id}-${g.kind}`} role="presentation">
                {g.label}
              </div>
              {shown
                .filter((o) => o.kind === g.kind)
                .map((o, j) => {
                  const i = start + j;
                  return (
                    <div
                      key={o.id}
                      id={`${id}-${i}`}
                      data-index={i}
                      className="map-target-option"
                      role="option"
                      aria-selected={i === at}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onPick({ kind: o.kind, id: o.id })}
                    >
                      <TargetIcon target={o} colors={colors} />
                      {o.label}
                    </div>
                  );
                })}
            </div>
          );
        })}
      </div>
      {!shown.length && (
        <p className="map-zone-hint">
          Nada con “{text.trim()}” en {dimLabel}. Prueba con otro nombre; si está en otra dimensión, cámbiala arriba del mapa.
        </p>
      )}
    </div>
  );
}
