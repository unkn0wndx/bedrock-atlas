// Botón que abre un menú corto de acciones (por ejemplo "Más" en la tarjeta de un mundo). Dónde sale
// y cómo se maneja con el teclado: use-menu.js.

import { createPortal } from 'react-dom';
import Icon from './Icon.jsx';
import { useMenu } from './use-menu.js';

/**
 * @param {{
 *   label: string,          nombre para lector de pantalla; empieza con el texto que se ve
 *   text: string,
 *   icon: string,
 *   className?: string,
 *   disabled?: boolean,
 *   spot?: string,          para señalarlo desde la Guía (spotlight.js)
 *   items: { id: string, label: string, icon?: import('react').ReactNode, danger?: boolean, onSelect: () => void }[],
 * }} props
 */
export default function MenuButton({ label, text, icon, className = '', disabled = false, spot, items }) {
  const { open, close, buttonProps, menuProps } = useMenu();
  return (
    <>
      <button type="button" data-spot={spot} className={`btn ${className}`} aria-label={label} disabled={disabled} {...buttonProps}>
        <Icon name={icon} size={16} />
        {text}
      </button>
      {open &&
        createPortal(
          <div aria-label={label} className="menu" {...menuProps}>
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-danger={it.danger || undefined}
                onClick={() => {
                  close(); // el foco vuelve al botón: si la opción abre un diálogo, al cerrarlo regresa ahí
                  it.onSelect();
                }}
              >
                {it.icon}
                {it.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}
