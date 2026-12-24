// A qué altura minar: eliges un mineral y te dice la mejor Y según la versión, con el dibujo de
// cuánto hay a cada altura. Las cuentas están en core/guides/mining/; aquí solo se dibujan.

import { useEffect, useRef, useState } from 'react';
import { calmBehavior } from '../../../components/calm-scroll.js';
import Icon from '../../../components/Icon.jsx';
import { keepFocus } from '../../../components/keep-focus.js';
import { tRich } from '../../../components/rich-text.js';
import { biomesFor } from '../../../map/biomes.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import { biomeText, cleanMining, dropText, enchantText, extraText, fortuneWorks, miningSteps, pickText, rangeText, startHeight, whyText, yText } from '../../../../../core/guides/mining/advice.mjs';
import { bestHeights, oreRanges, oresAt, worldShape } from '../../../../../core/guides/mining/distribution.mjs';
import { MINING_MILESTONES, ORES, ORE_BIOMES, oreById } from '../../../../../core/guides/mining/ores.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import FindOnMap from '../kit/FindOnMap.jsx';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { isFresh } from '../kit/opened-with.mjs';
import Slot from '../kit/Slot.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import HeightColumn from './HeightColumn.jsx';
import { GUIDE_ICON, ORE_ICONS, PICKAXE_ICONS } from './icons.mjs';
import { LEVELS, goodHereText, heightNote, missingText, oldWorldText, otherSpots, rangeRows } from './mining-text.mjs';
import './mining.css';
import { t } from '../../../../../core/i18n/index.mjs';

/** Desde este ancho la respuesta queda a la vista al elegir (mining.css). */
const WIDE = '(min-width: 1000px)';
const openWith = (saved, params) => (oreById(params.ore) ? { ...saved, ore: params.ore } : saved);

/**
 * `params`: `{ ore }`, uno de OreId (core/guides/mining/ores.mjs).
 * @param {import('../registry.js').GuideProps} props
 */
