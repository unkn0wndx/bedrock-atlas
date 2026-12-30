// A qué altura minar: eliges un mineral y te dice la mejor Y según la versión, con el dibujo de
// cuánto hay a cada altura. Las cuentas están en core/guides/mining/; aquí solo se dibujan.

import { useEffect, useRef, useState } from 'react';
import { calmBehavior } from '../../../components/calm-scroll.js';
import Icon from '../../../components/Icon.jsx';
import { tRich } from '../../../components/rich-text.js';
import { biomesFor } from '../../../map/biomes.mjs';
import { PixelIcon } from '../../../map/icons.jsx';
import { biomeText, cleanMining, dropText, enchantText, extraText, fortuneWorks, isMiningChoice, miningSteps, pickText, rangeText, startHeight, whyText, yText } from '../../../../../core/guides/mining/advice.mjs';
import { bestHeights, oreRanges } from '../../../../../core/guides/mining/distribution.mjs';
import { ALL_ORES, MINING_MILESTONES, ORES, ORE_BIOMES, oreById } from '../../../../../core/guides/mining/ores.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { inVersion } from '../../../../../core/guides/version.mjs';
import FindOnMap from '../kit/FindOnMap.jsx';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { isFresh } from '../kit/opened-with.mjs';
import Slot from '../kit/Slot.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import AllOres from './AllOres.jsx';
import HeightColumn from './HeightColumn.jsx';
import Here from './Here.jsx';
import { ALL_ICON, GUIDE_ICON, ORE_ICONS, PICKAXE_ICONS } from './icons.mjs';
import { oldWorldText, otherSpots, rangeRows } from './mining-text.mjs';
import './mining.css';
import { t } from '../../../../../core/i18n/index.mjs';

/** Desde este ancho la respuesta queda a la vista al elegir (mining.css). */
const WIDE = '(min-width: 1000px)';
const openWith = (saved, params) => (isMiningChoice(params.ore) ? { ...saved, ore: params.ore } : saved);

/**
 * `params`: `{ ore }`, uno de OreId o ALL_ORES (core/guides/mining/ores.mjs).
 * @param {import('../registry.js').GuideProps} props
 */
export default function MiningGuide({ world, params, back, onFind, onOpenGuide }) {
  const { title, summary } = gameGuide('mining');
  const picker = useGuideVersion(world, MINING_MILESTONES);
  const { version } = picker;
  const [saved, setSaved] = useGuideMemory(world?.id, 'mining', cleanMining, params, openWith);
  const answerRef = useRef(null);
  // También al llegar del buscador con un mineral: lo que se busca es su altura.
  const chosen = useRef(isFresh(params) && isMiningChoice(params.ore));

  // En una ventana angosta la respuesta queda debajo de los minerales: se trae a la vista.
  useEffect(() => {
    if (chosen.current && !window.matchMedia?.(WIDE).matches) answerRef.current?.scrollIntoView({ block: 'start' });
    chosen.current = false;
  });

  function choose(id) {
    chosen.current = true;
    setSaved({ ore: id });
  }

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={picker} back={back}>
      <section className="guide-card" aria-labelledby="mining-pick">
        <h2 id="mining-pick">{t('¿Qué buscas?')}</h2>
        <div className="slot-grid mining-ores">
          <Slot rows={ALL_ICON} label={t('Todos||los minerales')} selected={saved.ore === ALL_ORES} onClick={() => choose(ALL_ORES)} />
          {ORES().map((o) => {
            const here = inVersion(o, version);
            return (
              <Slot
                key={o.id}
                rows={ORE_ICONS[o.id]}
                label={o.label}
                note={here ? null : t('Desde la {since}', { since: o.since })}
                selected={o.id === saved.ore}
                disabled={!here}
                onClick={() => choose(o.id)}
              />
            );
          })}
        </div>
      </section>

      {saved.ore === ALL_ORES ? (
        <AllOres ref={answerRef} version={version} onPick={choose} />
      ) : (
        <OneOre key={saved.ore} ref={answerRef} ore={oreById(saved.ore)} version={version} world={world} onFind={onFind} onOpenGuide={onOpenGuide} />
      )}
    </GuideFrame>
  );
}

/** Un mineral: la respuesta, su columna y cómo minarlo. */
function OneOre({ ref, ore, version, world, onFind, onOpenGuide }) {
  const [inBiome, setInBiome] = useState(false);
  const [moved, setMoved] = useState({ key: null, y: 0 });
  const columnRef = useRef(null);

  const special = ORE_BIOMES[ore.id];
  const biome = special?.changesHeights && inBiome ? special.biome : ore.home ?? null;
  // La línea vuelve a la mejor altura al cambiar de versión o de bioma.
  const start = startHeight(ore, version, biome);
  const key = `${version}|${biome}`;
  const y = moved.key === key ? moved.y : start;
  const setY = (next) => setMoved({ key, y: next });

  function show(next) {
    setY(next);
    columnRef.current?.scrollIntoView({ block: 'nearest', behavior: calmBehavior() });
  }

  if (!inVersion(ore, version)) {
    return (
      <p ref={ref} className="guide-card" role="status">
        {t('{label}: sale desde la versión {since}. Elige otro mineral u otra versión arriba.', { label: ore.label, since: ore.since })}
      </p>
    );
  }

  return (
    <div className="mining-layout">
      <Best ref={ref} ore={ore} version={version} biome={biome} world={world} inBiome={inBiome} onBiome={setInBiome} onShow={show} onFind={onFind} onOpenGuide={onOpenGuide} />
      <section className="guide-card mining-heights" aria-labelledby="mining-heights" ref={columnRef}>
        <h2 id="mining-heights">{t('{label} a cada altura', { label: ore.label })}</h2>
        <div className="mining-heights-row">
          <HeightColumn ore={ore} version={version} biome={biome} y={y} onChange={setY} />
          <Here dim={ore.dim} version={version} biome={biome} picked={ore.id} y={y} start={start} onChange={setY} />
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
            <span>
              {pickText(ore, version)}
              <button type="button" className="mining-inline" onClick={() => onOpenGuide('pickaxes', { pick: ore.pick })}>
                {t('Qué más saca ese pico')}
              </button>
            </span>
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
              <FindOnMap places={places.map((id) => ({ kind: 'biome', id, dim: ore.dim }))} world={world} onFind={onFind} />
            </div>
          )}
        </div>
      )}
      {extra && <p className="mining-small">{extra}</p>}
      {ore.dim === 'overworld' && <p className="mining-small">{oldWorldText(version)}</p>}
    </section>
  );
}
