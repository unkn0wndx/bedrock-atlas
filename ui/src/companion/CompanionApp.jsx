// La ventana compañera (ADR 0039): chica y siempre encima, para tenerla junto al juego. Dice dónde estás, a
// dónde vas, hacia qué rumbo y cuánto falta. La abre Electron (app/electron/companion.mjs) y la monta
// main.jsx con `?ventana=companera`; en el navegador de desarrollo se ve en esa misma dirección, con
// `&ejemplo=jugando` para ver un viaje. Aquí no se carga ni el mapa ni el motor.
//
// Se acomoda según lo que mide: completa, compacta (la brújula a un lado) y chica (solo la flecha, los
// bloques y las coordenadas). Se arrastra desde cualquier lugar vacío (companion.css).

import { useEffect, useId, useRef, useState } from 'react';
import { COMPANION_OPACITY, companionLayout } from '../../../core/api/contract.mjs';
import { formatNumber, t, tn } from '../../../core/i18n/index.mjs';
import { atlas } from '../api/atlas.js';
import { capitalize, formatPercent } from '../components/format.js';
import { DEATH_STYLE, bedMarker, hereConvertedText, hereFromText, hereStepsText } from '../map/here-tool.mjs';
import { Icon, StructureIcon } from '../map/icons.jsx';
import { MarkerChip } from '../map/MarkerBadge.jsx';
import { textFromPoint } from '../map/map-tools.mjs';
import { formatBlocks } from '../map/measure.mjs';
import { markerStyle } from '../map/marker-style.mjs';
import { DIM_LABELS } from '../map/structure-types.mjs';
import { formatWalk, markerName, toward } from '../map/tool-text.js';
import { COMPASS_GRID } from './compass-art.mjs';
import { digitRuns, fitCell } from './digits.mjs';
import { savedText, savedTextEvery } from './follow.mjs';
import { CompassView, SceneView } from './PixelCanvas.jsx';
import PixelNumber from './PixelNumber.jsx';
import { otherSide, placesToGo, tripOf } from './trip.mjs';
import { applyTheme, useCalm, useCompanionData, useCompanionWindow, useLook, useNow, useSize } from './use-companion.js';
import './companion.css';

applyTheme(); // antes de dibujar, para no ver un destello del otro tema

/** Con este alto, las cifras crecen. */
const ROOMY_HEIGHT = 540;
/** Con menos ancho, el rumbo va debajo de los bloques y no a su lado. */
const NARROW_WIDTH = 290;
const DIMS = ['overworld', 'nether', 'end'];
const DIM_ICONS = { overworld: <Icon name="worlds" size={16} />, nether: <Icon name="portal" size={16} />, end: <StructureIcon type="end_city" size={16} /> };
/** El dibujo de un destino que no es un marcador ni una estructura. */
const ANY_PLACE = { category: 'other', icon: 'flag', color: 'red' };

const dpr = () => window.devicePixelRatio || 1;
/** El cuadrito más grande con el que caben `grid` de ellos, en pixeles enteros de la pantalla. */
const cellFor = (space, grid) => Math.max(1, Math.floor((space * dpr()) / grid)) / dpr();

function destStyle(dest, marker) {
  if (marker) return marker;
  if (dest.bed) return bedMarker(dest);
  return dest.death ? DEATH_STYLE : ANY_PLACE;
}

function DestIcon({ dest, marker, size = 32 }) {
  if (!marker && dest.type) return <StructureIcon type={dest.type} size={size} />;
  return <MarkerChip marker={destStyle(dest, marker)} size={size} />;
}

function ToolButton({ icon, label, ...rest }) {
  return (
    <button type="button" className="co-btn" aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={11} />
    </button>
  );
}

