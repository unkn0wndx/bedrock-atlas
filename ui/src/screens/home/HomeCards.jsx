// Las tarjetas de Inicio: "Te falta completar", "Lo último que hiciste", "Para empezar" (un mundo
// sin nada anotado) y las guías del juego. Los datos los arma home-data.mjs.

import { useState } from 'react';
import { featureOf, gameGuideFeatures } from '../../../../core/guide/features.mjs';
import { GUIDES_KEY, guideData, parseGuides } from '../../../../core/guides/memory.mjs';
import { countNew, updateNews } from '../../../../core/guides/whatsnew/updates.mjs';
import Icon from '../../components/Icon.jsx';
import { keepFocus } from '../../components/keep-focus.js';
import { StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { findIntent } from '../../map/map-intent.mjs';
import { PIN_ICON_PX } from '../../map/pin-sprites.mjs';
import FeatureIcon, { FeatureSlot } from '../guide/FeatureIcon.jsx';
import { byDay, pendingStructures, recentActivity } from './home-data.mjs';
import { readStorage } from '../map/storage.js';
import { targetLabel } from '../../map/nearest-tool.mjs';
import { perLanguage, t, tn } from '../../../../core/i18n/index.mjs';

const MAX_PENDING = 3;

function StatusIcon({ type, status }) {
  return (
    <span className="home-chip" data-status={status}>
      <StructureIcon type={type} size={PIN_ICON_PX} tight />
    </span>
  );
}

function Row({ icon, title, meta, onPick }) {
  const inside = (
    <>
      <span className="home-row-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="home-row-text">
        <span className="home-row-title">{title}</span>
        {meta && <span className="home-row-meta">{meta}</span>}
      </span>
    </>
  );
  return (
    <li>
      {onPick ? (
        <button type="button" className="home-row" onClick={onPick}>
          {inside}
          <Icon name="arrowRight" size={16} color="var(--muted)" />
        </button>
      ) : (
        <div className="home-row">{inside}</div>
      )}
    </li>
  );
}

function Card({ id, title, note, children }) {
  return (
    <section className="home-card" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {note && <p className="home-card-note">{note}</p>}
      {children}
    </section>
  );
}

/**
 * Lo que marcaste como Encontrada, con distancia desde "Tú" o desde donde dejaste el mapa.
 * @param {{ marks: object[], place: { view: object|null, me: object|null }, onShow: (pick: object) => void }} props
 */
export function PendingCard({ marks, place, onShow }) {
  const [all, setAll] = useState(false);
  const { me, view } = place;
  const from = me ?? (view && { dim: view.dim, x: Math.floor(view.cx), z: Math.floor(view.cz) });
  const list = pendingStructures(marks, from);
  const shown = all ? list : list.slice(0, MAX_PENDING);
  const rest = list.length - shown.length;
  return (
    <Card
      id="inicio-falta"
      title={t('Te falta completar')}
      note={!list.length ? t('Cuando marques una estructura como Encontrada, sale aquí hasta que la completes.') : list.some((p) => p.travel) ? (me ? t('Desde donde dijiste que estás.') : t('Desde donde dejaste el mapa.')) : null}
    >
      {list.length > 0 && (
        <ul className="home-rows">
          {shown.map((p) => (
            <Row key={p.key} icon={<StatusIcon type={p.type} status="found" />} title={p.label} meta={p.note ? `${p.where}. ${p.note}` : p.where} onPick={() => onShow(p.pick)} />
          ))}
        </ul>
      )}
      {rest > 0 && (
        <button
          type="button"
          className="btn-link home-more"
          onClick={(e) => {
            keepFocus(e);
            setAll(true);
          }}
        >
          {t('Ver {rest} más', { rest })}
        </button>
      )}
    </Card>
  );
}

/** @param {{ world: object, marks: object[], markers: object[], onShow: (pick: object) => void }} props */
export function RecentCard({ world, marks, markers, onShow }) {
  const days = byDay(recentActivity({ world, marks, markers }));
  return (
    <Card id="inicio-ultimo" title={t('Lo último que hiciste')}>
      {days.map((day) => (
        <div key={day.label} className="home-day">
          <h3 className="home-day-title">{day.label}</h3>
          <ul className="home-rows">
            {day.items.map((a) => (
              <Row
                key={a.key}
                icon={a.marker ? <MarkerChip marker={a.marker} size={28} /> : a.type ? <StatusIcon type={a.type} status={a.status} /> : <FeatureIcon icon="sprout" />}
                title={a.text}
                onPick={a.pick && (() => onShow(a.pick))}
              />
            ))}
          </ul>
        </div>
      ))}
    </Card>
  );
}

/** Lo primero que conviene hacer en un mundo sin nada anotado. */
const FIRST_STEPS = perLanguage(() => [
  { id: 'add-marker', title: t('Guarda dónde está tu casa'), meta: t('Con un marcador no la pierdes.'), intent: { type: 'marker', initial: { category: 'base' } } },
  { id: 'paste-list', title: t('Trae las coordenadas que ya tienes'), meta: t('Pega tu lista y se vuelven marcadores.'), intent: { type: 'paste-list' } },
  { id: 'nearest', title: t('Busca la aldea más cercana'), meta: t('Desde el centro de tu mapa.'), intent: findIntent({ kind: 'structure', id: 'village', dim: 'overworld' }) },
  { id: 'here', title: t('Di dónde estás'), meta: t('Te dice hacia dónde caminar.'), intent: { type: 'tool', tool: 'here' } },
]);

/** @param {{ onIntent: (intent: object) => void }} props */
export function StartCard({ onIntent }) {
  return (
    <Card id="inicio-empezar" title={t('Para empezar')}>
      <ul className="home-rows">
        {FIRST_STEPS().map((s) => (
          <Row key={s.id} icon={<FeatureIcon icon={featureOf(s.id).icon} />} title={s.title} meta={s.meta} onPick={() => onIntent(s.intent)} />
        ))}
      </ul>
    </Card>
  );
}

/**
 * El mundo se actualizó y ya tiene cosas que su mapa no conocía. Sale hasta que se abre la guía.
 * @param {{ world: object, onOpen: () => void }} props
 */
export function NewsCard({ world, onOpen }) {
  const [news] = useState(() => updateNews(world, guideData(parseGuides(readStorage(GUIDES_KEY)), world.id, 'whatsnew')));
  if (!news) return null;
  const [first] = news.groups[0].items;
  return (
    <Card id="inicio-nuevo" title={t('Tu mundo se actualizó')}>
      <ul className="home-rows">
        <Row
          icon={<FeatureIcon icon="guide:whatsnew" />}
          title={tn(countNew(news), 'Ya puede tener {n} cosa nueva', 'Ya puede tener {n} cosas nuevas')}
          meta={t('Hasta la {version}, como “{name}”.', { version: world.gameVersion, name: targetLabel(first) })}
          onPick={onOpen}
        />
      </ul>
    </Card>
  );
}

/** @param {{ onOpen: (id: string) => void, onAll: () => void }} props */
export function GuidesCard({ onOpen, onAll }) {
  return (
    <section className="home-card" aria-labelledby="inicio-guias">
      <div className="home-card-head">
        <h2 id="inicio-guias">{t('Guías del juego')}</h2>
        <button type="button" className="btn-link home-more" onClick={onAll}>
          {t('Ver toda la Guía')}
        </button>
      </div>
      <ul className="home-guides">
        {gameGuideFeatures().map((g) => (
          <li key={g.id}>
            <button type="button" className="slot-item" title={g.summary} data-feature={g.id} onClick={() => onOpen(g.id)}>
              <FeatureSlot icon={g.icon} />
              <span className="slot-label">{g.short}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
