// Armazón de la app: barra lateral, cambio de pantalla (sin router), mundo actual y ajustes.
// Cada pantalla recibe las props de ui/src/screens/README.md y se dibuja dentro de <main>.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { atlas } from './api/atlas.js';
import { CapabilitiesContext, capabilitiesOf, screenAvailable } from './api/capabilities.js';
import { useBackHandler } from './components/back-button.js';
import ScreenErrorBoundary from './components/ScreenErrorBoundary.jsx';
import Sidebar, { NAV_ITEMS } from './components/Sidebar.jsx';
import { useSyncStatus } from './components/sync-status.js';
import BackupsScreen from './screens/BackupsScreen.jsx';
import MapScreen from './screens/MapScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import WorldsScreen from './screens/WorldsScreen.jsx';
import './styles/app.css';

const TITLES = Object.fromEntries(NAV_ITEMS.map((item) => [item.id, item.label]));
const STORAGE_WORLD = 'atlas.currentWorldId';
const STORAGE_THEME = 'atlas.theme';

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
        setScreen((prev) => prev ?? (list.length ? 'map' : 'worlds'));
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

  const navigate = useCallback((next) => {
    if (!TITLES[next] || !screenAvailable(next, caps)) return;
    setScreen(next);
  }, [caps]);

  const openWorld = useCallback((id) => {
    setCurrentWorldId(id);
    openedThisSession.current.delete(id); // vuelve a anotar la fecha de apertura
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

  // En el teléfono, "atrás" desde otra pantalla vuelve al mapa.
  useBackHandler(Boolean(screen) && screen !== 'map', () => navigate('map'));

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

  // Al cambiar de pantalla, el foco va al contenido (salvo que se haya usado la barra lateral).
  useEffect(() => {
    if (!screen) return;
    document.title = `${TITLES[screen]} · Bedrock Atlas`;
    const active = document.activeElement;
    if (mainRef.current && !active?.closest?.('nav')) mainRef.current.focus({ preventScroll: true });
  }, [screen]);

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
      case 'map':
        return <MapScreen world={currentWorld} settings={settings} onNavigate={navigate} onSettingsChanged={onSettingsChanged} dataVersion={dataVersion} />;
      case 'worlds':
        return <WorldsScreen worlds={worlds} currentWorldId={currentId} onOpenWorld={openWorld} onNavigate={navigate} onWorldsChanged={onWorldsChanged} />;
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
        <main ref={mainRef} className="app-main" tabIndex={-1}>
          <ScreenErrorBoundary key={screen} screenName={TITLES[screen]}>
            {renderScreen()}
          </ScreenErrorBoundary>
        </main>
      </div>
    </CapabilitiesContext.Provider>
  );
}
