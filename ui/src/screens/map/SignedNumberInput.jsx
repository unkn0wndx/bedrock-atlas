// Campo de una coordenada con un botón «±» al lado que le cambia el signo: algunos teclados
// numéricos del teléfono no traen el menos, y aquí las negativas son de lo más común. Con ratón
// el botón no sale (SignedNumberInput.css).

import { useLayoutEffect, useRef } from 'react';
import { t } from '../../../../core/i18n/index.mjs';
import { selectOnFocus } from './select-on-focus.js';
import { flipSign, selectionAfterFlip } from './signed-text.mjs';
import './SignedNumberInput.css';

/**
 * Lo demás (id, placeholder, className, aria-*, disabled, autoFocus, data-*) va al campo.
 * Al enfocarlo queda elegido el número, para escribir otro encima.
 * @param {{ value: string, onChange: (text: string) => void, axis?: string } & Record<string, unknown>} props
 *   axis: cómo se llama la coordenada ("X"). Nombra el botón y, si no se manda aria-label, también
 *   el campo: así el nombre no cambia aunque los dos queden dentro de un <label>.
 */
export default function SignedNumberInput({ value, onChange, axis, disabled, 'aria-label': label = axis, ...rest }) {
  const ref = useRef(null);
  /** Lo que hay que dejar elegido cuando llegue el valor con el otro signo. */
  const selectionRef = useRef(null);

  useLayoutEffect(() => {
    const selection = selectionRef.current;
    selectionRef.current = null;
    if (selection && document.activeElement === ref.current) ref.current.setSelectionRange(...selection);
  }, [value]);

  function flip() {
    const input = ref.current;
    const next = flipSign(value);
    // Con el campo vacío solo queda el signo: se enfoca para seguir con el número.
    if (next === '-') input.focus({ preventScroll: true });
    if (document.activeElement === input) selectionRef.current = selectionAfterFlip(value, next, input.selectionStart, input.selectionEnd);
    onChange(next);
  }

  return (
    <span className="signed-input">
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        {...rest}
        value={value}
        disabled={disabled}
        aria-label={label}
        onFocus={selectOnFocus}
        onChange={(e) => onChange(e.target.value)}
      />
      <button
        type="button"
        className="signed-input-btn"
        disabled={disabled}
        aria-label={axis ?? label ? t('Cambiar el signo de {axis}', { axis: axis ?? label }) : t('Cambiar el signo')}
        // Sin quitarle el foco al campo: el teclado sigue abierto.
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={flip}
      >
        ±
      </button>
    </span>
  );
}