/** Opacidad, tamaño y cerrar. Salen al pasar el puntero o con el teclado; así no estorban lo demás. */
function Controls({ mini, opacity, onWindow }) {
  const [fading, setFading] = useState(false);
  const range = useRef(null);
  useEffect(() => {
    if (fading) range.current?.focus();
  }, [fading]);
  return (
    <div className="co-controls" data-open={fading || undefined} onKeyDown={(e) => e.key === 'Escape' && setFading(false)}>
      {fading && (
        <label className="co-fade">
          <span>{t('Opacidad')}</span>
          <input
            ref={range}
            type="range"
            aria-label={t('Opacidad')}
            min={COMPANION_OPACITY.min * 100}
            max={COMPANION_OPACITY.max * 100}
            step="5"
            value={Math.round(opacity * 100)}
            aria-valuetext={formatPercent(Math.round(opacity * 100))}
            onChange={(e) => onWindow({ opacity: Number(e.target.value) / 100 })}
          />
        </label>
      )}
      <ToolButton icon={fading ? 'check' : 'eye'} label={fading ? t('Listo') : t('Cambiar la opacidad')} aria-expanded={fading} onClick={() => setFading(!fading)} />
      <ToolButton icon={mini ? 'plus' : 'minus'} label={mini ? t('Agrandar la ventana') : t('Hacer chica la ventana')} onClick={() => onWindow({ mini: !mini })} />
      <ToolButton icon="close" label={t('Cerrar la ventana compañera')} onClick={() => atlas.companion.close().catch((err) => console.warn('[atlas]', err))} />
    </div>
  );
}

