// Un espacio con su ícono y su nombre, como en el inventario. Con onClick es un botón que se
// puede elegir; sin él, solo un dibujo.

import { PixelIcon } from '../../../map/icons.jsx';

/**
 * @param {{
 *   rows: string[], label: string, note?: string|null,
 *   selected?: boolean, disabled?: boolean, size?: 32|48,
 *   onClick?: () => void,
 * }} props  note: algo corto debajo del nombre ("Desde la 1.21")
 */
export default function Slot({ rows, label, note = null, selected, disabled = false, size = 32, onClick }) {
  const inside = (
    <>
      <span className="slot" aria-hidden="true">
        <PixelIcon rows={rows} size={size} />
      </span>
      <span className="slot-label">{label}</span>
      {note && <span className="slot-note">{note}</span>}
    </>
  );
  if (!onClick) return <span className="slot-item">{inside}</span>;
  return (
    <button type="button" className="slot-item" aria-pressed={selected} disabled={disabled} onClick={onClick}>
      {inside}
    </button>
  );
}
