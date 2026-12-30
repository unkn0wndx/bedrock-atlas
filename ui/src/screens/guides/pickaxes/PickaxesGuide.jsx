// Qué pico usar: eliges un pico y ves qué saca, qué rompe sin que suelte nada y cuánto aguanta; o
// buscas un bloque en la tabla y ves con cuáles sale. Los datos están en core/guides/pickaxes/.

import { useEffect, useRef, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { calmBehavior } from '../../../components/calm-scroll.js';
import { PixelIcon } from '../../../map/icons.jsx';
import { PICKAXE_MILESTONES, PICKS, blockById, pickById } from '../../../../../core/guides/pickaxes/data.mjs';
import { blocksByTier, canMine, cleanPickaxes, noPickIn, openPickaxes, picksIn, secondsToMine, whatItMines } from '../../../../../core/guides/pickaxes/plan.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { availability } from '../../../../../core/guides/version.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { isFresh } from '../kit/opened-with.mjs';
import Slot from '../kit/Slot.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import { BLOCK_ICONS, ENDER_CHEST_ICON, GUIDE_ICON, PICK_ICONS } from './icons.mjs';
import { NEEDS, TIER_TITLES, blockAnswer, nextPick, secondsText } from './pickaxes-text.mjs';
import './pickaxes.css';
import { formatNumber, t, tn } from '../../../../../core/i18n/index.mjs';

/** Desde este ancho el resultado queda a la vista al elegir (pickaxes.css). */
const WIDE = '(min-width: 1000px)';

/**
 * `params`: `{ pick }`, uno de PICKS, o `{ block }`, uno de BLOCKS (core/guides/pickaxes/data.mjs).
 * @param {import('../registry.js').GuideProps} props
 */
export default function PickaxesGuide({ world, params, back, onOpenGuide }) {
  const { title, summary } = gameGuide('pickaxes');
  const picker = useGuideVersion(world, PICKAXE_MILESTONES);
  const { version } = picker;
  const [saved, setSaved] = useGuideMemory(world?.id, 'pickaxes', cleanPickaxes, params, openPickaxes);
  // El bloque por el que se pregunta: al llegar del buscador, o al tocarlo en la tabla.
  const [asked, setAsked] = useState(() => (isFresh(params) && blockById(params.block) ? params.block : null));
  const pick = pickById(saved.pick);
  const known = availability(pick, version) !== 'no';
  const resultRef = useRef(null);
  const tableRef = useRef(null);
  const show = useRef(asked ? 'table' : isFresh(params) && pickById(params.pick) ? 'result' : null);

  // En una ventana angosta la respuesta queda más abajo: se trae a la vista.
  useEffect(() => {
    const target = show.current === 'table' ? tableRef : resultRef;
    if (show.current && !window.matchMedia?.(WIDE).matches) target.current?.scrollIntoView({ block: 'start' });
    show.current = null;
  });

  function choose(id) {
    show.current = 'result';
    setSaved({ pick: id });
  }

  function ask(id) {
    setAsked(id);
    tableRef.current?.scrollIntoView({ block: 'nearest', behavior: calmBehavior() });
  }

  return (
    <GuideFrame title={title} lead={summary} rows={GUIDE_ICON} version={picker} back={back}>
      <section className="guide-card" aria-labelledby="pickaxes-pick">
        <h2 id="pickaxes-pick">{t('¿Qué pico tienes?')}</h2>
        <div className="slot-grid pickaxes-picks">
          {PICKS().map((p) => {
            const has = availability(p, version);
            return (
              <Slot
                key={p.id}
                rows={PICK_ICONS[p.id]}
                label={p.label}
                note={has === 'yes' ? null : has === 'experiment' ? t('Con experimento') : t('Desde la {since}', { since: p.since })}
                selected={p === pick}
                disabled={has === 'no'}
                onClick={() => choose(p.id)}
              />
            );
          })}
        </div>
      </section>

      <div className="pickaxes-layout">
        {known ? (
          <Result ref={resultRef} pick={pick} version={version} onPick={choose} />
        ) : (
          <p ref={resultRef} className="guide-card" role="status">
            {t('{pick}: existe desde la versión {since}. Elige otro pico u otra versión arriba.', { pick: pick.label, since: pick.since })}
          </p>
        )}
        <Table ref={tableRef} pick={pick} asked={asked} version={version} onAsk={ask} />
        <Others version={version} onOpenGuide={onOpenGuide} />
      </div>
    </GuideFrame>
  );
}

const Blocks = ({ blocks }) => (
  <div className="slot-grid pickaxes-blocks">
    {blocks.map((b) => (
      <Slot key={b.id} rows={BLOCK_ICONS[b.id]} label={b.label} />
    ))}
  </div>
);

/** Un pico: qué saca, qué no y cuál sigue. */
function Result({ ref, pick, version, onPick }) {
  const { own, easier, missing } = whatItMines(pick, version);
  const next = nextPick(pick, version);
  return (
    <section ref={ref} className="guide-card pickaxes-result" aria-labelledby="pickaxes-result">
      <div className="pickaxes-answer">
        <span className="slot slot-lg" aria-hidden="true">
          <PixelIcon rows={PICK_ICONS[pick.id]} size={48} />
        </span>
        <div>
          <h2 id="pickaxes-result">{pick.label}</h2>
          <p className="pickaxes-small">
            {t('Aguanta {uses} bloques. Pica piedra en {seconds} segundos.', { uses: formatNumber(pick.uses), seconds: secondsText(secondsToMine(pick, blockById('stone'))) })}
          </p>
        </div>
      </div>
      <p>{pick.about}</p>

      <h3 className="pickaxes-yes">
        <Icon name="check" size={16} />
        {t('Saca')}
      </h3>
      <Blocks blocks={own} />
      {easier.length > 0 && (
        <details className="pickaxes-more">
          <summary>{tn(easier.length, 'Y {n} más, que también saca uno más sencillo', 'Y {n} más, que también saca uno más sencillo')}</summary>
          <Blocks blocks={easier} />
        </details>
      )}

      {missing.some((g) => g.blocks.length) && (
        <>
          <h3 className="pickaxes-no">
            <Icon name="close" size={16} />
            {t('Los rompe, pero no sueltan nada')}
          </h3>
          {missing
            .filter((g) => g.blocks.length)
            .map((g) => (
              <div key={g.tier} className="pickaxes-need">
                <p className="pickaxes-small">{NEEDS()[g.tier]}</p>
                <Blocks blocks={g.blocks} />
              </div>
            ))}
        </>
      )}
      {next && (
        <button type="button" className="btn btn-sm pickaxes-link" onClick={() => onPick(next.id)}>
          {t('Ver el que sigue: {pick}', { pick: next.label })}
          <Icon name="arrowRight" size={16} />
        </button>
      )}
    </section>
  );
}

/** Cada bloque con cada pico: los segundos que tarda, o una cruz si no suelta nada. */
function Table({ ref, pick, asked, version, onAsk }) {
  const picks = picksIn(version);
  const answer = asked && blockAnswer(asked, version);
  return (
    <section ref={ref} className="guide-card pickaxes-table-card" aria-labelledby="pickaxes-table">
      <h2 id="pickaxes-table">{t('Cada bloque con cada pico')}</h2>
      <p className="pickaxes-small">{t('El número son los segundos que tarda, sin encantamientos. La cruz: se rompe, pero no suelta nada.')}</p>
      <p className="pickaxes-asked" role="status" data-empty={!answer || undefined}>
        {answer ? (
          <>
            <PixelIcon rows={BLOCK_ICONS[asked]} size={32} />
            <span>
              <strong>{answer.text}</strong> {answer.fastest}
            </span>
          </>
        ) : (
          t('Toca un bloque y te digo con qué pico sale.')
        )}
      </p>
      <table className="pickaxes-table">
        <thead>
          <tr>
            <th scope="col">
              <span className="visually-hidden">{t('Bloque')}</span>
            </th>
            {picks.map((p) => (
              <th key={p.id} scope="col" data-picked={p === pick || undefined}>
                <span title={p.label}>
                  <PixelIcon rows={PICK_ICONS[p.id]} size={32} />
                  <span className="visually-hidden">{p.label}</span>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {blocksByTier(version)
          .filter((g) => g.blocks.length)
          .map((g) => (
            <tbody key={g.tier}>
              <tr className="pickaxes-tier">
                <th scope="rowgroup" colSpan={picks.length + 1}>
                  {TIER_TITLES()[g.tier]}
                </th>
              </tr>
              {g.blocks.map((b) => (
                <tr key={b.id} data-asked={b.id === asked || undefined}>
                  <th scope="row">
                    <button type="button" aria-pressed={b.id === asked} onClick={() => onAsk(b.id)}>
                      <PixelIcon rows={BLOCK_ICONS[b.id]} size={32} />
                      <span>{b.label}</span>
                    </button>
                  </th>
                  {picks.map((p) => (
                    <td key={p.id} data-can={canMine(p, b)} data-picked={p === pick || undefined}>
                      {canMine(p, b) ? (
                        secondsText(secondsToMine(p, b))
                      ) : (
                        <>
                          <span aria-hidden="true">✕</span>
                          <span className="visually-hidden">{t('No suelta nada')}</span>
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
      </table>
      <p className="pickaxes-small">{t('Un mineral en pizarra profunda pide el mismo pico, pero tarda un 50 % más.')}</p>
    </section>
  );
}

/** Lo que ningún pico se lleva, lo que sale sin pico y a dónde seguir. */
function Others({ version, onOpenGuide }) {
  return (
    <section className="guide-card pickaxes-others" aria-labelledby="pickaxes-others">
      <h2 id="pickaxes-others">{t('Ninguno se los lleva')}</h2>
      <ul>
        {noPickIn(version).map((b) => (
          <Fact key={b.id} rows={BLOCK_ICONS[b.id]} label={b.label} text={b.text} />
        ))}
      </ul>
      <h3>{t('También sale sin pico')}</h3>
      <ul>
        <Fact rows={ENDER_CHEST_ICON} label={t('Cofre de Ender')} text={t('Suelta 8 obsidianas. Para llevártelo entero necesitas Toque sedoso.')} />
      </ul>
      <div className="pickaxes-links">
        <button type="button" className="btn btn-sm pickaxes-link" onClick={() => onOpenGuide('mining')}>
          {t('A qué altura minar')}
          <Icon name="arrowRight" size={16} />
        </button>
        <button type="button" className="btn btn-sm pickaxes-link" onClick={() => onOpenGuide('enchanting', { item: 'pickaxe' })}>
          {t('Encantamientos del pico')}
          <Icon name="arrowRight" size={16} />
        </button>
      </div>
    </section>
  );
}

function Fact({ rows, label, text }) {
  return (
    <li>
      <PixelIcon rows={rows} size={32} />
      <span>
        <strong>{label}</strong>
        <span className="pickaxes-small">{text}</span>
      </span>
    </li>
  );
}
