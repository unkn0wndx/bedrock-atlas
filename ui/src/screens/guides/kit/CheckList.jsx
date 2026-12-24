// "Lo que necesitas": una lista para ir palomeando. Cada renglón puede decir dónde se consigue
// y llevar a buscarlo en el mapa del mundo.

import { PixelIcon } from '../../../map/icons.jsx';
import FindOnMap from './FindOnMap.jsx';

/**
 * @typedef {object} CheckItem
 * @property {string} id
 * @property {string} label
 * @property {number|string} [amount]   cuántos
 * @property {string[]} [rows]          ícono
 * @property {string} [note]            de dónde sale, o algo que conviene saber
 * @property {import('./FindOnMap.jsx').MapPlace[]} [places]  dónde buscarlo en el mapa
 * @property {boolean} [isPlace]        el renglón es el lugar mismo: su botón no repite el nombre
 */

/**
 * @param {{
 *   items: CheckItem[], have: Set<string>, onToggle: (id: string) => void,
 *   world: object|null, onFind: (place: import('./FindOnMap.jsx').MapPlace) => void,
 * }} props
 */
export default function CheckList({ items, have, onToggle, world, onFind }) {
  return (
    <ul className="check-list">
      {items.map((it) => (
        <li key={it.id} className="check-row" data-done={have.has(it.id) || undefined}>
          <label className="check-main">
            <input type="checkbox" checked={have.has(it.id)} onChange={() => onToggle(it.id)} />
            {it.rows && (
              <span className="slot slot-sm" aria-hidden="true">
                <PixelIcon rows={it.rows} size={32} />
              </span>
            )}
            <span className="check-text">
              <span className="check-label">
                {it.label}
                {it.amount != null && <span className="check-amount"> × {it.amount}</span>}
              </span>
              {it.note && <span className="check-note">{it.note}</span>}
            </span>
          </label>
          {!have.has(it.id) && it.places && <FindOnMap places={it.places} world={world} onFind={onFind} short={it.isPlace} />}
        </li>
      ))}
    </ul>
  );
}
