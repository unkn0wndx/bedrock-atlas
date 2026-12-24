// Lo nuevo de tu versión: los biomas y las estructuras que llegaron entre la versión con la que se
// hizo el mundo y la de ahora, y cada uno abre "Lo más cercano". Qué llegó y cuándo está en
// core/guides/whatsnew/updates.mjs.

import { useEffect, useId, useState } from 'react';
import Icon from '../../../components/Icon.jsx';
import { StructureIcon } from '../../../map/icons.jsx';
import { targetLabel } from '../../../map/nearest-tool.mjs';
import { withImageEngine } from '../../../map/shared-engines.js';
import { DIM_LABELS } from '../../../map/structure-types.mjs';
import { gameGuide } from '../../../../../core/guides/registry.mjs';
import { guideVersion } from '../../../../../core/guides/version.mjs';
import { ERAS, NEW_THINGS, OLDEST, cleanWhatsNew, countNew, eraOf, erasUntil, guessFrom, newBetween, onMap } from '../../../../../core/guides/whatsnew/updates.mjs';
import GuideFrame, { useGuideVersion } from '../kit/GuideFrame.jsx';
import { useGuideMemory } from '../kit/use-guide-memory.js';
import { GUIDE_ICON } from './icons.mjs';
import './whatsnew.css';
import { t, tn } from '../../../../../core/i18n/index.mjs';

const MILESTONES = ERAS().slice(1).map((e) => e.from);

