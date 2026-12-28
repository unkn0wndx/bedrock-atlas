// La barra rápida de Inicio, como la del juego: nueve espacios y las teclas 1 a 9. En el teléfono
// son ocho y sin números: "Seguir" ya está arriba y la Guía, en la barra de abajo.

import { useEffect, useRef, useState } from 'react';
import { featureOf } from '../../../../core/guide/features.mjs';
import FeatureIcon from '../guide/FeatureIcon.jsx';
import { useBigText } from './use-big-text.js';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/** Lo que va en la barra, en orden: ids de core/guide/features.mjs. */
export const QUICK_IDS = ['map', 'add-marker', 'died-here', 'here', 'nearest', 'nether-shortcut', 'check-portals', 'measure', 'guide'];
/** Los del teléfono. Ahí la lista de tus marcadores toma el lugar de la Guía. */
export const PHONE_SLOTS = ['add-marker', 'died-here', 'here', 'nearest', 'nether-shortcut', 'check-portals', 'measure', 'my-markers'];
const SEGUIR = perLanguage(() => ({ short: t('Seguir'), summary: t('Vuelve al mapa, justo donde lo dejaste.') }));

const slotOf = (id) => {
  const feature = featureOf(id);
  return { feature, ...(id === 'map' ? SEGUIR() : { short: feature.short, summary: feature.summary }) };
};

/** Escribiendo, o con un diálogo o un menú abierto, los números no son de la barra. */
const busyTyping = (target) => Boolean(target?.closest?.('input, textarea, select, [contenteditable="true"]') || document.querySelector('dialog[open], [role="menu"]'));

/**
 * @param {{ phone: boolean, onPick: (feature: import('../../../../core/guide/features.mjs').Feature) => void }} props
 */
export default function QuickBar({ phone, onPick }) {
  const slots = (phone ? PHONE_SLOTS : QUICK_IDS).map(slotOf);
  const [at, setAt] = useState(0);
  const big = useBigText();
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  useEffect(() => {
    if (phone) return undefined;
    const onKey = (e) => {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey || !/^[1-9]$/.test(e.key) || busyTyping(e.target)) return;
      const id = QUICK_IDS[Number(e.key) - 1];
      if (!id) return;
      e.preventDefault();
      pickRef.current(featureOf(id));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phone]);

  const shown = slots[at] ?? slots[0];
  return (
    <section aria-label={t('Barra rápida')} className="home-quick">
      <ul className="home-bar" data-big={(phone && big) || undefined}>
        {slots.map((s, i) => (
          <li key={s.feature.id}>
            <button
              type="button"
              className="home-slot"
              data-feature={s.feature.id}
              aria-keyshortcuts={phone ? undefined : String(i + 1)}
              onClick={() => onPick(s.feature)}
              onFocus={() => setAt(i)}
              onPointerEnter={() => setAt(i)}
            >
              {!phone && (
                <span className="home-slot-key" aria-hidden="true">
                  {i + 1}
                </span>
              )}
              <FeatureIcon icon={s.feature.icon} />
              <span className="home-slot-label">{s.short}</span>
            </button>
          </li>
        ))}
      </ul>
      {!phone && (
        <p className="home-hint" aria-hidden="true">
          <kbd>{at + 1}</kbd> {shown.summary}
        </p>
      )}
    </section>
  );
}
