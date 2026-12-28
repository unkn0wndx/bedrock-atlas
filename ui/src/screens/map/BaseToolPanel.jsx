// Panel de "Dónde hacer mi base" en el mapa. Primero, qué se quiere cerca: una idea lista o algo de
// la lista (TargetPicker.jsx). Después, el lugar encontrado con lo que tiene cerca, y abajo qué tan
// cerca y desde dónde se busca. Lo que cuenta y los textos están en ui/src/map/base-tool.mjs.

import { useState } from 'react';
import { WALK_SPEED } from '../../../../core/tools/index.mjs';
import { NEAR_CHOICES, baseNotes, noPlaceText, placeVerdict, thingText, wishLabel } from '../../map/base-tool.mjs';
import { BIOMES, biomeLabel } from '../../map/biomes.mjs';
import { Icon } from '../../map/icons.jsx';
import { MAX_WISHES, sameTarget } from '../../map/map-tools.mjs';
import { formatBlocks } from '../../map/measure.mjs';
import { travelText } from '../../map/nearest-tool.mjs';
import { statusLabel } from '../../map/structure-types.mjs';
import { formatWalk } from '../../map/tool-text.js';
import '../tools/tools.css';
import { axis } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import TargetPicker, { TargetIcon } from './TargetPicker.jsx';
import ToolOrigin from './ToolOrigin.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import { formatNumber, t } from '../../../../core/i18n/index.mjs';

/** Lo que se sabe de una estructura cercana: que puede no existir, o su estado. */
function thingNote(thing) {
  if (!thing?.item) return null;
  if (thing.maybe) return t('Puede no existir');
  if (thing.item.status !== 'unchecked') return statusLabel(thing.item.status);
  return thing.item.added ? t('La agregaste tú') : null;
}

/** Un renglón de lo que se pidió: dónde queda y cómo quitarlo. */
function Wish({ wish, thing, result, colors, onRemove, onDetail }) {
  const known = Boolean(result?.place);
  const note = thingNote(thing);
  const label = wishLabel(wish);
  return (
    <li className="map-base-wish" data-met={known ? Boolean(thing?.met) : undefined}>
      <TargetIcon target={wish} colors={colors} />
      <span className="map-base-wish-text">
        <strong>{label}</strong>
        {known && (
          <span>
            {!thing?.met && <Icon name="warning" size={14} />}
            {thingText(thing, result)}
          </span>
        )}
        {note && <span className="map-base-note" data-maybe={thing.maybe}>{note}</span>}
      </span>
      {thing?.item && (
        <button type="button" className="map-icon-btn" aria-label={t('Ver detalle de {name}', { name: label })} title={t('Ver detalle')} onClick={() => onDetail(thing.item)}>
          <Icon name="next" size={18} />
        </button>
      )}
      <button type="button" className="map-icon-btn" aria-label={t('Quitar {name}', { name: label })} title={t('Quitar')} onClick={onRemove}>
        <Icon name="close" size={16} />
      </button>
    </li>
  );
}

/** Pasar de un lugar a otro. En la orilla se apaga sin `disabled`, para no perder el foco. */
function StepButton({ icon, label, off, onClick }) {
  return (
    <button type="button" className="map-icon-btn" aria-label={label} title={label} aria-disabled={off} onClick={() => !off && onClick()}>
      <Icon name={icon} size={20} />
    </button>
  );
}

