// Los efectos que se pueden preparar. Lo que no está en la versión del mundo sale apagado y dice
// desde cuándo.

import { EFFECTS, variantAvailability } from '../../../../../core/guides/potions/index.mjs';
import Slot from '../kit/Slot.jsx';
import { bottleIcon } from './icons.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/** Lo que se dice de algo según si está en esa versión. */
export function versionNote(availability, since) {
  if (availability === 'experiment') return t('Con experimento');
  return availability === 'no' ? t('Desde la {since}', { since }) : null;
}

/**
 * @param {{ ref: import('react').Ref<HTMLElement>, open: boolean, selected: string|null, version: string, onPick: (effect: string) => void }} props
 */
export default function EffectPicker({ ref, open, selected, version, onPick }) {
  return (
    <section ref={ref} className="guide-card potions-picker" data-open={open || undefined} aria-labelledby="potions-pick">
      <h2 id="potions-pick">{t('¿Qué efecto quieres?')}</h2>
      <div className="slot-grid">
        {EFFECTS().map((e) => {
          const has = variantAvailability(e.id, 'normal', version);
          return (
            <Slot
              key={e.id}
              rows={bottleIcon(e.id)}
              label={e.label}
              note={versionNote(has, e.since)}
              selected={e.id === selected}
              disabled={has === 'no'}
              onClick={() => onPick(e.id)}
            />
          );
        })}
      </div>
    </section>
  );
}
