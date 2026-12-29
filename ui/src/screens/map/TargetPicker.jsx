// "Qué buscas" en "Lo más cercano" (y qué quieres cerca en "Dónde hacer mi base"): un campo con la lista de estructuras y biomas de la
// dimensión que se ve. Se escribe para acortarla y se elige con un toque o con las flechas y
// Enter. Qué se ofrece y cómo coincide: ui/src/map/nearest-tool.mjs.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { StructureIcon } from '../../map/icons.jsx';
import { WANTS } from '../../map/inside.mjs';
import { matchOptions } from '../../map/nearest-tool.mjs';
import { focusToType } from './rescue-focus.js';
import { perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

const GROUPS = perLanguage(() => [
  { kind: 'structure', label: t('Estructuras') },
  { kind: 'biome', label: t('Biomas') },
]);

function nothingText(text, dim) {
  if (dim === 'nether') return t('Nada con “{text}” en el Nether.', { text });
  if (dim === 'end') return t('Nada con “{text}” en el End.', { text });
  return t('Nada con “{text}” en la superficie.', { text });
}

/** Lo que se busca con una opción. */
const targetOf = ({ kind, id, want }) => ({ kind, id, ...(want ? { want } : {}) });

/** Ícono de una estructura o el color de un bioma en el mapa. */
export function TargetIcon({ target, colors }) {
  if (target.kind === 'structure') {
    return (
      <span className="map-search-icon" aria-hidden="true">
        <StructureIcon type={target.id} mob={target.want && WANTS()[target.want].mob} size={28} />
      </span>
    );
  }
  return <span className="map-biome-swatch" style={{ background: colors?.[target.id] }} aria-hidden="true" />;
}

/**
 * @param {{
 *   options: import('../../map/nearest-tool.mjs').NearestOption[],
 *   colors: Record<string, string>|null,
 *   dim: 'overworld'|'nether'|'end',
 *   onPick: (target: import('../../map/map-tools.mjs').NearestTarget) => void,
 *   onCancel?: () => void,
 *   label?: string,
 *   takeFocus?: boolean,
 *   hint?: string,
 * }} props
 *   colors: el color de cada bioma en el mapa. onCancel: Esc cuando ya había algo elegido.
 *   label: el nombre del campo. takeFocus: queda listo para escribir al abrirse.
 *   hint: qué hacer si no hay nada con ese nombre.
 */
export default function TargetPicker({ options, colors, dim, onPick, onCancel, label = t('Qué buscas'), takeFocus = true, hint = t('Prueba con otro nombre; si está en otra dimensión, cámbiala arriba del mapa.') }) {
  const id = useId();
  const [text, setText] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  // Las dos listas seguidas, como se recorren con las flechas.
  const shown = useMemo(() => {
    const matches = matchOptions(options, text);
    return GROUPS().flatMap((g) => matches.filter((o) => o.kind === g.kind));
  }, [options, text]);
  const at = Math.min(active, shown.length - 1);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => (takeFocus ? focusToType(() => inputRef.current) : undefined), []);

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
      onPick(targetOf(shown[at]));
    } else if (e.key === 'Escape') {
      if (text) setText('');
      else onCancel?.();
    }
  }

  return (
    <div className="map-target-picker">
      <div className="map-target-search">
        <label className="map-label" htmlFor={`${id}-q`}>
          {label}
        </label>
        <input
          ref={inputRef}
          id={`${id}-q`}
          className="tools-input"
          type="text"
          role="combobox"
          placeholder={t('Escribe un nombre')}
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
        {text ? tn(shown.length, '{n} opción', '{n} opciones') : ''}
      </span>
      <div className="map-target-list" id={`${id}-list`} role="listbox" aria-label={t('Estructuras y biomas')} ref={listRef}>
        {GROUPS().map((g) => {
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
                      key={`${o.id}|${o.want ?? ''}`}
                      id={`${id}-${i}`}
                      data-index={i}
                      className="map-target-option"
                      role="option"
                      aria-selected={i === at}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => onPick(targetOf(o))}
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
          {nothingText(text.trim(), dim)} {hint}
        </p>
      )}
    </div>
  );
}
