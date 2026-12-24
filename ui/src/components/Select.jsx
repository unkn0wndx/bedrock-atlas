// Lista para elegir una opción. Es un <select> del navegador (teclado, lector de pantalla y
// formularios como siempre) con el estilo de la app: el campo y, en la PC, también la lista que se
// abre, con dibujos si las opciones los llevan. Con el dedo se abre la lista del sistema, que es más
// cómoda ahí y se cierra con Atrás. Los estilos están en select.css.

import { useEffect, useRef } from 'react';
import Icon from './Icon.jsx';
import './select.css';

function isOpen(select) {
  try {
    return select.matches(':open');
  } catch {
    return false; // un navegador que no conoce :open abre la lista del sistema
  }
}

function Choice({ icon, label }) {
  return (
    <>
      {icon && (
        <span className="select-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span className="select-text">{label}</span>
    </>
  );
}

/**
 * @typedef {{ value: string|number, label: string, icon?: import('react').ReactNode, lang?: string }} SelectOption
 *
 * @param {{
 *   options: SelectOption[],
 *   value: string|number,
 *   onChange: (value: any) => void,   recibe el `value` de la opción, con su tipo
 *   placeholder?: string,             lo que dice si `value` no es de ninguna opción
 *   className?: string,
 *   [prop: string]: any,              lo demás va al <select> (id, disabled, aria-label…)
 * }} props
 */
export default function Select({ options, value, onChange, placeholder = '', className = '', ...rest }) {
  const ref = useRef(null);
  const chosen = options.find((o) => o.value === value) ?? null;

  // Con la lista abierta, las teclas son suyas: Escape la cierra a ella y no al diálogo donde está.
  useEffect(() => {
    const select = ref.current;
    const onKey = (e) => {
      if (e.key !== 'Tab' && isOpen(select)) e.stopPropagation();
    };
    select.addEventListener('keydown', onKey);
    return () => select.removeEventListener('keydown', onKey);
  }, []);

  return (
    <select
      ref={ref}
      className={`select ${className}`.trim()}
      value={chosen ? chosen.value : ''}
      onChange={(e) => {
        const next = options.find((o) => String(o.value) === e.target.value);
        if (next) onChange(next.value);
      }}
      {...rest}
    >
      {/* Lo que se ve en el campo cuando la lista es la de la app; con la del sistema no se dibuja. */}
      <button type="button" className="select-face">
        <Choice icon={chosen?.icon} label={chosen ? chosen.label : placeholder} />
        <Icon name="down" size={8} className="select-arrow" />
      </button>
      {!chosen && (
        <option value="" disabled hidden>
          {placeholder}
        </option>
      )}
      {options.map((o) => (
        <option key={o.value} value={o.value} lang={o.lang}>
          <Choice icon={o.icon} label={o.label} />
        </option>
      ))}
    </select>
  );
}
