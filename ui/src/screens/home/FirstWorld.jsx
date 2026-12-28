// "Aquí va tu mundo": la primera vez, sin mundos. Si en la PC hay mundos del juego, van primero, porque
// agregarlos es un clic; escribir la semilla a mano queda como la segunda opción. Si no hay, o en el
// teléfono, lo principal es el formulario. Al agregar uno se abre su mapa.

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities, usePlatform } from '../../api/capabilities.js';
import { genForGame, loadGenVersions } from '../../api/generations.js';
import { calmBehavior } from '../../components/calm-scroll.js';
import Icon from '../../components/Icon.jsx';
import WorldThumbnail from '../../components/WorldThumbnail.jsx';
import { AddWorldForm } from '../dialogs/AddWorldDialog.jsx';
import RealMapDialog from '../dialogs/RealMapDialog.jsx';
import { FIND_SEED } from '../seeds/find-seed.js';
import FeatureIcon from '../guide/FeatureIcon.jsx';
import { FirstInstallNotice } from './WebNotices.jsx';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/** Lo escrito en el formulario, mientras la app siga abierta: desde aquí se puede ir a la Guía y volver. */
const draft = { current: null };

const MAX_FOUND = 6;
const HERE = perLanguage(() => ({ screen: 'home', label: t('Inicio') }));

/** La rosa de los vientos del mapa: decoración propia, en los colores del tema. */
function CompassRose() {
  const point = (turn, far, near) => (
    <g key={turn} transform={`rotate(${turn} 100 100)`}>
      <path d={`M100 ${100 - far} L${100 + near} ${100 - near} L100 100 Z`} fill="var(--line-strong)" />
      <path d={`M100 ${100 - far} L${100 - near} ${100 - near} L100 100 Z`} fill="var(--overlay-line)" />
    </g>
  );
  return (
    <svg className="home-rose" viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <circle cx="100" cy="100" r="82" fill="none" stroke="var(--line)" strokeWidth="2" />
      {[45, 135, 225, 315].map((turn) => point(turn, 58, 9))}
      {[0, 90, 180, 270].map((turn) => point(turn, 92, 13))}
      <path d="M100 8 L113 87 L100 100 Z" fill="var(--danger)" />
    </svg>
  );
}

/**
 * Los mundos del juego en esta PC que se pueden agregar.
 * @returns {{ found: object[]|null, error: string|null }}  found es null mientras se buscan
 */
function useFoundWorlds(enabled) {
  const [state, setState] = useState({ found: null, error: null });
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const show = (list) => alive && setState({ found: list.filter((d) => d.seed && !d.error && !d.alreadyAdded), error: null });
    // Enseguida, la lista; ver cuáles están hechos a mano tarda unos segundos más.
    atlas.worlds
      .detectLocal({ sizes: false })
      .then(show)
      .then(() => atlas.worlds.detectLocal())
      .then(show)
      .catch((err) => alive && setState((s) => ({ ...s, error: err.message })));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return state;
}

/** Un mundo de esta PC: agregarlo es lo único que falta. */
function FoundWorld({ world: d, genVersions, busy, adding, onAdd }) {
  const nameId = useId();
  return (
    <li className="home-found-world">
      {/* El de un mundo hecho a mano no sale de su semilla: se queda en blanco hasta leerlo. */}
      {genVersions?.length && !d.isCustomMap ? (
        <WorldThumbnail world={{ seed: d.seed, genVersion: genForGame(genVersions, d.gameVersion) }} className="home-found-thumb" />
      ) : (
        <span className="thumb thumb-placeholder home-found-thumb" aria-hidden="true" />
      )}
      <div className="home-found-body">
        <span className="home-found-name" id={nameId}>
          {d.name || t('Mundo sin nombre')}
        </span>
        <span className="home-row-meta">{d.gameVersion ? `Bedrock ${d.gameVersion}` : t('Semilla {seed}', { seed: d.seed })}</span>
        {d.isCustomMap && <span className="home-row-meta">{t('Hecho a mano: al agregarlo, la app lee también su mapa real.')}</span>}
        <button type="button" className="btn btn-primary" aria-describedby={nameId} disabled={busy} onClick={onAdd}>
          {adding ? t('Agregando…') : t('Agregar y ver el mapa')}
        </button>
      </div>
    </li>
  );
}

/** `busy` es de los dos, de esta lista y del formulario: solo se agrega un mundo a la vez. */
function FoundWorlds({ found, error: searchError, headingRef, genVersions, busy, setBusy, onAdded }) {
  const [addError, setAddError] = useState(null);
  const [adding, setAdding] = useState(null);
  const [handMade, setHandMade] = useState(null); // { world, path }: ya agregado, falta leer su mapa real
  const error = addError ?? searchError;

  async function add(d) {
    setBusy(true);
    setAdding(d.sourceFolder);
    setAddError(null);
    try {
      const world = await atlas.worlds.add({
        name: d.name || t('Mundo sin nombre'),
        seed: d.seed,
        platform: 'pc',
        gameVersion: d.gameVersion,
        sourceFolder: d.sourceFolder,
        isCustomMap: !!d.isCustomMap,
      });
      if (d.isCustomMap && !world.realMap) setHandMade({ world, path: d.sourceFolder }); // el de su semilla no le sirve
      else await onAdded(world);
    } catch (err) {
      setAddError(t('No se pudo agregar: {message}', { message: err.message }));
      setAdding(null);
      setBusy(false);
    }
  }

  return (
    <section className="home-found" aria-labelledby="inicio-encontrados">
      <h2 id="inicio-encontrados" className="guide-subtitle" ref={headingRef} tabIndex={-1}>
        {t('Encontrados en esta PC')}
      </h2>
      {error && (
        <p className="danger-text" role="alert">
          {error}
        </p>
      )}
      {!found && !error && <p className="muted">{t('Buscando mundos del juego…')}</p>}
      {found?.length === 0 && <p className="muted">{t('No hay mundos del juego en esta PC. Si juegas en consola o teléfono, escribe tu semilla.')}</p>}
      {found?.length > 0 && (
        <ul>
          {found.slice(0, MAX_FOUND).map((d) => (
            <FoundWorld key={d.sourceFolder} world={d} genVersions={genVersions} busy={busy} adding={adding === d.sourceFolder} onAdd={() => add(d)} />
          ))}
        </ul>
      )}
      {found?.length > MAX_FOUND && <p className="muted">{t('Y {count} más, en Mis mundos.', { count: found.length - MAX_FOUND })}</p>}
      {/* Con mapa real o sin él, el mundo ya se agregó: al cerrar se abre su mapa. */}
      <RealMapDialog world={handMade?.world ?? null} path={handMade?.path} onClose={() => onAdded(handMade.world)} onLinked={onAdded} />
    </section>
  );
}

