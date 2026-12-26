// "Aquí va tu mundo": la primera vez, sin mundos. Un mapa en blanco con el formulario para
// dibujarlo y, en la PC, los mundos del juego que se encontraron. Al agregar uno se abre su mapa.

import { useEffect, useRef, useState } from 'react';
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

const MAX_FOUND = 4;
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

/** `busy` es de los dos, de esta lista y del formulario: solo se agrega un mundo a la vez. */
function FoundWorlds({ headingRef, genVersions, busy, setBusy, onAdded }) {
  const [found, setFound] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(null);
  const [handMade, setHandMade] = useState(null); // { world, path }: ya agregado, falta leer su mapa real

  useEffect(() => {
    let alive = true;
    const show = (list) => alive && setFound(list.filter((d) => d.seed && !d.error && !d.alreadyAdded));
    // Enseguida, la lista; ver cuáles están hechos a mano tarda unos segundos más.
    atlas.worlds
      .detectLocal({ sizes: false })
      .then(show)
      .then(() => atlas.worlds.detectLocal())
      .then(show)
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  async function add(d) {
    setBusy(true);
    setAdding(d.sourceFolder);
    setError(null);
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
      setError(t('No se pudo agregar: {message}', { message: err.message }));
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
            <li key={d.sourceFolder} className="home-found-world">
              {genVersions?.length ? (
                <WorldThumbnail world={{ seed: d.seed, genVersion: genForGame(genVersions, d.gameVersion) }} className="home-found-thumb" />
              ) : (
                <span className="home-found-thumb" />
              )}
              <span className="home-row-text">
                <span className="strong">{d.name || t('Mundo sin nombre')}</span>
                <span className="home-row-meta">{d.gameVersion ? `Bedrock ${d.gameVersion}` : t('Semilla {seed}', { seed: d.seed })}</span>
                {d.isCustomMap && <span className="home-row-meta">{t('Hecho a mano: al agregarlo, la app lee también su mapa real.')}</span>}
              </span>
              <button type="button" className="btn" aria-label={t('Agregar {name}', { name: d.name || t('Mundo sin nombre') })} disabled={busy} onClick={() => add(d)}>
                {adding === d.sourceFolder ? t('Agregando…') : t('Agregar')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {found?.length > MAX_FOUND && <p className="muted">{t('Y {count} más, en Mis mundos.', { count: found.length - MAX_FOUND })}</p>}
      {/* Con mapa real o sin él, el mundo ya se agregó: al cerrar se abre su mapa. */}
      <RealMapDialog world={handMade?.world ?? null} path={handMade?.path} onClose={() => onAdded(handMade.world)} onLinked={onAdded} />
    </section>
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

  return (
    <div className="screen home-first">
      <div className="home-sheet">
        <div className="home-sheet-main">
          {platform === 'web' && <FirstInstallNotice />}
          <h1 className="page-title">{t('Aquí va tu mundo')}</h1>
          <p className="page-lead">{t('El mapa está en blanco hasta que le des una semilla.')}</p>
          <AddWorldForm
            draft={draft}
            genVersions={genVersions}
            newestGenVersion={genVersions?.at(-1) ?? null}
            busy={busy}
            setBusy={setBusy}
            submitLabel={t('Dibujar mi mapa')}
            onAdded={onAdded}
            onFindSeed={() => onNavigate('worlds', FIND_SEED(HERE()))}
            onShowLocal={() => {
              foundRef.current?.scrollIntoView({ block: 'start', behavior: calmBehavior() });
              foundRef.current?.focus({ preventScroll: true });
            }}
          />
        </div>
        <div className="home-sheet-side">
          {caps.localWorlds ? (
            <FoundWorlds headingRef={foundRef} genVersions={genVersions} busy={busy} setBusy={setBusy} onAdded={onAdded} />
          ) : (
            caps.sync && (
              <button type="button" className="home-row home-first-link" onClick={() => onNavigate('settings', { spot: 'syncFolder', returnTo: HERE() })}>
                <span className="home-row-icon" aria-hidden="true">
                  <FeatureIcon icon="devices" />
                </span>
                <span className="home-row-text">
                  <span className="strong">{t('¿Ya la usas en la PC?')}</span>
                  <span className="home-row-meta">{t('Une este teléfono con tu PC y llegan tus mundos.')}</span>
                </span>
                <Icon name="arrowRight" size={16} color="var(--muted)" />
              </button>
            )
          )}
          {!caps.localWorlds && caps.worldFiles && (
            <button type="button" className="home-row home-first-link" onClick={() => onNavigate('worlds', { spot: 'import-world', returnTo: HERE() })}>
              <span className="home-row-icon" aria-hidden="true">
                <FeatureIcon icon="file_down" />
              </span>
              <span className="home-row-text">
                <span className="strong">{t('¿Ya tienes un mundo guardado?')}</span>
                <span className="home-row-meta">{t('Tráelo con su archivo .atlas.json, de la PC o de una copia.')}</span>
              </span>
              <Icon name="arrowRight" size={16} color="var(--muted)" />
            </button>
          )}
          <button type="button" className="home-row home-first-link" onClick={() => onNavigate('guide', { returnTo: HERE() })}>
            <span className="home-row-icon" aria-hidden="true">
              <FeatureIcon icon="book" />
            </span>
            <span className="home-row-text">
              <span className="strong">{t('Primero quiero ver qué hace la app')}</span>
              <span className="home-row-meta">{t('La Guía, con todo paso por paso.')}</span>
            </span>
            <Icon name="arrowRight" size={16} color="var(--muted)" />
          </button>
          <CompassRose />
        </div>
      </div>
    </div>
  );
}
