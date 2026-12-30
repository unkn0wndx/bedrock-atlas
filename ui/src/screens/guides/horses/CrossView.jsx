// "Cruzar por color": los dos padres, cómo puede salir la cría y cuántas hacen falta para una en
// especial.

import { lookText } from '../../../../../core/guides/horses/advice.mjs';
import { HORSE_BIOMES } from '../../../../../core/guides/horses/data.mjs';
import { likelyFoals, newBreeding } from '../../../../../core/guides/horses/plan.mjs';
import { chanceText } from '../../../../../core/guides/loot/plan.mjs';
import { t } from '../../../../../core/i18n/index.mjs';
import { biomesFor } from '../../../map/biomes.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import FindOnMap from '../kit/FindOnMap.jsx';
import LookPicker from './LookPicker.jsx';
import { wantAnswer } from './horses-text.mjs';
import { HORSES } from './icons.mjs';

export default function CrossView({ state, change, changeHorse, version, world, onFind }) {
  const { a, b, want } = state;
  return (
    <div className="horses-cross">
      <Parent title={t('Un padre')} horse={a} onChange={(patch) => changeHorse('a', patch)} />
      <Parent title={t('El otro')} horse={b} onChange={(patch) => changeHorse('b', patch)} />
      <Foals a={a} b={b} version={version} />
      <Want want={want} a={a} b={b} version={version} world={world} onFind={onFind} onChange={(patch) => change({ want: { ...want, ...patch } })} />
    </div>
  );
}

function Parent({ title, horse, onChange }) {
  return (
    <section className="guide-card" aria-label={title}>
      <div className="horses-head">
        <span className="slot slot-lg" aria-hidden="true">
          <PixelIcon rows={HORSES[horse.color][horse.mark]} size={48} />
        </span>
        <div>
          <h2>{title}</h2>
          <p className="horses-small">{lookText(horse)}</p>
        </div>
      </div>
      <LookPicker look={horse} onChange={onChange} />
    </section>
  );
}

function Foals({ a, b, version }) {
  const { looks, rest } = likelyFoals(a, b, version);
  const top = Math.max(looks[0].chance, rest);
  return (
    <section className="guide-card" aria-labelledby="horses-foals">
      <h2 id="horses-foals">{t('Así puede salir la cría')}</h2>
      <ul className="horses-odds">
        {looks.map((x) => (
          <li key={`${x.color}-${x.mark}`}>
            <PixelIcon rows={HORSES[x.color][x.mark]} size={32} />
            <Odds label={lookText(x)} chance={x.chance} top={top} />
          </li>
        ))}
        {rest > 0.0001 && (
          <li>
            <span className="horses-surprise" aria-hidden="true">
              ?
            </span>
            <Odds label={t('Algo que no tienen sus padres')} chance={rest} top={top} />
          </li>
        )}
      </ul>
      <p className="horses-small">
        {newBreeding(version)
          ? t('El color y las manchas se sortean aparte. Los colores no se mezclan: de blanco con negro no sale gris.')
          : t('En tu versión la cría siempre copia el color y las manchas de sus padres. Desde la 1.19.70 a veces sale algo distinto.')}
      </p>
    </section>
  );
}

function Odds({ label, chance, top }) {
  return (
    <span className="horses-odds-text">
      <span>{label}</span>
      <strong>{chanceText(chance)}</strong>
      <span className="horses-bar" aria-hidden="true">
        <span style={{ width: `${(chance / top) * 100}%` }} />
      </span>
    </span>
  );
}

function Want({ want, a, b, version, world, onFind, onChange }) {
  const answer = wantAnswer(want, a, b, version);
  const places = answer?.herd && world ? HORSE_BIOMES.filter((id) => biomesFor('overworld', world.genVersion).includes(id)) : [];
  return (
    <section className="guide-card" aria-labelledby="horses-want">
      <h2 id="horses-want">{t('¿Buscas una cría en especial?')}</h2>
      <LookPicker look={want} any onChange={onChange} />
      <div className="horses-answer" role="status" data-empty={!answer || undefined}>
        {answer ? (
          <>
            <PixelIcon rows={HORSES[want.color ?? a.color][want.mark ?? 'none']} size={48} />
            <div>
              <p>
                <strong>{answer.chance}</strong>
              </p>
              {answer.foals && <p>{answer.foals}</p>}
              {answer.herd && <p className="horses-small">{answer.herd}</p>}
            </div>
          </>
        ) : (
          <p>{t('Elige un color, unas manchas o las dos cosas, y te digo cuántas crías hacen falta.')}</p>
        )}
      </div>
      {places.length > 0 && (
        <div className="horses-find">
          <span className="horses-small">{t('Buscar en mi mapa:')}</span>
          <FindOnMap places={places.map((id) => ({ kind: 'biome', id, dim: 'overworld' }))} world={world} onFind={onFind} />
        </div>
      )}
    </section>
  );
}