/** Otro camino para empezar: un renglón que lleva a otra parte o, con `expanded`, abre algo debajo. */
function FirstLink({ icon, title, meta, expanded, onClick }) {
  return (
    <button type="button" className="home-row home-first-link" aria-expanded={expanded} onClick={onClick}>
      <span className="home-row-icon" aria-hidden="true">
        <FeatureIcon icon={icon} />
      </span>
      <span className="home-row-text">
        <span className="strong">{title}</span>
        <span className="home-row-meta">{meta}</span>
      </span>
      <Icon name={expanded === undefined ? 'arrowRight' : expanded ? 'up' : 'down'} size={16} color="var(--muted)" />
    </button>
  );
}

/**
 * @param {{
 *   onNavigate: (screen: string, to?: object) => void,
 *   onOpenWorld: (id: string) => void,
 *   onWorldsChanged: () => Promise<void>,
 * }} props
 */
export default function FirstWorld({ onNavigate, onOpenWorld, onWorldsChanged }) {
  const caps = useCapabilities();
  const platform = usePlatform();
  const [genVersions, setGenVersions] = useState(null);
  const [busy, setBusy] = useState(false);
  const foundRef = useRef(null);
  const local = useFoundWorlds(caps.localWorlds);
  // Mientras se buscan no se enseña el formulario: si hay, se quitaría enseguida.
  const localFirst = caps.localWorlds && !local.error && (!local.found || local.found.length > 0);
  const [manual, setManual] = useState(() => Boolean(draft.current?.name || draft.current?.seed));

  useEffect(() => {
    loadGenVersions()
      .then(setGenVersions)
      .catch(() => setGenVersions([]));
  }, []);

  async function onAdded(world) {
    draft.current = null;
    await onWorldsChanged();
    onOpenWorld(world.id);
  }

  const findSeed = () => onNavigate('worlds', FIND_SEED(HERE()));
  const form = (
    <AddWorldForm
      draft={draft}
      genVersions={genVersions}
      newestGenVersion={genVersions?.at(-1) ?? null}
      busy={busy}
      setBusy={setBusy}
      submitLabel={t('Dibujar mi mapa')}
      onAdded={onAdded}
      onFindSeed={findSeed}
      onShowLocal={() => {
        foundRef.current?.scrollIntoView({ block: 'start', behavior: calmBehavior() });
        foundRef.current?.focus({ preventScroll: true });
      }}
    />
  );
  const foundWorlds = caps.localWorlds && <FoundWorlds {...local} headingRef={foundRef} genVersions={genVersions} busy={busy} setBusy={setBusy} onAdded={onAdded} />;

  return (
    <div className="screen home-first">
      <div className="home-sheet" data-local={localFirst || undefined}>
        <div className="home-sheet-main">
          {platform === 'web' && <FirstInstallNotice />}
          <h1 className="page-title">{t('Aquí va tu mundo')}</h1>
          <p className="page-lead">{localFirst ? t('El mapa está en blanco hasta que elijas uno.') : t('El mapa está en blanco hasta que le des una semilla.')}</p>
          {localFirst ? foundWorlds : form}
        </div>
        <div className="home-sheet-side">
          {localFirst ? (
            <>
              <FirstLink icon="keycap" title={t('¿Juegas en consola, en el teléfono o en otra PC?')} meta={t('Escribe la semilla de ese mundo.')} expanded={manual} onClick={() => setManual(!manual)} />
              {manual && form}
              <FirstLink icon="seed_search" title={t('¿Todavía no creas el mundo?')} meta={t('Busca una semilla con lo que quieres cerca.')} onClick={findSeed} />
            </>
          ) : (
            foundWorlds
          )}
          {!caps.localWorlds && caps.sync && (
            <FirstLink icon="devices" title={t('¿Ya la usas en la PC?')} meta={t('Une este teléfono con tu PC y llegan tus mundos.')} onClick={() => onNavigate('settings', { spot: 'syncFolder', returnTo: HERE() })} />
          )}
          {!caps.localWorlds && caps.worldFiles && (
            <FirstLink icon="file_down" title={t('¿Ya tienes un mundo guardado?')} meta={t('Tráelo con su archivo .atlas.json, de la PC o de una copia.')} onClick={() => onNavigate('worlds', { spot: 'import-world', returnTo: HERE() })} />
          )}
          <FirstLink icon="book" title={t('Primero quiero ver qué hace la app')} meta={t('La Guía, con todo paso por paso.')} onClick={() => onNavigate('guide', { returnTo: HERE() })} />
          <CompassRose />
        </div>
      </div>
    </div>
  );
}
