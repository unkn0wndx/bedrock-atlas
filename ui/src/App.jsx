// Armazón de la app: barra lateral, cambio de pantalla (sin router), mundo actual y ajustes.
// Cada pantalla recibe las props de ui/src/screens/README.md y se dibuja dentro de <main>.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { atlas } from './api/atlas.js';
import { CapabilitiesContext, capabilitiesOf, screenAvailable } from './api/capabilities.js';
import { useBackHandler } from './components/back-button.js';
import ScreenErrorBoundary from './components/ScreenErrorBoundary.jsx';
import Icon from './components/Icon.jsx';
import Sidebar from './components/Sidebar.jsx';
import { NAV_ITEMS } from './components/nav-items.js';
import { spotlight } from './components/spotlight.js';
import { useSyncStatus } from './components/sync-status.js';
import BackupsScreen from './screens/BackupsScreen.jsx';
import GuideScreen from './screens/GuideScreen.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import MapScreen from './screens/MapScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import WorldsScreen from './screens/WorldsScreen.jsx';
import './styles/app.css';

const TITLES = Object.fromEntries(NAV_ITEMS.map((item) => [item.id, item.label]));
const STORAGE_WORLD = 'atlas.currentWorldId';
const STORAGE_THEME = 'atlas.theme';
/** El mapa y la Guía ponen su propio «Volver a …». */
const OWN_RETURN = new Set(['map', 'guide']);

/**
 * A dónde se fue dentro de una pantalla (navigate en screens/README.md).
 * @typedef {{ page: string|null, params: object|null, spot: string|null, intent: import('./map/map-intent.mjs').MapIntent|null, returnTo: { screen: string, page?: string|null, params?: object|null, label: string }|null }} Route
 */

/** @type {Route} */
const NO_ROUTE = Object.freeze({ page: null, params: null, spot: null, intent: null, returnTo: null });

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // sin almacenamiento local no pasa nada grave
  }
}

const prefersLight = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches;

/** Pone el tema en <html data-theme>. "system" sigue al sistema operativo. */
function applyTheme(theme) {
  const resolved = theme === 'light' || theme === 'dark' ? theme : prefersLight() ? 'light' : 'dark';
  document.documentElement.dataset.theme = resolved;
}

// El último tema elegido se aplica antes de dibujar, para no ver un destello del otro tema.
applyTheme(readStorage(STORAGE_THEME) ?? 'dark');

