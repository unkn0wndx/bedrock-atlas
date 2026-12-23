// "Aquí va tu mundo": la primera vez, sin mundos. Un mapa en blanco con el formulario para
// dibujarlo y, en la PC, los mundos del juego que se encontraron. Al agregar uno se abre su mapa.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { genForGame, loadGenVersions } from '../../api/generations.js';
import Icon from '../../components/Icon.jsx';
import WorldThumbnail from '../../components/WorldThumbnail.jsx';
import { AddWorldForm } from '../dialogs/AddWorldDialog.jsx';
import FeatureIcon from '../guide/FeatureIcon.jsx';

const MAX_FOUND = 4;
const HERE = { screen: 'home', label: 'Inicio' };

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
      {[45, 135, 225, 315].map((t) => point(t, 58, 9))}
      {[0, 90, 180, 270].map((t) => point(t, 92, 13))}
      <path d="M100 8 L113 87 L100 100 Z" fill="var(--danger)" />
    </svg>
  );
}

function FoundWorlds({ headingRef, genVersions, onAdded }) {
  const [found, setFound] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(null);

  useEffect(() => {
    let alive = true;
    atlas.worlds
      .detectLocal({ sizes: false })
      .then((list) => alive && setFound(list.filter((d) => d.seed && !d.error && !d.alreadyAdded)))
      .catch((err) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, []);

  async function add(d) {
    setAdding(d.sourceFolder);
    setError(null);
    try {
      const world = await atlas.worlds.add({
        name: d.name || 'Mundo sin nombre',
        seed: d.seed,
        platform: 'pc',
        gameVersion: d.gameVersion,
        sourceFolder: d.sourceFolder,
        isCustomMap: !!d.isCustomMap,
      });
      await onAdded(world);
    } catch (err) {
      setError(`No se pudo agregar: ${err.message}`);
      setAdding(null);
    }
  }

  return (
    <section className="home-found" aria-labelledby="inicio-encontrados">
      <h2 id="inicio-encontrados" className="guide-subtitle" ref={headingRef} tabIndex={-1}>
        Encontrados en esta PC
      </h2>
      {error && (
        <p className="danger-text" role="alert">
          {error}
        </p>
      )}
      {!found && !error && <p className="muted">Buscando mundos del juego…</p>}
      {found?.length === 0 && <p className="muted">No hay mundos del juego en esta PC. Si juegas en consola o teléfono, escribe tu semilla.</p>}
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
                <span className="strong">{d.name || 'Mundo sin nombre'}</span>
                <span className="home-row-meta">{d.gameVersion ? `Bedrock ${d.gameVersion}` : `Semilla ${d.seed}`}</span>
              </span>
              <button type="button" className="btn" aria-label={`Agregar ${d.name || 'Mundo sin nombre'}`} disabled={adding !== null} onClick={() => add(d)}>
                {adding === d.sourceFolder ? 'Agregando…' : 'Agregar'}
              </button>
            </li>
          ))}
        </ul>
      )}
      {found?.length > MAX_FOUND && <p className="muted">Y {found.length - MAX_FOUND} más, en Mis mundos.</p>}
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
  const [genVersions, setGenVersions] = useState(null);
  const [busy, setBusy] = useState(false);
  const foundRef = useRef(null);

  useEffect(() => {
    loadGenVersions()
      .then(setGenVersions)
      .catch(() => setGenVersions([]));
  }, []);

  async function onAdded(world) {
    await onWorldsChanged();
    onOpenWorld(world.id);
  }

  return (
    <div className="screen home-first">
      <div className="home-sheet">
        <div className="home-sheet-main">
          <h1 className="page-title">Aquí va tu mundo</h1>
          <p className="page-lead">El mapa está en blanco hasta que le des una semilla.</p>
          <AddWorldForm
            genVersions={genVersions}
            newestGenVersion={genVersions?.at(-1) ?? null}
            busy={busy}
            setBusy={setBusy}
            submitLabel="Dibujar mi mapa"
            onAdded={onAdded}
            onShowLocal={() => {
              foundRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
              foundRef.current?.focus({ preventScroll: true });
            }}
          />
        </div>
        <div className="home-sheet-side">
          {caps.localWorlds ? (
            <FoundWorlds headingRef={foundRef} genVersions={genVersions} onAdded={onAdded} />
          ) : (
            <button type="button" className="home-row home-first-link" onClick={() => onNavigate('settings', { spot: 'syncFolder', returnTo: HERE })}>
              <span className="home-row-icon" aria-hidden="true">
                <FeatureIcon icon="devices" />
              </span>
              <span className="home-row-text">
                <span className="strong">¿Ya la usas en la PC?</span>
                <span className="home-row-meta">Une este teléfono con la misma carpeta y llegan tus mundos.</span>
              </span>
              <Icon name="arrowRight" size={16} color="var(--muted)" />
            </button>
          )}
          <button type="button" className="home-row home-first-link" onClick={() => onNavigate('guide', { returnTo: HERE })}>
            <span className="home-row-icon" aria-hidden="true">
              <FeatureIcon icon="book" />
            </span>
            <span className="home-row-text">
              <span className="strong">Primero quiero ver qué hace la app</span>
              <span className="home-row-meta">La Guía, con todo paso por paso.</span>
            </span>
            <Icon name="arrowRight" size={16} color="var(--muted)" />
          </button>
          <CompassRose />
        </div>
      </div>
    </div>
  );
}
