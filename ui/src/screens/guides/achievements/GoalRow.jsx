// Un logro que se cumple en un lugar: se palomea, y dice qué hacer y dónde buscarlo.

import { PixelIcon, StructureIcon } from '../../../map/icons.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import { BIOME_ICON } from './icons.mjs';
import { t } from '../../../../../core/i18n/index.mjs';

/** El nombre del logro y el que tiene en inglés, si es otro. */
export function GoalName({ goal }) {
  return (
    <span className="goal-name">
      <span className="check-label">{goal.title}</span>
      {goal.en !== goal.title && (
        <span className="goal-en" lang="en">
          {goal.en}
        </span>
      )}
    </span>
  );
}

/** El dibujo del lugar: su estructura, o una bandera si es un bioma. */
export function PlaceIcon({ place }) {
  return (
    <span className="slot slot-sm" aria-hidden="true">
      {place.kind === 'structure' ? <StructureIcon type={place.id} size={32} /> : <PixelIcon rows={BIOME_ICON} size={32} />}
    </span>
  );
}

/** Abre la guía que ayuda con ese logro. */
export function GuideButton({ goal, onOpenGuide }) {
  if (!goal.guide) return null;
  const { id, params, label } = goal.guide;
  return (
    <button type="button" className="btn btn-sm goal-guide" onClick={() => onOpenGuide(id, params)}>
      {label}
    </button>
  );
}

export default function GoalRow({ goal, done, onDone, world, onFind, onOpenGuide }) {
  return (
    <li className="check-row" data-goal={goal.id} data-done={done || undefined}>
      <label className="check-main">
        <input type="checkbox" checked={done} onChange={onDone} />
        <PlaceIcon place={goal.places[0]} />
        <span className="check-text">
          <GoalName goal={goal} />
          <span className="goal-how">{goal.how}</span>
          {goal.note && <span className="check-note">{goal.note}</span>}
        </span>
      </label>
      {!done && (world || goal.guide) && (
        <div className="goals-actions goal-row-actions">
          {goal.places.map((p) => (
            <FindOnMap key={`${p.kind}|${p.id}`} place={p} world={world} onFind={onFind} />
          ))}
          <GuideButton goal={goal} onOpenGuide={onOpenGuide} />
        </div>
      )}
      <span className="visually-hidden">{done ? t('Ya lo tienes') : ''}</span>
    </li>
  );
}