/** El color de cada bioma en el mapa, o null mientras llega (o si el motor no abre). */
function useBiomeColors() {
  const [colors, setColors] = useState(null);
  useEffect(() => {
    let alive = true;
    const biomes = NEW_THINGS.filter((n) => n.kind === 'biome');
    const genVersion = biomes.at(-1).gen;
    withImageEngine((client) => client.call('biomeColors', { genVersion, biomes: biomes.map((b) => b.id) })).then(
      (found) => alive && setColors(found),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, []);
  return colors;
}

function Thing({ item, world, color, onFind }) {
  const name = targetLabel(item);
  const state = world && onMap(item, world);
  return (
    <li className="new-thing">
      {item.kind === 'structure' ? <StructureIcon type={item.id} size={32} /> : <span className="new-biome" style={{ background: color }} aria-hidden="true" />}
      <span className="new-text">
        <span className="strong">{name}</span>
        <span className="small muted">
          {item.kind === 'biome' ? t('Bioma') : t('Estructura')}, {DIM_LABELS()[item.dim]}
        </span>
      </span>
      {state === 'find' && (
        <button type="button" className="btn btn-sm" aria-label={t('Buscar en mi mapa: {name}', { name })} onClick={() => onFind({ kind: item.kind, id: item.id, dim: item.dim })}>
          <Icon name="search" size={16} />
          {t('Buscar')}
        </button>
      )}
      {state === 'old-map' && <span className="small muted">{t('Tu mapa todavía no lo dibuja')}</span>}
      {state === 'not-yet' && <span className="small muted">{t('Tu mundo todavía no lo tiene')}</span>}
    </li>
  );
}

/** @param {import('../registry.js').GuideProps} props */
export default function WhatsNewGuide({ world, params, back, onFind, onReviewGeneration }) {
  const id = useId();
  const guide = gameGuide('whatsnew');
  const versions = useGuideVersion(world, MILESTONES);
  const { version, own } = versions;
  const [saved, change] = useGuideMemory(world?.id, 'whatsnew', cleanWhatsNew, params);
  const colors = useBiomeColors();

  // Con el mundo ya visto en esta versión, Inicio deja de avisar.
  const gameVersion = world?.gameVersion ?? null;
  useEffect(() => {
    if (gameVersion) change((prev) => (prev.seen === gameVersion ? prev : { ...prev, guess: prev.guess ?? guessFrom(world), seen: gameVersion }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameVersion]);

  const eras = erasUntil(version);
  const from = [saved.from, saved.guess, guessFrom(world)].find((f) => eras.some((e) => e.from === f)) ?? '';
  const news = from ? newBetween(from, version) : null;
  const total = news ? countNew(news) : 0;
  const all = news ? [...news.groups.flatMap((g) => g.items), ...news.experiments] : [];
  const oldMap = Boolean(world && guideVersion(own)) && all.some((item) => onMap(item, world) === 'old-map');
  const list = (items) => (
    <ul className="new-things">
      {items.map((item) => (
        <Thing key={item.id} item={item} world={world} color={colors?.[item.id]} onFind={onFind} />
      ))}
    </ul>
  );

  return (
    <GuideFrame title={guide.title} lead={guide.summary} rows={GUIDE_ICON} version={versions} back={back}>
      <section className="guide-card" aria-labelledby={`${id}-from`}>
        <label className="field new-from">
          <span className="field-label" id={`${id}-from`}>
            {t('¿Con qué versión se hizo tu mundo?')}
          </span>
          <select className="select" value={from} aria-describedby={`${id}-help`} onChange={(e) => change((prev) => ({ ...prev, from: e.target.value }))}>
            {!from && (
              <option value="" disabled>
                {t('Elige una versión')}
              </option>
            )}
            {eras.map((e) => (
              <option key={e.from} value={e.from}>
                {e.label}
              </option>
            ))}
          </select>
          <span id={`${id}-help`} className="field-help">
            {!saved.from && from ? t('Se tomó de la generación de tu mapa. Si el mundo es más viejo, cámbiala.') : t('La app no lo sabe. Elige la que recuerdes.')}
          </span>
        </label>
        <p role="status" className="strong">
          {news && (total ? tn(total, 'Llegó {n} cosa nueva hasta la {version}.', 'Llegaron {n} cosas nuevas hasta la {version}.', { version }) : t('Entre esas dos versiones no hay biomas ni estructuras nuevos.'))}
        </p>
        {from === OLDEST && <p className="small muted">{t('La lista empieza en la 1.16. Lo que llegó antes no está aquí.')}</p>}
      </section>

      {all.length > 0 && (
        <div className="notice notice-warn">
          <Icon name="warning" size={20} className="notice-icon" />
          <div className="notice-body">
            <strong>{t('Lo nuevo solo sale en zonas sin explorar')}</strong>
            <p>{t('Donde ya habías pasado, el juego deja el terreno como estaba. La app no sabe qué zonas exploraste: si el más cercano cae en una, sigue con «Siguiente» hasta uno en terreno nuevo.')}</p>
            {eraOf(version) !== OLDEST && news.groups.some((g) => g.since === '1.18') && <p>{t('Con la 1.18, lo ya explorado solo cambió por debajo de Y 0.')}</p>}
          </div>
        </div>
      )}

      {oldMap && (
        <div className="notice notice-warn">
          <Icon name="map" size={20} className="notice-icon" />
          <div className="notice-body">
            <strong>{t('Tu mapa se calcula con la generación {genVersion}', { genVersion: world.genVersion })}</strong>
            <p>{t('Por eso todavía no dibuja todo lo nuevo. Puedes pasarlo a una más nueva: antes de cambiar ves cuántas marcas se moverían.')}</p>
            <div className="notice-actions">
              <button type="button" className="btn btn-sm" onClick={onReviewGeneration}>
                {t('Revisar el cambio')}
              </button>
            </div>
          </div>
        </div>
      )}

      {news?.groups.map((g) => (
        <section key={g.since} className="guide-card" aria-labelledby={`${id}-${g.since}`}>
          <h2 id={`${id}-${g.since}`}>{t('Desde la {version}', { version: g.since })}</h2>
          {list(g.items)}
        </section>
      ))}

      {news?.experiments.length > 0 && (
        <section className="guide-card" aria-labelledby={`${id}-experiments`}>
          <h2 id={`${id}-experiments`}>{t('Solo con un experimento')}</h2>
          <p>{t('En la {version} salen únicamente si tu mundo tiene prendido su experimento. Sin él no están en el juego, aunque el mapa los dibuje.', { version })}</p>
          {list(news.experiments)}
        </section>
      )}
    </GuideFrame>
  );
}