/** Qué decir mientras no hay un lugar que mostrar. */
function noPlace({ result, finder, asked }) {
  if (!asked) return t('Elige desde dónde buscar.');
  if (finder.error) return t('No se pudo buscar: {error}', { error: finder.error });
  if (result?.done) return noPlaceText(result);
  if (finder.stopped) return result?.reach ? t('Búsqueda detenida. Ya se vio hasta {reach}.', { reach: formatBlocks(result.reach) }) : t('Búsqueda detenida.');
  return t('Buscando lugares…');
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').BaseTool,
 *   result: import('../../map/base-tool.mjs').BaseResult|null,
 *   finder: { running: boolean, stopped: boolean, error: string|null, stop: () => void, resume: () => void },
 *   options: import('../../map/nearest-tool.mjs').NearestOption[],
 *   ideas: { id: string, label: string, wishes: import('../../map/map-tools.mjs').NearestTarget[] }[],
 *   colors: Record<string, string>|null,
 *   places: { id: string, label: string }[],
 *   saved: boolean,
 *   doubt?: string|null,
 *   onIdea: (wishes: import('../../map/map-tools.mjs').NearestTarget[]) => void,
 *   onAdd: (wish: import('../../map/map-tools.mjs').NearestTarget) => void,
 *   onRemove: (wish: import('../../map/map-tools.mjs').NearestTarget) => void,
 *   onNear: (blocks: number) => void,
 *   onShow: (at: number) => void,
 *   onPlace: (id: string) => void,
 *   onTypePoint: (point: { x: number, z: number }|null) => void,
 *   onWait: () => void,
 *   onFocus: () => void,
 *   onDetail: (item: import('../../map/marks.mjs').StructureItem) => void,
 *   onSave: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   saved: ya hay un marcador en ese lugar. doubt: por qué lo encontrado puede no existir en este
 *   mundo. onShow: pasa a otro de los lugares.
 */
export default function BaseToolPanel({
  tool,
  result,
  finder,
  options,
  ideas,
  colors,
  places,
  saved,
  doubt = null,
  onIdea,
  onAdd,
  onRemove,
  onNear,
  onShow,
  onPlace,
  onTypePoint,
  onWait,
  onFocus,
  onDetail,
  onSave,
  onCopy,
  onClose,
}) {
  const [adding, setAdding] = useState(false);
  const { wishes } = tool;

  // Lo que se tocó ya no existe al pasar de una vista a la otra: el foco va al título.
  const settle = () => setTimeout(rescueFocus, 0);
  function go(open) {
    setAdding(open);
    settle();
  }

  if (!wishes.length || adding) {
    return (
      // Con `key`, cada vista empieza desde arriba aunque la otra se haya deslizado.
      <aside key="pick" className="map-panel map-tool-panel" aria-label={t('Dónde hacer mi base')}>
        <ToolPanelHead tool="base" onClose={onClose}>
          {t('Elige qué quieres tener cerca y el mapa busca los mejores lugares.')}
        </ToolPanelHead>
        {doubt && <p className="map-tool-note map-tool-doubt">{doubt}</p>}
        {!wishes.length && ideas.length > 0 && (
          <div className="map-base-ideas" role="group" aria-label={t('Ideas para empezar')}>
            <span className="map-label" aria-hidden="true">
              {t('Ideas para empezar')}
            </span>
            {ideas.map((idea) => (
              <button
                key={idea.id}
                type="button"
                className="map-btn-secondary map-base-idea"
                onClick={() => {
                  onIdea(idea.wishes);
                  settle();
                }}
              >
                <span className="map-base-idea-icons">
                  {idea.wishes.map((w) => (
                    <TargetIcon key={w.id} target={w} colors={colors} />
                  ))}
                </span>
                {idea.label}
              </button>
            ))}
          </div>
        )}
        {wishes.length > 0 && (
          <div className="map-btn-row">
            <button type="button" className="map-btn-secondary" onClick={() => go(false)}>
              <Icon name="back" size={18} />
              {t('Volver a los lugares')}
            </button>
          </div>
        )}
        <TargetPicker
          label={wishes.length ? t('Qué más quieres cerca') : t('O elige tú qué quieres cerca')}
          options={options.filter((o) => !wishes.some((w) => sameTarget(w, o)))}
          colors={colors}
          dim="overworld"
          takeFocus={wishes.length > 0}
          onPick={(wish) => {
            onAdd(wish);
            go(false);
          }}
          onCancel={wishes.length ? () => go(false) : undefined}
        />
      </aside>
    );
  }

  const asked = Boolean(tool.origin) && !tool.waiting;
  const shown = asked ? result : null;
  const place = shown?.place ?? null;
  const running = asked && finder.running;
  const total = shown?.places.length ?? 0;
  return (
    <aside key="result" className="map-panel map-tool-panel" aria-label={t('Dónde hacer mi base')}>
      <ToolPanelHead tool="base" onClose={onClose} />
      {doubt && <p className="map-tool-note map-tool-doubt">{doubt}</p>}

      {/* Lo primero es el resultado: en el teléfono se ve sin deslizar el panel. */}
      <div className="map-measure-total map-tool-box map-near-box map-base-box">
        {total > 1 && (
          <div className="map-base-steps" role="group" aria-label={t('Lugares')}>
            <StepButton icon="back" label={t('Lugar anterior')} off={shown.at === 0} onClick={() => onShow(shown.at - 1)} />
            <StepButton icon="next" label={t('Lugar siguiente')} off={shown.at === total - 1} onClick={() => onShow(shown.at + 1)} />
          </div>
        )}
        <div className="map-near-text" aria-live="polite">
          {place ? (
            <>
              <span className="map-label">{t('Lugar {n} de {total}', { n: shown.at + 1, total })}</span>
              <span className="map-tool-range">
                {axis('X', place.x)} · {axis('Z', place.z)}
              </span>
              <span className="map-tool-walk">{travelText(place.travel)}</span>
              {BIOMES()[place.biome] && <span className="map-measure-note">{t('Bioma: {biome}', { biome: biomeLabel(place.biome) })}</span>}
              <span className="map-base-verdict" data-complete={shown.complete}>
                <Icon name={shown.complete ? 'check' : 'warning'} size={16} />
                {placeVerdict(tool, shown)}
              </span>
            </>
          ) : (
            <span>{noPlace({ result: shown, finder, asked })}</span>
          )}
        </div>
        {running && (
          <div className="map-near-progress">
            <progress max={result?.limit ?? 1} value={result?.reach ?? 0} aria-label={t('Hasta dónde se buscó')} />
            <span className="map-measure-note">
              {place ? t('Buscando más lugares…') : t('Se busca hasta {limit}', { limit: formatBlocks(result?.limit ?? 0) })}
            </span>
          </div>
        )}
        {place && shown.done && shown.complete && shown.reach >= shown.limit && shown.at === total - 1 && (
          <span className="map-measure-note">{t('No hay más lugares así a menos de {limit}.', { limit: formatBlocks(shown.limit) })}</span>
        )}
        <div className="map-btn-row">
          {running && (
            <button type="button" className="map-btn-secondary" onClick={finder.stop}>
              {t('Cancelar')}
            </button>
          )}
          {asked && (finder.stopped || finder.error) && (
            <button type="button" className="map-btn-secondary" onClick={finder.resume}>
              {finder.error ? t('Reintentar') : t('Seguir buscando')}
            </button>
          )}
        </div>
      </div>

      {place && (
        <div className="map-btn-row">
          <button type="button" className="map-btn-primary" aria-disabled={saved} onClick={() => !saved && onSave()}>
            <Icon name={saved ? 'check' : 'pin'} size={18} />
            {saved ? t('Ya está guardado') : t('Guardar marcador')}
          </button>
          <button type="button" className="map-btn-secondary" onClick={onFocus}>
            <Icon name="target" size={18} />
            {t('Centrar')}
          </button>
          <button type="button" className="map-btn-secondary" onClick={onCopy}>
            <Icon name="copy" size={18} />
            {t('Copiar')}
          </button>
        </div>
      )}

      <div className="map-base-near">
        <span className="map-label" id="base-near-title">
          {t('Lo que quieres cerca')}
        </span>
        <ul className="map-base-wishes" aria-labelledby="base-near-title">
          {wishes.map((w, i) => (
            <Wish
              key={`${w.kind}|${w.id}|${w.want ?? ''}`}
              wish={w}
              thing={place?.things[i] ?? null}
              result={shown}
              colors={colors}
              onRemove={() => {
                onRemove(w);
                settle();
              }}
              onDetail={onDetail}
            />
          ))}
        </ul>
        {wishes.length < MAX_WISHES ? (
          <button type="button" className="map-btn-secondary" onClick={() => go(true)}>
            <Icon name="plus" size={18} />
            {t('Agregar otra cosa')}
          </button>
        ) : (
          <span className="map-measure-note">{t('Son {max} cosas como máximo.', { max: MAX_WISHES })}</span>
        )}
      </div>

      <div className="map-base-near">
        <span className="map-label" id="base-reach-title">
          {t('A cuántos bloques')}
        </span>
        <div className="segmented map-base-reach" role="group" aria-labelledby="base-reach-title">
          {NEAR_CHOICES.map((n) => (
            <button key={n} type="button" aria-pressed={tool.near === n} onClick={() => onNear(n)}>
              {formatNumber(n)}
            </button>
          ))}
        </div>
        <span className="map-measure-note">{t('Cada cosa, a {distance} o menos: {walk}.', { distance: formatBlocks(tool.near), walk: formatWalk(tool.near / WALK_SPEED) })}</span>
      </div>

      <ToolOrigin tool={tool} places={places} onPlace={onPlace} onTypePoint={onTypePoint} onWait={onWait} />

      {shown &&
        baseNotes(place, shown.unknown).map((note) => (
          <p key={note} className="map-tool-note">
            {note}
          </p>
        ))}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          {t('Terminar')}
        </button>
      </div>
    </aside>
  );
}
