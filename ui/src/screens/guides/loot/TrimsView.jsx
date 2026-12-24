// "Plantillas de armadura": las 18 para ir palomeando, con dónde sale cada una.

import { useId } from 'react';
import { lootItem } from '../../../../../core/guides/loot/items.mjs';
import { bestText, trimsAt, whereToGet } from '../../../../../core/guides/loot/plan.mjs';
import CheckList from '../kit/CheckList.jsx';
import { LOOT_ICONS } from './icons.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

export default function TrimsView({ state, change, version, world, onFind }) {
  const titleId = useId();
  const ids = trimsAt(version);
  const have = new Set(state.trims);
  const items = ids.map((id) => ({
    id,
    label: lootItem(id).name,
    rows: LOOT_ICONS[id],
    note: bestText(id, version),
    places: whereToGet(id, version).groups[0].places,
  }));
  const toggle = (id) => change((s) => ({ ...s, trims: s.trims.includes(id) ? s.trims.filter((x) => x !== id) : [...s.trims, id] }));

  if (!ids.length) return <p className="muted">{t('Las plantillas de armadura llegaron con la 1.20.')}</p>;
  return (
    <section className="guide-card" aria-labelledby={titleId}>
      <h2 id={titleId}>{t('Plantillas de armadura')}</h2>
      <p role="status" className="strong">
        {t('Llevas {done} de {total}', { done: ids.filter((id) => have.has(id)).length, total: ids.length })}
      </p>
      <p className="muted">
        {t('El número es la probabilidad del cofre donde más sale, no una promesa. Con una plantilla, siete diamantes y su material haces otra igual: con encontrarla una vez basta.')}
      </p>
      <p className="muted">{world ? t('Lo que palomeas se guarda para este mundo, en este dispositivo.') : t('Lo que palomeas se guarda en este dispositivo. Agrega un mundo y te las busco en su mapa.')}</p>
      <CheckList items={items} have={have} onToggle={toggle} world={world} onFind={onFind} />
    </section>
  );
}
