// "Lo que llevas": la lista para palomear de una etapa. Es como CheckList (kit), y además cada
// renglón puede abrir la guía de pociones, encantamientos o minerales, u otro destino.

import Icon from '../../../components/Icon.jsx';
import { hasEnough, tripById } from '../../../../../core/guides/adventure/plan.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import { GUIDE_ICON as enchanting } from '../enchanting/icons.mjs';
import FindOnMap from '../kit/FindOnMap.jsx';
import { GUIDE_ICON as mining } from '../mining/icons.mjs';
import { GUIDE_ICON as potions } from '../potions/icons.mjs';
import { ITEM_ICONS } from './icons.mjs';
import { linkText } from './text.js';
import { t } from '../../../../../core/i18n/index.mjs';

const LINK_ICONS = { potions, enchanting, mining };

/**
 * @param {{
 *   rows: import('../../../../../core/guides/adventure/plan.mjs').PackRow[],
 *   have: Record<string, number>, onToggle: (row: import('../../../../../core/guides/adventure/plan.mjs').PackRow) => void, labelledBy: string,
 *   world: object|null, onFind: import('../registry.js').GuideProps['onFind'],
 *   onOpenGuide: import('../registry.js').GuideProps['onOpenGuide'], onOpenTrip: (id: string) => void,
 * }} props
 */
export default function PackList({ rows, have, onToggle, labelledBy, world, onFind, onOpenGuide, onOpenTrip }) {
  return (
    <ul className="check-list adventure-pack" aria-labelledby={labelledBy}>
      {rows.map((r) => {
        const done = hasEnough(have, r);
        return (
          <li key={r.id} className="check-row" data-done={done || undefined}>
            <label className="check-main">
              <input type="checkbox" checked={done} onChange={() => onToggle(r)} />
              <span className="slot slot-sm" aria-hidden="true">
                <PixelIcon rows={ITEM_ICONS[r.item]} size={32} />
              </span>
              <span className="check-text">
                <span className="check-label">
                  {r.label}
                  {r.amount != null && <span className="check-amount"> ×{'\u00a0'}{r.amount}</span>}
                  {r.forAll && (
                    <>
                      {' '}
                      <span className="adventure-for-all">{t('para todos')}</span>
                    </>
                  )}
                </span>
                <span className="check-note">{r.why}</span>
              </span>
            </label>
            {r.link && <GuideLinkButton link={r.link} label={r.label} onOpenGuide={onOpenGuide} />}
            {!done && (r.trip || r.places.length > 0) && (
              <span className="adventure-row-more">
                {r.trip && <TripLink id={r.trip} onOpenTrip={onOpenTrip} />}
                {r.places.map((p) => (
                  <FindOnMap key={`${p.kind}|${p.id}`} place={p} world={world} onFind={onFind} />
                ))}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Abre la guía de pociones, encantamientos o minerales con eso elegido. */
function GuideLinkButton({ link, label, onOpenGuide }) {
  const { text, name } = linkText(link, label);
  return (
    <button type="button" className="btn btn-sm adventure-link" aria-label={name} title={text} onClick={() => onOpenGuide(link.id, link.params)}>
      <PixelIcon rows={LINK_ICONS[link.id]} size={16} />
      <span className="adventure-link-text">{text}</span>
    </button>
  );
}

/** Lleva a otro destino de esta guía. */
export function TripLink({ id, onOpenTrip }) {
  const { title } = tripById(id);
  return (
    <button type="button" className="btn btn-sm" aria-label={t('Preparar otra aventura: {title}', { title })} onClick={() => onOpenTrip(id)}>
      <Icon name="arrowRight" size={16} />
      {title}
    </button>
  );
}
