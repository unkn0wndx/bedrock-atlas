// Piezas de la guía de aldeanos: un intercambio, el bloque de trabajo y el aviso del experimento.

import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import { EXPERIMENT_BIOMES, EXPERIMENT_BOOKS, EXPERIMENT_NAME, experimentNote } from '../../../../../core/guides/villagers/how-to.mjs';
import { ITEMS } from '../../../../../core/guides/villagers/items.mjs';
import { VILLAGER_TYPES, WANDERING_TRADER, jobInfo } from '../../../../../core/guides/villagers/jobs.mjs';
import { amount, levelsText, partText, priceText, recipeText, tradeNotes, tradeText } from '../../../../../core/guides/villagers/text.mjs';
import { isSale } from '../../../../../core/guides/villagers/trades.mjs';
import FindOnMap from '../kit/FindOnMap.jsx';
import { ITEM_ICONS, JOB_ICONS } from './icons.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/** El dibujo de un objeto de ITEMS. */
export const itemRows = (id) => ITEM_ICONS()[ITEMS()[id].icon];

/** El dibujo de un oficio es su bloque de trabajo; el del comerciante errante, su cara. */
export const jobRows = (id) => JOB_ICONS[id === WANDERING_TRADER().id ? id : jobInfo(id).block.id];

/** Un espacio de inventario con la cantidad en la esquina. */
function PartSlot({ part }) {
  return (
    <span className="slot slot-sm villagers-part">
      <PixelIcon rows={itemRows(part.item)} size={32} />
      {(part.max || part.n > 1) && <span className="villagers-count">{amount(part)}</span>}
    </span>
  );
}

/**
 * Un intercambio: lo que das, lo que recibes y lo que conviene saber.
 * @param {{ trade: import('../../../../../core/guides/villagers/trades.mjs').Trade, levels?: (number|null)[], tag?: string|null, easy?: boolean, odds?: [number, number][] }} props
 *   levels: en qué niveles sale, para decirlo; tag: una etiqueta corta ("Conviene");
 *   easy: con cómo se junta lo que pide; levels y odds salen de mergeLevels
 */
export function TradeRow({ trade, levels, tag, easy = false, odds }) {
  const level = levels && levelsText(levels);
  return (
    <li className="villagers-trade">
      <span className="villagers-art" aria-hidden="true">
        {trade.give.map((p) => (
          <PartSlot key={p.item} part={p} />
        ))}
        <Icon name="arrowRight" size={18} />
        <PartSlot part={trade.get} />
      </span>
      <span className="villagers-trade-text">
        <span className="visually-hidden">{tradeText(trade)}</span>
        <span className="villagers-trade-name">
          <span aria-hidden="true">{partText(isSale(trade) ? trade.get : trade.give[0])}</span>
          {tag && <span className="villagers-tag">{tag}</span>}
        </span>
        <span aria-hidden="true">{priceText(trade)}</span>
        {easy && trade.easy && <span className="villagers-note">{trade.easy}</span>}
        {level && <span className="villagers-note">{level}</span>}
        {tradeNotes(trade, odds).map((n) => (
          <span key={n} className="villagers-note">
            {n}
          </span>
        ))}
      </span>
    </li>
  );
}

/** Con qué se fabrica el bloque de un oficio: "4 + 1 → Atril". */
export function BlockRecipe({ job }) {
  const { block } = jobInfo(job);
  return (
    <div className="villagers-block">
      <span className="villagers-art" aria-hidden="true">
        {block.recipe.map((p) => (
          <PartSlot key={p.item} part={p} />
        ))}
        <Icon name="arrowRight" size={18} />
        <span className="slot slot-sm">
          <PixelIcon rows={JOB_ICONS[block.id]} size={32} />
        </span>
      </span>
      <span className="villagers-trade-text">
        <span className="villagers-trade-name">{block.name}</span>
        <span className="villagers-note">
          {recipeText(block.recipe)}. {block.note}
        </span>
      </span>
    </div>
  );
}

/** Lo que cambia para un oficio si el mundo tiene prendido el experimento. */
export function ExperimentNote({ job, version, world, onFind }) {
  const note = experimentNote(job, version);
  if (!note) return null;
  return (
    <details className="villagers-experiment">
      <summary>{t('¿Tu mundo tiene un experimento prendido?')}</summary>
      <div className="villagers-experiment-body">
        <p>
          <strong>{EXPERIMENT_NAME()}.</strong> {note}
        </p>
        {job === 'librarian' && (
          <>
            <p>{t('El de nivel Maestro siempre vende el primero de cada renglón; los demás salen antes.')}</p>
            <dl className="villagers-books">
              {EXPERIMENT_BOOKS().map((b) => (
                <div key={b.type}>
                  <dt>{VILLAGER_TYPES()[b.type]}</dt>
                  <dd>
                    <strong>{b.master}</strong>, {b.others.join(', ')}
                  </dd>
                </div>
              ))}
            </dl>
            <p>{t('En pantanos y selvas no hay aldeas: lleva dos aldeanos y que críen ahí, o cura a un aldeano zombi que haya aparecido ahí. Uno de otro lugar sigue siendo de donde era.')}</p>
            {world && (
              <div className="villagers-actions">
                {EXPERIMENT_BIOMES.map((p) => (
                  <FindOnMap key={p.id} place={p} world={world} onFind={onFind} />
                ))}
              </div>
            )}
          </>
        )}
        <p className="muted">{t('Se prende al crear o editar el mundo, y después ya no se puede quitar. Hasta la 26.70 no es parte del juego normal.')}</p>
      </div>
    </details>
  );
}
