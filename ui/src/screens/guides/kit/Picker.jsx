// Elegir entre muchas cosas: el selector, que se recoge en pantallas angostas, y su buscador.

import { useEffect, useRef, useState } from 'react';
import { PixelIcon } from '../../../map/icons.jsx';

/**
 * Un selector que, en una columna, se recoge al elegir para que el resultado quede a la vista.
 * @param {boolean} picked  si ya hay algo elegido al abrir
 */
export function usePicker(picked) {
  const [open, setOpen] = useState(!picked);
  const body = useRef(null);
  const result = useRef(null);
  const moved = useRef(null);

  useEffect(() => {
    // Lo que tenía el foco ya no se ve: pasa al resultado, o a lo elegido si se volvió a abrir.
    if (moved.current === 'picked' && !body.current?.offsetParent) result.current?.focus();
    if (moved.current === 'open') body.current?.querySelector('[aria-pressed="true"]')?.focus();
    moved.current = null;
  });

  return {
    open,
    body,
    result,
    close() {
      moved.current = 'picked';
      setOpen(false);
    },
    reopen() {
      moved.current = 'open';
      setOpen(true);
    },
  };
}

/**
 * @param {{
 *   title: string, picker: ReturnType<typeof usePicker>,
 *   chosen: { name: string, rows: string[] }|null, change: string,
 *   children: import('react').ReactNode,
 * }} props  chosen: lo elegido, para la versión recogida; change: el botón que lo abre otra vez
 */
export function Picker({ title, picker, chosen, change, children }) {
  return (
    <section className="guide-card guide-picker" data-open={picker.open || !chosen}>
      <h2>{title}</h2>
      {chosen && (
        <div className="guide-chosen">
          <span className="slot slot-sm" aria-hidden="true">
            <PixelIcon rows={chosen.rows} size={32} />
          </span>
          <span className="guide-chosen-name">{chosen.name}</span>
          <button type="button" className="btn btn-sm" onClick={picker.reopen}>
            {change}
          </button>
        </div>
      )}
      <div className="guide-picker-body" ref={picker.body}>
        {children}
      </div>
    </section>
  );
}

/** El campo para buscar entre los espacios. Enter elige el primero. */
export function SearchField({ label, value, onChange, onEnter }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        type="search"
        className="input"
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter?.();
        }}
      />
    </label>
  );
}
