// "Todos": los minerales de cada dimensión lado a lado, sobre un corte del mundo. El alto es la
// altura y el ancho, cuánto hay. Una línea dice qué sale en cada punto, y una tabla junta la mejor
// altura de cada uno. Las cuentas están en core/guides/mining/distribution.mjs.

import { useMemo, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { PixelIcon } from '../../../map/icons.jsx';
import { pickNote, rangeText, startForAll, yText } from '../../../../../core/guides/mining/advice.mjs';
import { allColumns, bestHeights, oreRanges, oresAt, oresIn, worldShape } from '../../../../../core/guides/mining/distribution.mjs';
import { oreById } from '../../../../../core/guides/mining/ores.mjs';
import Here from './Here.jsx';
import { ORE_ICONS } from './icons.mjs';
import { useHeightSlider } from './height-slider.js';
import { SCALES, axisTicks, bestMarks, goodHereText, oldWorldText, onlyInText, rowStep } from './mining-text.mjs';
import Picks from './Picks.jsx';
import { perLanguage, t } from '../../../../../core/i18n/index.mjs';

/**
 * @param {{ ref: import('react').Ref<HTMLElement>, version: string, onPick: (id: string) => void, onOpenGuide: import('../registry.js').GuideProps['onOpenGuide'] }} props
 *   onPick: ver un mineral solo
 */
export default function AllOres({ ref, version, onPick, onOpenGuide }) {
  const [scale, setScale] = useState('where');
  return (
    <div className="ores-layout" ref={ref}>
      <World dim="overworld" title={t('En la superficie')} version={version} scale={scale}>
        <div className="segmented ores-scale" role="group" aria-label={t('Qué dice el ancho')}>
          {Object.entries(SCALES()).map(([id, { label }]) => (
            <button key={id} type="button" aria-pressed={scale === id} onClick={() => setScale(id)}>
              {label}
            </button>
          ))}
        </div>
        <p className="mining-small ores-scale-note">{SCALES()[scale].note}</p>
      </World>
      <World dim="nether" title={t('En el Nether')} version={version} scale={scale} />
      <section className="guide-card ores-table-card" aria-labelledby="ores-table">
        <h2 id="ores-table">{t('La mejor altura de cada uno')}</h2>
        <BestTable version={version} onPick={onPick} />
        <p className="mining-small">{pickNote(version)}</p>
        <button type="button" className="btn btn-sm mining-link" onClick={() => onOpenGuide('pickaxes')}>
          {t('Qué pico usar')}
          <Icon name="arrowRight" size={16} />
        </button>
        <p className="mining-small">{oldWorldText(version)}</p>
      </section>
    </div>
  );
}

/** El dibujo de una dimensión, con lo que sale a la altura de la línea. */
function World({ dim, title, version, scale, children }) {
  const start = startForAll(dim, version);
  const [moved, setMoved] = useState({ version, y: start });
  const y = moved.version === version ? moved.y : start;
  const setY = (next) => setMoved({ version, y: next });
  return (
    <section className={`guide-card ores-world ores-${dim}`} aria-labelledby={`ores-${dim}`}>
      <div className="ores-head">
        <h2 id={`ores-${dim}`}>{title}</h2>
        {children}
      </div>
      <div className="ores-row">
        <Chart dim={dim} version={version} scale={scale} y={y} onChange={setY} />
        <Here dim={dim} version={version} y={y} start={start} onChange={setY} />
      </div>
    </section>
  );
}

/** El ancho de un renglón; lo poco que hay se ve aunque sea una raya. */
const half = (share) => (share > 0 ? `max(1px, ${(share * 48).toFixed(2)}%)` : '0px');

/** La silueta de un mineral, centrada en su columna y por escalones, como bloques. */
function outline(rows, step, total) {
  const at = (i) => `${Math.min(100, ((i * step) / total) * 100).toFixed(3)}%`;
  const right = rows.flatMap(({ share }, i) => [`calc(50% + ${half(share)}) ${at(i)}`, `calc(50% + ${half(share)}) ${at(i + 1)}`]);
  const left = rows.flatMap(({ share }, i) => [`calc(50% - ${half(share)}) ${at(i)}`, `calc(50% - ${half(share)}) ${at(i + 1)}`]);
  return `polygon(${[...right, ...left.reverse()].join(', ')})`;
}

function Chart({ dim, version, scale, y, onChange }) {
  const shape = worldShape(dim, version);
  const { top, bottom, rockFrom, rockTo, sea, deepslate, lava } = shape;
  const total = top - bottom + 1;
  const step = rowStep(shape);
  const slider = useHeightSlider(shape, y, onChange, { tap: true });
  const columns = useMemo(() => {
    return allColumns(dim, version, step, scale).map(({ ore, parts }) => ({
      ore,
      marks: bestMarks(ore, version),
      parts: parts.map(({ onlyIn, rows }) => ({ onlyIn, path: outline(rows, step, total) })),
    }));
  }, [dim, version, step, scale, total]);

  /** Dónde va el borde de arriba de una altura, en % del alto. */
  const at = (h) => `${((top - h) / total) * 100}%`;
  const middle = (h) => `${((top - h + 0.5) / total) * 100}%`;
  const span = (from, to) => ({ top: at(to), height: `${((to - from + 1) / total) * 100}%` });
  const zones = [
    sea !== null && { className: 'ores-hills', from: sea + 1, to: top, label: t('Montañas') },
    { className: 'ores-stone', from: bottom, to: sea ?? top, label: sea === null ? null : t('Nivel del mar') },
    deepslate !== null && { className: 'ores-deep', from: bottom, to: deepslate, label: t('Pizarra profunda') },
    { className: 'ores-lava', from: rockFrom, to: lava, label: dim === 'nether' ? t('Mar de lava') : t('Lava') },
    { className: 'ores-bedrock', from: bottom, to: rockFrom - 1 },
    dim === 'nether' && { className: 'ores-bedrock ores-roof', from: rockTo + 1, to: top },
  ].filter(Boolean);
  const special = [...new Set(columns.flatMap((c) => c.parts.map((p) => p.onlyIn)).filter(Boolean))];

  return (
    <figure className="ores-chart">
      <div className="ores-names" aria-hidden="true">
        {columns.map(({ ore }) => (
          <span key={ore.id}>
            <PixelIcon rows={ORE_ICONS[ore.id]} size={32} />
            <span className="ores-name">{ore.label}</span>
          </span>
        ))}
      </div>
      <div className="ores-body">
        <div className="mining-axis" aria-hidden="true">
          {axisTicks(shape)
            .filter((tick) => Math.abs(tick - y) > total * 0.035)
            .map((tick) => (
              <span key={tick} style={{ top: middle(tick) }}>
                {tick}
              </span>
            ))}
          <strong className="ores-y" style={{ top: middle(y) }}>
            {y}
          </strong>
        </div>
        <div className={`ores-plot ores-plot-${dim}`} {...slider} aria-valuetext={`${yText(y)}. ${goodHereText(oresAt(y, dim, version))}`}>
          {zones.map((z) => (
            <span key={z.className} className={`ores-zone ${z.className}`} style={span(z.from, z.to)} aria-hidden="true" />
          ))}
          <div className="ores-columns" aria-hidden="true">
            {columns.map(({ ore, parts }) => (
              <span key={ore.id} className="ores-column" data-ore={ore.id}>
                <span className="ores-shapes">
                  {parts.map((p) => (
                    <span key={p.onlyIn ?? 'any'} className="ores-shape" data-only={p.onlyIn ?? undefined} style={{ clipPath: p.path }} />
                  ))}
                </span>
              </span>
            ))}
          </div>
          <span className="mining-cursor" aria-hidden="true" style={{ top: middle(y) }} />
          {/* Los números van arriba de la línea: no los tapa. */}
          <div className="ores-columns" aria-hidden="true">
            {columns.map(({ ore, marks }) => (
              <span key={ore.id} className="ores-column">
                {marks.map((m) => (
                  <span key={m.y} className="ores-mark" data-second={m.second || undefined} style={{ top: `clamp(10px, ${middle(m.y)}, 100% - 10px)` }}>
                    {m.text}
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
        <div className="ores-zones" aria-hidden="true">
          {zones
            .filter((z) => z.label)
            .map((z) => (
              <span key={z.className} style={{ top: at(z.to) }}>
                {z.label}
              </span>
            ))}
        </div>
      </div>
      {special.length > 0 && (
        <figcaption className="mining-small ores-legend">
          <span className="ores-hatch" aria-hidden="true" />
          {onlyInText(special)}
        </figcaption>
      )}
    </figure>
  );
}

/** Desde qué pico sirve, según el más sencillo (`pick` de cada mineral). */
const PICK_FROM = perLanguage(() => ({ wood: t('Cualquiera'), stone: t('De piedra o mejor'), iron: t('De hierro o mejor'), diamond: t('De diamante o mejor') }));

/** Lo mismo sin el dibujo: la mejor altura de cada mineral, entre cuáles sale y con qué picos. */
function BestTable({ version, onPick }) {
  const list = ['overworld', 'nether'].flatMap((dim) => oresIn(dim, version));
  return (
    <table className="ores-table">
      <thead>
        <tr>
          <th scope="col">{t('Mineral')}</th>
          <th scope="col">{t('Mejor altura')}</th>
          <th scope="col" className="ores-table-range">
            {t('Sale de')}
          </th>
          <th scope="col">{t('Picos que sirven')}</th>
        </tr>
      </thead>
      <tbody>
        {list.map((ore) => {
          const { main } = bestHeights(ore, version);
          const ranges = oreRanges(ore, version).map(rangeText).join(', ');
          const name = (
            <>
              <PixelIcon rows={ORE_ICONS[ore.id]} size={32} />
              <span className="ores-table-name">
                {ore.label}
                {ore.home && <span className="mining-small">{t('Solo en montañas')}</span>}
              </span>
            </>
          );
          return (
            <tr key={ore.id}>
              <th scope="row">
                {oreById(ore.id) ? (
                  <button type="button" onClick={() => onPick(ore.id)}>
                    {name}
                  </button>
                ) : (
                  <span>{name}</span>
                )}
              </th>
              <td>
                <strong>{main.wide ? t('Da igual') : yText(main.y)}</strong>
                <span className="mining-small ores-table-from">{t('Sale de {ranges}', { ranges })}</span>
              </td>
              <td className="ores-table-range">{ranges}</td>
              <td>
                <span className="ores-pick">
                  <Picks ore={ore} version={version} />
                  <span className="ores-pick-name">{PICK_FROM()[ore.pick]}</span>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
