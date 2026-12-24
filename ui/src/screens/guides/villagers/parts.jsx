// Piezas de la guía de aldeanos: un intercambio, el bloque de trabajo, el selector que se
// recoge en pantallas angostas y el aviso del experimento.

import { useEffect, useRef, useState } from 'react';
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

/**
 * Un selector que, en una columna, se recoge al elegir para que el resultado quede a la vista.
 * @param {boolean} picked  si ya hay algo elegido al abrir
 */
export function usePicker(picked) {
  const [open, setOpen] = useState(!picked);
  const body = useRef(null);
  const result = useRef(null);
  const moved = useRef(null);

  useEffect(() => {
    // Lo que tenía el foco ya no se ve: pasa al resultado, o a lo elegido si se volvió a abrir.
    if (moved.current === 'picked' && !body.current?.offsetParent) result.current?.focus();
    if (moved.current === 'open') body.current?.querySelector('[aria-pressed="true"]')?.focus();
    moved.current = null;
  });

  return {
    open,
    body,
    result,
    close() {
      moved.current = 'picked';
      setOpen(false);
    },
    reopen() {
      moved.current = 'open';
      setOpen(true);
    },
  };
}

/**
 * @param {{
 *   title: string, picker: ReturnType<typeof usePicker>,
 *   chosen: { name: string, rows: string[] }|null, change: string,
 *   children: import('react').ReactNode,
 * }} props  chosen: lo elegido, para la versión recogida; change: el botón que lo abre otra vez
 */
export function Picker({ title, picker, chosen, change, children }) {
  return (
    <section className="guide-card villagers-picker" data-open={picker.open || !chosen}>
      <h2>{title}</h2>
      {chosen && (
        <div className="villagers-chosen">
          <span className="slot slot-sm" aria-hidden="true">
            <PixelIcon rows={chosen.rows} size={32} />
          </span>
          <span className="villagers-chosen-name">{chosen.name}</span>
          <button type="button" className="btn btn-sm" onClick={picker.reopen}>
            {change}
          </button>
        </div>
      )}
      <div className="villagers-picker-body" ref={picker.body}>
        {children}
      </div>
    </section>
  );
}

/** El campo para buscar entre los espacios. Enter elige el primero. */
export function SearchField({ label, value, onChange, onEnter }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        type="search"
        className="input"
        value={value}
        autoComplete="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onEnter?.();
        }}
      />
    </label>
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
