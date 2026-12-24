// Un aldeano y sus intercambios, en los resultados de "¿Qué buscas?" y "¿Qué te sobra?".

import { PixelIcon } from '../../../map/icons.jsx';
import { WANDERING_TRADER, jobInfo, sellerName } from '../../../../../core/guides/villagers/jobs.mjs';
import { inSentence } from '../../../../../core/guides/names.mjs';
import { mergeLevels } from '../../../../../core/guides/villagers/text.mjs';
import { BlockRecipe, TradeRow, jobRows } from './parts.jsx';
import { t } from '../../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   seller: import('../../../../../core/guides/villagers/search.mjs').Seller,
 *   tagOf?: (trade: object) => string|null,
 *   recipe?: boolean, easy?: boolean, goTo: (view: string, patch?: object) => void,
 * }} props  recipe: con cómo se fabrica su bloque; easy: con cómo se junta lo que pide
 */
export default function SellerCard({ seller, tagOf, recipe = false, easy = false, goTo }) {
  const { job } = seller;
  const walker = job === WANDERING_TRADER().id;
  return (
    <article className="guide-card">
      <header className="villagers-seller">
        <span className="slot slot-sm" aria-hidden="true">
          <PixelIcon rows={jobRows(job)} size={32} />
        </span>
        <div>
          <h3 className="guide-subtitle">{sellerName(job)}</h3>
          <p className="villagers-note">{walker ? t('Llega solo; no tiene bloque ni niveles.') : t('Su bloque: {name}.', { name: inSentence(jobInfo(job).block.name) })}</p>
        </div>
      </header>
      <ul className="villagers-trades">
        {mergeLevels(seller.trades).map(({ trade, levels, odds }) => (
          <TradeRow key={`${levels[0]}|${trade.give[0].item}|${trade.get.item}`} trade={trade} levels={levels} odds={odds} tag={tagOf?.(trade) ?? null} easy={easy} />
        ))}
      </ul>
      {recipe && !walker && (
        <section>
          <h4 className="villagers-small-title">{t('Cómo se fabrica su bloque')}</h4>
          <BlockRecipe job={job} />
        </section>
      )}
      <div className="villagers-actions">
        {!walker && (
          <button type="button" className="btn btn-sm" onClick={() => goTo('how', { job })}>
            {t('Cómo conseguirlo')}
          </button>
        )}
        <button type="button" className="btn btn-sm btn-outline" onClick={() => goTo('jobs', { job })}>
          {t('Todo lo que ofrece')}
        </button>
      </div>
    </article>
  );
}
