// ¿Qué vas a encantar?: todos los objetos que aceptan encantamientos, por grupo. Los que todavía
// no existen en la versión del mundo salen apagados.

import { ITEMS, ITEM_GROUPS } from '../../../../../core/guides/enchanting/data.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import Slot from '../kit/Slot.jsx';
import { ITEM_ICONS } from './icons.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   ref: import('react').Ref<HTMLElement>, item: string|null, version: string,
 *   onPick: (id: string) => void, onClose: (() => void)|null,
 * }} props  onClose: seguir con el que ya estaba
 */
export default function ItemPicker({ ref, item, version, onPick, onClose }) {
  return (
    <section ref={ref} className="guide-card" aria-labelledby="enchanting-items" tabIndex={-1}>
      <div className="enchanting-card-head">
        <h2 id="enchanting-items" className="guide-subtitle">
          {t('¿Qué vas a encantar?')}
        </h2>
        {onClose && (
          <button type="button" className="btn btn-quiet" onClick={onClose}>
            {t('Cancelar')}
          </button>
        )}
      </div>
      <div className="enchanting-groups">
        {ITEM_GROUPS().map((g) => (
          <div key={g.id} role="group" aria-labelledby={`enchanting-group-${g.id}`}>
            <h3 id={`enchanting-group-${g.id}`} className="enchanting-group-title">
              {g.label}
            </h3>
            <div className="slot-grid enchanting-slots">
              {g.items.map((id) => {
                const { name, short, since } = ITEMS()[id];
                const exists = inVersion(ITEMS()[id], version);
                return <Slot key={id} rows={ITEM_ICONS()[id]} label={short ?? name} note={exists ? null : t('Desde la {since}', { since })} selected={id === item} disabled={!exists} onClick={() => onPick(id)} />;
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="enchanting-foot muted">{t('Las calabazas talladas, las cabezas y las brújulas solo aceptan maldiciones.')}</p>
    </section>
  );
}