export default function App() {
  const [screen, setScreen] = useState(null);
  const [route, setRoute] = useState(NO_ROUTE);
  const [worlds, setWorlds] = useState([]);
  const [currentWorldId, setCurrentWorldId] = useState(() => readStorage(STORAGE_WORLD));
  const [settings, setSettings] = useState(null);
  const [backupStatus, setBackupStatus] = useState(null);
  const [caps, setCaps] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  // Sube cuando una sincronización trae cambios: las pantallas abiertas vuelven a pedir sus datos.
  const [dataVersion, setDataVersion] = useState(0);
  const mainRef = useRef(null);
  const openedThisSession = useRef(new Set());
  const { status: syncStatus } = useSyncStatus();
  const seenRevision = useRef(null);

  const loadWorlds = useCallback(async () => {
    const list = await atlas.worlds.list();
    setWorlds(list);
    return list;
  }, []);

  const canBackup = Boolean(caps?.backups);
  const refreshBackupStatus = useCallback(async () => {
    if (!canBackup) return; // en el teléfono no hay respaldos
    try {
      setBackupStatus(await atlas.backups.status());
    } catch (err) {
      setBackupStatus({ lastBackupAt: null, lastResult: 'error', lastError: err.message, folder: '' });
    }
  }, [canBackup]);

  // Carga inicial: ajustes, mundos y lo que puede hacer la plataforma. Los ajustes se cargan
  // una vez y se pasan a las pantallas.
  useEffect(() => {
    let alive = true;
    setLoadError(null);
    Promise.all([atlas.settings.get(), atlas.worlds.list(), atlas.app.info().catch(() => null)])
      .then(([s, list, info]) => {
        if (!alive) return;
        setCaps(capabilitiesOf(info));
        setSettings(s);
        setWorlds(list);
        setScreen((prev) => prev ?? (list.length ? 'map' : 'home'));
      })
      .catch((err) => alive && setLoadError(err.message));
    return () => {
      alive = false;
    };
  }, [attempt]);

  // Al abrir, sin esperar: si el juego de esta PC se actualizó, sus mundos anotan la versión
  // nueva (el mapa no cambia; solo puede salir el aviso de que hay otra generación).
  const hasLocalWorlds = Boolean(caps?.localWorlds);
  useEffect(() => {
    if (!hasLocalWorlds) return undefined;
    const timer = setTimeout(() => {
      atlas.worlds.detectLocal({ sizes: false }).then(loadWorlds).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [hasLocalWorlds, loadWorlds]);

  // Estado del respaldo: al abrir, al cambiar de pantalla y cada minuto (el "hace 2 h" se mueve).
  useEffect(() => {
    refreshBackupStatus();
  }, [screen, refreshBackupStatus]);
  useEffect(() => {
    const timer = setInterval(refreshBackupStatus, 60_000);
    return () => clearInterval(timer);
  }, [refreshBackupStatus]);

  // Tema
  const theme = settings?.theme;
  useEffect(() => {
    if (!theme) return undefined;
    writeStorage(STORAGE_THEME, theme);
    applyTheme(theme);
    if (theme !== 'system' || !window.matchMedia) return undefined;
    const query = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyTheme('system');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, [theme]);

  // Mundo actual: el recordado, o el último abierto.
  const currentWorld = useMemo(() => worlds.find((w) => w.id === currentWorldId) ?? worlds[0] ?? null, [worlds, currentWorldId]);
  const currentId = currentWorld?.id ?? null;
  useEffect(() => {
    if (settings) writeStorage(STORAGE_WORLD, currentId);
  }, [currentId, settings]);

  // Abrir el mapa de un mundo cuenta como "abierto" (una vez por sesión).
  useEffect(() => {
    if (screen !== 'map' || !currentId || openedThisSession.current.has(currentId)) return;
    openedThisSession.current.add(currentId);
    atlas.worlds
      .update(currentId, { lastOpenedAt: new Date().toISOString() })
      .then(loadWorlds)
      .catch(() => {});
  }, [screen, currentId, loadWorlds]);

  const navigate = useCallback((next, to = {}) => {
    if (!TITLES[next] || !screenAvailable(next, caps)) return;
    setRoute({ ...NO_ROUTE, ...to });
    setScreen(next);
  }, [caps]);
  const onIntentDone = useCallback(() => setRoute((r) => (r.intent ? { ...r, intent: null } : r)), []);
  const { returnTo } = route;
  const goBack = useCallback(() => {
    if (returnTo) navigate(returnTo.screen, { page: returnTo.page ?? null, params: returnTo.params ?? null });
  }, [navigate, returnTo]);

  const openWorld = useCallback((id) => {
    setCurrentWorldId(id);
    openedThisSession.current.delete(id); // vuelve a anotar la fecha de apertura
    setRoute(NO_ROUTE);
    setScreen('map');
  }, []);

  const onSettingsChanged = useCallback(
    (next) => {
      setSettings(next);
      refreshBackupStatus(); // la carpeta pudo cambiar
    },
    [refreshBackupStatus],
  );

  // Importar un mundo hace un respaldo antes: la barra lateral debe enterarse.
  const onWorldsChanged = useCallback(async () => {
    await Promise.allSettled([loadWorlds(), refreshBackupStatus()]);
  }, [loadWorlds, refreshBackupStatus]);

  const onDataRestored = useCallback(async () => {
    await Promise.allSettled([loadWorlds(), refreshBackupStatus()]);
  }, [loadWorlds, refreshBackupStatus]);

  // En el teléfono, "atrás" vuelve a donde estabas: del mapa a la guía que lo abrió, de una
  // página de la guía a la lista, y de otra pantalla al mapa.
  useBackHandler(Boolean(screen) && (screen !== 'map' || Boolean(returnTo)), () => {
    if (returnTo) goBack();
    else if (screen === 'guide' && route.page) navigate('guide');
    else navigate('map');
  });

  // Una sincronización que trajo cambios (de otro dispositivo) se ve sin reabrir nada.
  const syncRevision = syncStatus?.revision;
  useEffect(() => {
    if (syncRevision == null) return;
    const seen = seenRevision.current;
    seenRevision.current = syncRevision;
    if (seen === null || seen === syncRevision) return;
    setDataVersion((n) => n + 1);
    Promise.allSettled([loadWorlds(), refreshBackupStatus()]);
  }, [syncRevision, loadWorlds, refreshBackupStatus]);

  // Al cambiar de pantalla, el foco va al contenido (salvo que se haya usado la barra lateral, o
  // que la pantalla ya haya enfocado algo suyo).
  useEffect(() => {
    if (!screen) return;
    document.title = `${TITLES[screen]} · Bedrock Atlas`;
    const active = document.activeElement;
    if (mainRef.current && !active?.closest?.('nav') && !mainRef.current.contains(active)) mainRef.current.focus({ preventScroll: true });
  }, [screen, route.page]);

  // Lo que la guía quiere señalar en la pantalla que abrió (data-spot). `route` cambia en cada
  // navegación, así que pedir lo mismo otra vez lo vuelve a señalar.
  const { spot } = route;
  const spotAt = useRef(null);
  spotAt.current = spot;
  useEffect(() => (spotAt.current ? spotlight(spotAt.current) : undefined), [screen, spot, returnTo]);

  if (loadError) {
    return (
      <div className="app-message" role="alert">
        <p className="strong">No se pudieron abrir tus datos.</p>
        <p className="muted">{loadError}</p>
        <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
          Reintentar
        </button>
      </div>
    );
  }

  if (!settings || !screen || !caps) {
    return (
      <div className="app-message" aria-busy="true">
        <p className="muted">Abriendo Bedrock Atlas…</p>
      </div>
    );
  }

  function renderScreen() {
    switch (screen) {
      case 'home':
        return (
          <HomeScreen
            world={currentWorld}
            worlds={worlds}
            settings={settings}
            backupStatus={backupStatus}
            dataVersion={dataVersion}
            onNavigate={navigate}
            onOpenWorld={openWorld}
            onWorldsChanged={onWorldsChanged}
          />
        );
      case 'guide':
        return (
          <GuideScreen
            world={currentWorld}
            page={route.page}
            params={route.params}
            returnTo={returnTo ? { label: returnTo.label, onReturn: goBack } : null}
            onNavigate={navigate}
            dataVersion={dataVersion}
          />
        );
      case 'map':
        return (
          <MapScreen
            world={currentWorld}
            settings={settings}
            onNavigate={navigate}
            onSettingsChanged={onSettingsChanged}
            dataVersion={dataVersion}
            intent={route.intent}
            onIntentDone={onIntentDone}
            returnTo={returnTo ? { label: returnTo.label, onReturn: goBack } : null}
          />
        );
      case 'worlds':
        return <WorldsScreen worlds={worlds} currentWorldId={currentId} params={route.params} onOpenWorld={openWorld} onNavigate={navigate} onWorldsChanged={onWorldsChanged} />;
      case 'backups':
        return (
          <BackupsScreen
            onNavigate={navigate}
            world={currentWorld}
            settings={settings}
            onBackupsChanged={refreshBackupStatus}
            onDataRestored={onDataRestored}
            dataVersion={dataVersion}
          />
        );
      case 'settings':
        return <SettingsScreen settings={settings} onSettingsChanged={onSettingsChanged} onNavigate={navigate} />;
      default:
        return null;
    }
  }

  return (
    <CapabilitiesContext.Provider value={caps}>
      <div className="app">
        <Sidebar screen={screen} world={currentWorld} backupStatus={backupStatus} settings={settings} onNavigate={navigate} />
        <main ref={mainRef} className="app-main" tabIndex={-1} data-return={returnTo && !OWN_RETURN.has(screen) ? '' : undefined}>
          {returnTo && !OWN_RETURN.has(screen) && (
            <button type="button" className="app-return" onClick={goBack}>
              <Icon name="back" />
              Volver a «{returnTo.label}»
            </button>
          )}
          <ScreenErrorBoundary key={screen} screenName={TITLES[screen]}>
            {renderScreen()}
          </ScreenErrorBoundary>
        </main>
      </div>
    </CapabilitiesContext.Provider>
  );
}