/** La brújula sobre el paisaje. Al llegar, en medio sale tu destino con unos orbes de experiencia. */
function View({ here, trip, marker, light, calm }) {
  const ref = useRef(null);
  const { width, height } = useSize(ref);
  const dim = here.me?.dim ?? 'overworld';
  const arrived = trip?.stage === 'arrived';
  const cell = width && height ? cellFor(Math.min(width, height), COMPASS_GRID) : 0;
  const { color } = markerStyle(here.dest ? destStyle(here.dest, marker) : ANY_PLACE);
  return (
    <div className="co-view" ref={ref}>
      {cell > 0 && (
        <>
          <SceneView
            width={width}
            height={height}
            cell={Math.max(cell, 2)}
            dim={dim}
            light={light}
            calm={calm}
            me={here.me}
            target={trip && trip.stage !== 'no-way' ? { color, power: trip.progress ?? 0.2 } : null}
          />
          <CompassView degrees={trip?.degrees ?? null} dim={dim} arrived={arrived} cell={cell} calm={calm} />
        </>
      )}
      <OtherSide me={here.me} />
      {trip?.stage === 'going' && (
        <p className="co-corner co-corner-right" aria-hidden="true">
          {trip.degrees}°
        </p>
      )}
      {arrived && (
        <div className="co-there" aria-hidden="true">
          <DestIcon dest={here.dest} marker={marker} size={44} />
          {Array.from({ length: 12 }, (_, i) => (
            <i key={i} style={{ '--i': i }} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Lo que ocupan "bloques" y, en la completa, el rumbo a su lado. */
const UNIT_WIDTH = 60;
const BESIDE_WIDTH = 132;

function Goal({ here, trip, marker, full, narrow, onDest }) {
  const ref = useRef(null);
  const { width } = useSize(ref);
  const { dest, me } = here;
  const { stage, name, travel } = trip;
  const going = stage === 'going';
  const blocks = going ? formatNumber(travel.distance) : '';
  const cell = width ? fitCell(blocks, width - (full ? UNIT_WIDTH + (narrow ? 0 : BESIDE_WIDTH) : 0), full && !narrow ? (width > 400 ? 7 : 5) : 4, dpr()) : 3;
  const unitFits = width - (digitRuns(blocks).width + 1) * cell >= UNIT_WIDTH;
  return (
    <section className="co-goal" ref={ref} aria-label={t('A dónde vas')}>
      <div className="co-goal-name">
        <DestIcon dest={dest} marker={marker} size={24} />
        <strong title={name}>{name}</strong>
        {trip.converted && (
          <span className="co-dim-now" title={hereConvertedText(trip, me)}>
            {DIM_ICONS[trip.dest.dim]}
            <span>{DIM_LABELS()[trip.dest.dim]}</span>
          </span>
        )}
        <ToolButton icon="close" label={t('Quitar el destino')} onClick={() => onDest(null)} />
      </div>
      {going && (
        <div className="co-goal-way">
          <p className="co-far">
            <PixelNumber text={blocks} cell={cell} />
            <span className={unitFits ? undefined : 'co-sr'}>{tn(travel.distance, 'bloque||junto al número', 'bloques||junto al número')}</span>
          </p>
          <div>
            <p className="co-head-to" title={hereStepsText(trip)}>
              <span>{capitalize(toward(travel.direction))}</span> <span className="co-degrees">{trip.degrees}°</span>
            </p>
            <p className="co-time">{capitalize(formatWalk(travel.walkSeconds))}</p>
          </div>
        </div>
      )}
      {stage === 'arrived' && (
        <div className="co-there-text">
          <p className="co-arrived" role="status">
            {t('¡Llegaste!')}
          </p>
          <button type="button" className="co-text-btn" onClick={() => onDest(null)}>
            {t('Otro destino')}
          </button>
        </div>
      )}
      {stage === 'cross' && (
        <p className="co-cross" role="status">
          {me.dim === 'nether' ? t('Es aquí. Cruza un portal a la superficie.') : t('Es aquí. Cruza un portal al Nether.')}
        </p>
      )}
      {stage === 'no-way' && <p className="co-cross">{hereConvertedText(trip, me)}</p>}
    </section>
  );
}

/** Cuánto llevas del camino, como la barra de experiencia. */
function Progress({ value }) {
  return (
    <div className="co-bar" role="progressbar" aria-label={t('Cuánto llevas del camino')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span style={{ width: `${value * 100}%` }} />
    </div>
  );
}

function Places({ here, markers, ready, max, onDest }) {
  const places = placesToGo(markers, here.me, max);
  return (
    <section className="co-places" aria-label={t('¿A dónde vas?')}>
      <h2>{t('¿A dónde vas?')}</h2>
      {places.length > 0 ? (
        <ul>
          {places.map(({ marker, blocks }) => (
            <li key={marker.id}>
              <button type="button" className="co-place" onClick={() => onDest(marker)}>
                <MarkerChip marker={marker} size={24} />
                <span className="co-place-name">{markerName(marker)}</span>
                <span className="co-place-far">{blocks === null || marker.dim !== here.me?.dim ? DIM_LABELS()[marker.dim] : formatBlocks(blocks)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        ready && (
          <>
            <p className="co-note">{t('Elige a dónde vas en «Estoy aquí», en el mapa.')}</p>
            <p className="co-note co-note-more">{t('Los marcadores que hagas también salen aquí.')}</p>
          </>
        )
      )}
    </section>
  );
}

/** Una coordenada en su ranura; abajo, a cuánto tiene que llegar. */
function Coord({ axis, value, goal, most }) {
  const ref = useRef(null);
  const { width } = useSize(ref);
  const mini = most < 3;
  const text = value === undefined ? '' : String(value);
  return (
    <div className="co-coord" data-axis={axis} ref={ref}>
      <span className="co-axis">{axis}</span>
      {text && width > 0 ? <PixelNumber text={text} cell={fitCell(text, width - (mini ? 14 : 0), most, dpr())} /> : <span className="co-nothing">—</span>}
      {goal !== undefined && !mini && (
        <span className="co-until" title={t('Hasta {axis} {value}', { axis, value: goal })}>
          <Icon name="next" size={11} />
          {goal}
        </span>
      )}
    </div>
  );
}

function Coords({ here, trip, mini, roomy }) {
  const { me } = here;
  const goal = trip?.stage === 'going' ? trip.goal : null;
  const most = mini ? 2 : roomy ? 4 : 3;
  return (
    <section className="co-coords" aria-label={t('Dónde estás')} data-flat={me?.y === undefined ? '' : undefined}>
      <Coord axis="X" value={me?.x} goal={goal?.x} most={most} />
      {me?.y !== undefined && <Coord axis="Y" value={me?.y} most={most} />}
      <Coord axis="Z" value={me?.z} goal={goal?.z} most={most} />
    </section>
  );
}

/** El mismo lugar en la otra dimensión, en una esquina del paisaje. */
function OtherSide({ me }) {
  const other = otherSide(me);
  if (!other) return null;
  const text = other.dim === 'nether' ? t('Aquí, en el Nether, es X {x}, Z {z}', other) : t('Aquí, en la superficie, es X {x}, Z {z}', other);
  return (
    <p className="co-corner" title={text}>
      {DIM_ICONS[other.dim]}
      <span className="co-sr">{text}</span>
      <span aria-hidden="true">
        {other.x}
        <br />
        {other.z}
      </span>
    </p>
  );
}

/** X, Z y Enter, para los mundos que no están en esta PC o si no quieres que la siga. */
function HereForm({ me, onHere, onClose }) {
  const id = useId();
  const [text, setText] = useState(() => textFromPoint(me));
  const [dim, setDim] = useState(me?.dim ?? 'overworld');
  const [failed, setFailed] = useState(false);
  const first = useRef(null);
  const key = `${me?.dim}|${me?.x}|${me?.z}`;
  useEffect(() => {
    setText(textFromPoint(me));
    setDim(me?.dim ?? 'overworld');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  function submit(e) {
    e.preventDefault();
    const point = hereFromText(text);
    setFailed(!point);
    if (!point) return;
    setText(textFromPoint(point));
    onHere({ dim, x: point.x, z: point.z });
    // Listo para la siguiente posición.
    first.current?.focus();
    requestAnimationFrame(() => first.current?.select());
  }
  const field = (axis) => (
    <label className="co-field">
      <span>{axis.toUpperCase()}</span>
      <input
        ref={axis === 'x' ? first : undefined}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        value={text[axis]}
        aria-invalid={failed || undefined}
        aria-describedby={failed ? id : undefined}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setText((prev) => ({ ...prev, [axis]: e.target.value }));
          setFailed(false);
        }}
      />
    </label>
  );
  return (
    <form className="co-form" onSubmit={submit} noValidate aria-label={t('Dónde estás')}>
      <div className="co-dims" role="radiogroup" aria-label={t('Dimensión donde estás')}>
        {DIMS.map((d) => (
          <label key={d} className="co-dim" title={DIM_LABELS()[d]}>
            <input type="radio" name={`${id}-dim`} className="co-sr" checked={dim === d} aria-label={DIM_LABELS()[d]} onChange={() => setDim(d)} />
            {DIM_ICONS[d]}
          </label>
        ))}
      </div>
      {field('x')}
      {field('z')}
      <button type="submit" className="co-go" aria-label={t('Ponerme aquí')} title={t('Ponerme aquí')}>
        <Icon name="check" size={11} />
      </button>
      {onClose && <ToolButton icon="close" label={t('Dejar de escribir')} onClick={onClose} />}
      {failed && (
        <p id={id} className="co-problem" role="alert">
          {t('Escribe X y Z con números enteros, como 120 y -340.')}
        </p>
      )}
    </form>
  );
}

/** Lo que se sabe de la partida: hace cuánto guardó el juego, o por qué no se pudo leer. */
function GameState({ on, game }) {
  const savedAt = game?.player?.savedAt ?? null;
  const [every, setEvery] = useState(1_000);
  const now = useNow(savedAt ? every : null);
  useEffect(() => {
    if (savedAt) setEvery(savedTextEvery(savedAt, now));
  }, [savedAt, now]);
  if (!on) return t('Lee dónde estás cuando el juego guarda');
  if (game?.error) return <span title={game.error.message}>{savedAt ? t('El juego está ocupado. {saved}', { saved: savedText(savedAt, now) }) : t('No se pudo leer. Se intenta otra vez…')}</span>;
  if (!game) return t('Leyendo tu partida…');
  return savedAt ? savedText(savedAt, now) : t('El juego todavía no guarda dónde estás');
}

function Follow({ data, onWrite }) {
  const id = useId();
  const { follow, onFollow, game } = data;
  return (
    <div className="co-follow" data-live={(follow.on && game && !game.error) || undefined}>
      <button type="button" role="switch" className="co-switch" aria-checked={follow.on} aria-labelledby={`${id}-name`} aria-describedby={`${id}-state`} onClick={() => onFollow(!follow.on)}>
        <span />
      </button>
      <p>
        <strong id={`${id}-name`}>{t('Seguir mi partida')}</strong>
        <span id={`${id}-state`} className="co-saved">
          <GameState on={follow.on} game={game} />
        </span>
      </p>
      <ToolButton icon="edit" label={t('Escribir dónde estoy')} onClick={onWrite} />
    </div>
  );
}

function Companion({ light }) {
  const calm = useCalm();
  const data = useCompanionData();
  const [windowState, onWindow] = useCompanionWindow();
  const [writing, setWriting] = useState(false);
  const root = useRef(null);
  const { width, height } = useSize(root, 'border');
  const layout = windowState.mini ? 'mini' : height ? companionLayout({ width, height }) : 'full';
  const narrow = width > 0 && width < NARROW_WIDTH;
  const mini = layout === 'mini';
  const { world, here, markers, change, canFollow } = data;
  useEffect(() => {
    document.title = t('Ventana compañera');
  }, []);
  useEffect(() => setWriting(false), [world?.id]);

  const marker = (here.dest?.markerId && markers.find((m) => m.id === here.dest.markerId)) || null;
  const trip = tripOf(here, markers);
  const onDest = (m) => change({ dest: m && { dim: m.dim, x: m.x, z: m.z, markerId: m.id, type: null, death: false } });
  const typing = writing || !canFollow;

  let body;
  if (data.error && !data.ready) {
    body = (
      <div className="co-message" role="alert">
        <p>{t('No se pudieron abrir tus datos.')}</p>
        <button type="button" className="co-text-btn" onClick={data.retry}>
          {t('Reintentar')}
        </button>
      </div>
    );
  } else if (!data.ready) body = <div className="co-message" aria-busy="true" />;
  else if (!world) {
    body = (
      <div className="co-message">
        <Icon name="logo" size={64} art={64} />
        <p>{t('Agrega un mundo en Bedrock Atlas para ver aquí hacia dónde caminar.')}</p>
      </div>
    );
  } else {
    body = (
      <>
        <header className="co-head">
          <Icon name="worlds" size={16} />
          <h1 title={world.name}>{world.name}</h1>
          {here.me && (
            <span className="co-dim-now">
              {DIM_ICONS[here.me.dim]}
              {DIM_LABELS()[here.me.dim]}
            </span>
          )}
        </header>
        <View here={here} trip={trip} marker={marker} light={light} calm={calm} />
        {trip ? (
          <Goal here={here} trip={trip} marker={marker} full={layout === 'full'} narrow={narrow} onDest={onDest} />
        ) : here.dest ? (
          <section className="co-goal" aria-label={t('A dónde vas')}>
            <p className="co-cross">{canFollow ? t('¿Dónde estás? Prende «Seguir mi partida» o escribe tu X y tu Z.') : t('¿Dónde estás? Escribe la X y la Z que ves en el juego.')}</p>
          </section>
        ) : (
          <Places here={here} markers={markers} ready={data.markersReady} max={layout === 'full' ? (height > ROOMY_HEIGHT ? 5 : 3) : 2} onDest={onDest} />
        )}
        {trip && trip.progress !== null && <Progress value={trip.progress} />}
        <Coords here={here} trip={trip} mini={mini} roomy={height > ROOMY_HEIGHT} />
        <footer className="co-foot">
          {typing ? <HereForm me={here.me} onHere={(me) => change({ me })} onClose={canFollow ? () => setWriting(false) : null} /> : <Follow data={data} onWrite={() => setWriting(true)} />}
        </footer>
        {mini && data.follow.on && canFollow && (
          <p className="co-saved co-saved-mini">
            <GameState on game={data.game} />
          </p>
        )}
      </>
    );
  }

  return (
    <main
      ref={root}
      className="co"
      data-companion=""
      data-layout={layout}
      data-roomy={height > ROOMY_HEIGHT || undefined}
      data-narrow={narrow || undefined}
      data-dim={here.me?.dim ?? 'overworld'}
      data-stage={trip?.stage ?? (here.dest ? 'where' : 'idle')}
      data-calm={calm || undefined}
    >
      {body}
      <Controls mini={mini} opacity={windowState.opacity} onWindow={onWindow} />
    </main>
  );
}

export default function CompanionApp() {
  const { light, language } = useLook();
  // Con otro idioma se dibuja de nuevo.
  return <Companion key={language} light={light} />;
}
