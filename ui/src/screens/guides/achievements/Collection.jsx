// Un logro que pide varios lugares: cuántos llevas, cuál sigue y la lista para palomear.

import { useState } from 'react';
import { targetLabel } from '../../../map/nearest-tool.mjs';
import { lootItem } from '../../../../../core/guides/loot/items.mjs';
import { bestText, whereToGet } from '../../../../../core/guides/loot/plan.mjs';
import { nextStop, stopsAt } from '../../../../../core/guides/achievements/progress.mjs';
import CheckList from '../kit/CheckList.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import { LOOT_ICONS } from '../loot/icons.mjs';
import { GoalName, GuideButton } from './GoalRow.jsx';
import { t } from '../../../../../core/i18n/index.mjs';

/** Las listas desplegadas: siguen así al volver del mapa, hasta cerrar la app. */
const unfolded = new Set();

/** Una parada como renglón de CheckList: un bioma, o la plantilla y dónde sale. */
function rowOf(stop, version) {
  if (stop.place) return { id: stop.id, label: targetLabel(stop.place), places: [stop.place] };
  return { id: stop.id, label: lootItem(stop.loot).name, rows: LOOT_ICONS[stop.loot], note: bestText(stop.loot, version), places: whereToGet(stop.loot, version).groups[0]?.places ?? [] };
}

/** @param {{ start: boolean }} props  start: se abre ya desplegado */
export default function Collection({ goal, have, done, version, start, onDone, onStop, world, onFind, onOpenGuide }) {
  const [open, setOpen] = useState(start || unfolded.has(goal.id));
  function unfold(next) {
    if (next) unfolded.add(goal.id);
    else unfolded.delete(goal.id);
    setOpen(next);
  }
  const stops = stopsAt(goal, version);
  const following = done ? null : nextStop(goal, have, version);
  const easy = stops.filter((s) => s.easy);
  const rest = stops.filter((s) => !s.easy);
  const list = (some) => <CheckList items={some.map((s) => rowOf(s, version))} have={new Set(have)} onToggle={onStop} world={world} onFind={onFind} />;
  const next = following && rowOf(following, version);

  return (
    <details className="goal-many" data-goal={goal.id} data-done={done || undefined} open={open} onToggle={(e) => unfold(e.currentTarget.open)}>
      <summary>
        <span className="goal-many-text">
          <GoalName goal={goal} />
          <span className="goal-how">{goal.how}</span>
        </span>
        <span className="goal-count">{done ? t('Ya lo tienes') : t('{done} de {total}', { done: Math.min(have.length, goal.need), total: goal.need })}</span>
      </summary>
      <div className="goal-many-body">
        <p className="muted">{goal.note}</p>
        <label className="goal-have">
          <input type="checkbox" checked={done} onChange={onDone} />
          {t('Ya tengo este logro')}
        </label>
        {next && (
          <div className="goal-following">
            <p aria-live="polite">{t('Sigue: {place}', { place: next.label })}</p>
            {next.places.map((p) => (
              <FindOnMap key={p.id} place={p} world={world} onFind={onFind} />
            ))}
          </div>
        )}
        <GuideButton goal={goal} onOpenGuide={onOpenGuide} />
        {easy.length > 0 && <h3>{t('Los más fáciles de encontrar')}</h3>}
        {easy.length > 0 && list(easy)}
        {easy.length > 0 && <h3>{t('Los demás que cuentan')}</h3>}
        {list(rest)}
      </div>
    </details>
  );
}