export default function MiningGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('mining');
  const picker = useGuideVersion(world, MINING_MILESTONES);
  const { version } = picker;
  const [saved, setSaved] = useGuideMemory(world?.id, 'mining', cleanMining, params, openWith);
  const ore = oreById(saved.ore);
  const [inBiome, setInBiome] = useState(false);
  const [moved, setMoved] = useState({ key: null, y: 0 });
  const columnRef = useRef(null);
  const answerRef = useRef(null);
  // También al llegar del buscador con un mineral: lo que se busca es su altura.
  const chosen = useRef(isFresh(params) && Boolean(oreById(params.ore)));

  const special = ORE_BIOMES[ore.id];
  const biome = special?.changesHeights && inBiome ? special.biome : ore.home ?? null;
  const known = inVersion(ore, version);
  // La línea vuelve a la mejor altura al cambiar de mineral, de versión o de bioma.
  const start = startHeight(ore, version, biome);
  const key = `${ore.id}|${version}|${biome}`;
  const y = moved.key === key ? moved.y : start;
  const setY = (next) => setMoved({ key, y: next });

  // En una ventana angosta la respuesta queda debajo de los diez minerales: se trae a la vista.
  useEffect(() => {
    if (chosen.current && !window.matchMedia?.(WIDE).matches) answerRef.current?.scrollIntoView({ block: 'start' });
    chosen.current = false;
  });

  function choose(next) {
    chosen.current = true;
    setInBiome(false);
    setSaved({ ore: next.id });
  }

  function show(next) {
    setY(next);
    columnRef.current?.scrollIntoView({ block: 'nearest', behavior: calmBehavior() });
  }

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={picker} back={back}>
      <section className="guide-card" aria-labelledby="mining-pick">
        <h2 id="mining-pick">{t('¿Qué buscas?')}</h2>
        <div className="slot-grid mining-ores">
          {ORES().map((o) => {
            const here = inVersion(o, version);
            return (
              <Slot
                key={o.id}
                rows={ORE_ICONS[o.id]}
                label={o.label}
                note={here ? null : t('Desde la {since}', { since: o.since })}
                selected={o === ore}
                disabled={!here}
                onClick={() => choose(o)}
              />
            );
          })}
        </div>
      </section>

      {known ? (
        <div className="mining-layout">
          <Best ref={answerRef} ore={ore} version={version} biome={biome} world={world} inBiome={inBiome} onBiome={setInBiome} onShow={show} onFind={onFind} onOpenGuide={onOpenGuide} />
          <section className="guide-card mining-heights" aria-labelledby="mining-heights" ref={columnRef}>
            <h2 id="mining-heights">{t('{label} a cada altura', { label: ore.label })}</h2>
            <div className="mining-heights-row">
              <HeightColumn ore={ore} version={version} biome={biome} y={y} onChange={setY} />
              <Here ore={ore} version={version} biome={biome} y={y} start={start} onChange={setY} />
            </div>
            <details className="mining-ranges">
              <summary>{t('Las alturas en texto')}</summary>
              <dl>
                {rangeRows(ore, version, biome).map((r) => (
                  <div key={r.level}>
                    <dt>{r.label}</dt>
                    <dd>{r.text}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>
          <section className="guide-card mining-how" aria-labelledby="mining-how">
            <h2 id="mining-how">{t('Cómo minar ahí')}</h2>
            <ol className="step-list">
              {miningSteps(ore, version, biome).map((step) => (
                <li key={step}>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            {ore.dim === 'nether' && (
              <button type="button" className="btn btn-sm mining-link" onClick={() => onOpenGuide('potions', { effect: 'fire_resistance' })}>
                {t('Poción de resistencia al fuego')}
                <Icon name="arrowRight" size={16} />
              </button>
            )}
          </section>
        </div>
      ) : (
        <p ref={answerRef} className="guide-card" role="status">
          {t('{label}: sale desde la versión {since}. Elige otro mineral u otra versión arriba.', { label: ore.label, since: ore.since })}
        </p>
      )}
    </GuideFrame>
  );
}

/** El renglón chico y el número grande. */
const ANSWER = {
  label: (inner) => <span className="mining-answer-label">{inner}</span>,
  y: (inner) => <span className="mining-answer-y">{inner}</span>,
};

/** La respuesta: la mejor altura, por qué, con qué pico y qué biomas ayudan. */
function Best({ ref, ore, version, biome, world, inBiome, onBiome, onShow, onFind, onOpenGuide }) {
  const { main } = bestHeights(ore, version, biome);
  const spots = otherSpots(ore, version, biome);
  const special = ORE_BIOMES[ore.id];
  const about = biomeText(ore, version);
  const extra = extraText(ore, version);
  // Solo los biomas que el mapa de este mundo conoce: su generación puede ser más vieja que el juego.
  const places = about && world ? special.find.filter((id) => biomesFor(ore.dim, world.genVersion).includes(id)) : [];
  return (
    <section ref={ref} className="guide-card mining-best" aria-labelledby="mining-best">
      <div className="mining-answer">
        <span className="slot slot-lg" aria-hidden="true">
          <PixelIcon rows={ORE_ICONS[ore.id]} size={48} />
        </span>
        <h2 id="mining-best">
          {main.wide
            ? tRich('<label>{ore}: da igual la altura de</label> <y>{range}</y>', { ore: ore.label, range: rangeText(main) }, ANSWER)
            : tRich('<label>{ore}: la mejor altura</label> <y>{height}</y>', { ore: ore.label, height: yText(main.y) }, ANSWER)}
        </h2>
      </div>
      <p>{whyText(ore, version, biome)}</p>
      {spots.length > 0 && (
        <ul className="mining-spots" aria-label={t('Otras alturas que sirven')}>
          {spots.map((s) => (
            <li key={s.y}>
              <button type="button" onClick={() => onShow(s.y)}>
                <strong>{yText(s.y)}</strong>
                <span>{s.text}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <dl className="mining-facts">
        <div>
          <dt>{t('Sale de')}</dt>
          <dd>{oreRanges(ore, version, biome).map(rangeText).join(', ')}</dd>
        </div>
        <div>
          <dt>{t('Pico')}</dt>
          <dd className="mining-pickaxe">
            <PixelIcon rows={PICKAXE_ICONS[ore.pick]} size={32} />
            {pickText(ore, version)}
          </dd>
        </div>
        <div>
          <dt>{t('Suelta')}</dt>
          <dd>{dropText(ore, version)}</dd>
        </div>
        <div>
          <dt>{t('Encantar')}</dt>
          <dd>
            {enchantText(ore, version)}
            {fortuneWorks(ore, version) && (
              <button type="button" className="mining-inline" onClick={() => onOpenGuide('enchanting', { item: 'pickaxe' })}>
                {t('Encantamientos del pico')}
              </button>
            )}
          </dd>
        </div>
      </dl>

      {about && (
        <div className="mining-biomes">
          <h3>{t('Biomas')}</h3>
          <p>{about}</p>
          {special.changesHeights && (
            <div className="segmented" role="group" aria-label={t('Ver las alturas de')}>
              <button type="button" aria-pressed={!inBiome} onClick={() => onBiome(false)}>
                {t('Cualquier bioma')}
              </button>
              <button type="button" aria-pressed={inBiome} onClick={() => onBiome(true)}>
                {t('Tierras baldías')}
              </button>
            </div>
          )}
          {places.length > 0 && (
            <div className="mining-find">
              <span className="mining-small">{t('Buscar en mi mapa:')}</span>
              {places.map((id) => (
                <FindOnMap key={id} place={{ kind: 'biome', id, dim: ore.dim }} world={world} onFind={onFind} />
              ))}
            </div>
          )}
        </div>
      )}
      {extra && <p className="mining-small">{extra}</p>}
      {ore.dim === 'overworld' && <p className="mining-small">{oldWorldText(version)}</p>}
    </section>
  );
}

/** Lo que sale a la altura de la línea, del que mejor va al que peor. */
function Here({ ore, version, biome, y, start, onChange }) {
  const list = oresAt(y, ore.dim, version, biome);
  const { rockFrom, rockTo } = worldShape(ore.dim, version);
  const note = heightNote(y, ore.dim, version);
  const missing = missingText(list);
  return (
    <div className="mining-here">
      <div className="mining-step">
        <button type="button" className="btn-icon" aria-label={t('Bajar un bloque')} disabled={y <= rockFrom} onClick={() => onChange(y - 1)}>
          −
        </button>
        <strong>{yText(y)}</strong>
        <button type="button" className="btn-icon" aria-label={t('Subir un bloque')} disabled={y >= rockTo} onClick={() => onChange(y + 1)}>
          +
        </button>
      </div>
      <p className="mining-good" aria-live="polite">
        {goodHereText(list)}
      </p>
      <ul className="mining-list" aria-label={t('Qué sale a {y}', { y: yText(y) })}>
        {list
          .filter((o) => o.level !== 'none')
          .map(({ ore: o, level }) => (
            <li key={o.id} data-picked={o.id === ore.id || undefined}>
              <PixelIcon rows={ORE_ICONS[o.id]} size={32} />
              <span className="mining-list-text">
                <span className="mining-list-name">{o.label}</span>
                <span className="mining-list-level">
                  <Meter blocks={LEVELS()[level].blocks} />
                  {LEVELS()[level].label}
                </span>
                {o.home && <span className="mining-list-level">{t('Solo en montañas')}</span>}
              </span>
            </li>
          ))}
      </ul>
      {missing && <p className="mining-small">{missing}</p>}
      {note && <p className="mining-small">{note}</p>}
      {y !== start && (
        <button
          type="button"
          className="mining-inline"
          onClick={(e) => {
            keepFocus(e, '.mining-here', '.mining-step button:not(:disabled)');
            onChange(start);
          }}
        >
          {t('Volver a {start}', { start: yText(start) })}
        </button>
      )}
    </div>
  );
}

function Meter({ blocks }) {
  return (
    <span className="mining-meter" aria-hidden="true">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} data-on={n <= blocks || undefined} />
      ))}
    </span>
  );
}
