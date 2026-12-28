// Armazón de la app: barra lateral, cambio de pantalla (sin router), mundo actual y ajustes.
// Cada pantalla recibe las props de ui/src/screens/README.md y se dibuja dentro de <main>.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { atlas } from './api/atlas.js';
import { CapabilitiesContext, PlatformContext, capabilitiesOf, platformOf, screenAvailable } from './api/capabilities.js';
import { useBackHandler } from './components/back-button.js';
import ScreenErrorBoundary from './components/ScreenErrorBoundary.jsx';
import Icon from './components/Icon.jsx';
import LoadError from './components/LoadError.jsx';
import Sidebar from './components/Sidebar.jsx';
import { useSharedLink } from './components/shared-link.js';
import { applyLanguage, rememberLanguage } from './components/language.js';
import { NAV_ITEMS } from './components/nav-items.js';
import { spotlight } from './components/spotlight.js';
import { NO_ROUTE, relabelReturns, routeBack, routeTo } from './components/route.mjs';
import { useSyncStatus } from './components/sync-status.js';
import BackupsScreen from './screens/BackupsScreen.jsx';
import GuideScreen from './screens/GuideScreen.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import MapScreen from './screens/MapScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import SeedFinder from './screens/seeds/SeedFinder.jsx';
import SharedWorldDialog from './screens/dialogs/SharedWorldDialog.jsx';
import WorldsScreen from './screens/WorldsScreen.jsx';
import './styles/app.css';
import { currentLanguage, perLanguage, t } from '../../core/i18n/index.mjs';
import { worldForShared } from '../../core/share/link.mjs';

const TITLES = perLanguage(() => Object.fromEntries(NAV_ITEMS().map((item) => [item.id, item.label])));
const STORAGE_WORLD = 'atlas.currentWorldId';
const STORAGE_THEME = 'atlas.theme';
const STORAGE_SIDEBAR = 'atlas.sidebar';
/** El mapa y la Guía ponen su propio «Volver a …». */
const OWN_RETURN = new Set(['map', 'guide']);
/** Donde se cambia el idioma: se elige en Ajustes y puede llegar al restaurar un respaldo. */
const KEEPS_PLACE = new Set(['settings', 'backups']);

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
  /** La barra lateral en puros íconos. Se recuerda en este equipo, como el tema. */
  const [compact, setCompact] = useState(() => readStorage(STORAGE_SIDEBAR) === 'compact');
  useEffect(() => writeStorage(STORAGE_SIDEBAR, compact ? 'compact' : null), [compact]);
  const [worlds, setWorlds] = useState([]);
  const [currentWorldId, setCurrentWorldId] = useState(() => readStorage(STORAGE_WORLD));
  const [settings, setSettings] = useState(null);
  const [language, setLanguage] = useState(currentLanguage); // el que ya está puesto
  const [backupStatus, setBackupStatus] = useState(null);
  const [caps, setCaps] = useState(null);
  const [platform, setPlatform] = useState(() => platformOf(null));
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
        setPlatform(platformOf(info));
        setSettings(s);
        setWorlds(list);
        setScreen((prev) => prev ?? (list.length ? 'map' : 'home'));
      })
      .catch((err) => alive && setLoadError(err));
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

  // Idioma: el elegido o el del dispositivo, que puede cambiar con la app abierta (en el teléfono).
  const languageChoice = settings?.language;
  useEffect(() => {
    if (!languageChoice) return undefined;
    rememberLanguage(languageChoice);
    const apply = () =>
      applyLanguage(languageChoice)
        .then(setLanguage)
        .catch((err) => console.error('[atlas] No se pudo cambiar el idioma:', err));
    apply();
    window.addEventListener('languagechange', apply);
    return () => window.removeEventListener('languagechange', apply);
  }, [languageChoice]);
  // Los nombres de «Volver a …» se anotaron en el idioma de antes.
  useEffect(() => setRoute((r) => relabelReturns(r, (id) => TITLES()[id])), [language]);

  // Mundo actual: el recordado, o el último abierto.
  const currentWorld = useMemo(() => worlds.find((w) => w.id === currentWorldId) ?? worlds[0] ?? null, [worlds, currentWorldId]);
  const currentId = currentWorld?.id ?? null;
  useEffect(() => {
    if (settings) writeStorage(STORAGE_WORLD, currentId);
  }, [currentId, settings]);

  // Lo que se anotó en el mapa se cuenta en las tarjetas de Mis mundos.
  useEffect(() => {
    if (screen === 'worlds') loadWorlds().catch(() => {});
  }, [screen, loadWorlds]);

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
    if (!TITLES()[next] || !screenAvailable(next, caps)) return;
    setRoute((r) => routeTo(r, to));
    setScreen(next);
  }, [caps]);
  const onIntentDone = useCallback(() => setRoute((r) => (r.intent ? { ...r, intent: null } : r)), []);
  const { returnTo } = route;
  const goBack = useCallback(() => {
    const back = routeBack(route);
    if (!back) return;
    setRoute(back.route);
    setScreen(back.screen);
  }, [route]);

  const openWorld = useCallback((id) => {
    setCurrentWorldId(id);
    openedThisSession.current.delete(id); // vuelve a anotar la fecha de apertura
    setRoute(NO_ROUTE);
    setScreen('map');
  }, []);

  /** Otro mundo sin salir de donde estás: en el mapa se abre el suyo, donde lo dejaste. */
  const switchWorld = useCallback((id) => {
    setCurrentWorldId(id);
    openedThisSession.current.delete(id);
    setRoute((r) => ({ ...r, intent: null })); // lo que se pidió abrir era del otro mundo
  }, []);

  // Un enlace compartido (core/share/link.mjs): si ese mapa ya está en tus mundos se abre ahí; si no, se
  // pregunta antes de agregarlo.
  const [shared, dropShared] = useSharedLink(platform === 'web' && Boolean(settings));
  const openShared = useCallback((id, { place }) => {
    setCurrentWorldId(id);
    setRoute(routeTo(NO_ROUTE, place ? { intent: { type: 'place', dim: place.dim, place } } : {}));
    setScreen('map');
    dropShared();
  }, [dropShared]);
  const known = shared && shared !== 'broken' ? worldForShared(worlds, shared, currentId) : null;
  const knownId = known?.id;
  useEffect(() => {
    if (knownId) openShared(knownId, shared);
  }, [knownId, shared, openShared]);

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

  // El respaldo también trae sus ajustes: el tema y el idioma se ponen al recibirlos.
  const onDataRestored = useCallback(async () => {
    await Promise.allSettled([loadWorlds(), refreshBackupStatus(), atlas.settings.get().then(setSettings)]);
  }, [loadWorlds, refreshBackupStatus]);

  // En el teléfono, "atrás" vuelve a donde estabas: del mapa a la guía que lo abrió, de una
  // página de la guía a la lista, y de otra pantalla al mapa (sin mundos, a Inicio).
  const root = worlds.length ? 'map' : 'home';
  useBackHandler(Boolean(screen) && (screen !== root || Boolean(returnTo)), () => {
    if (returnTo) goBack();
    else if (screen === 'guide' && route.page) navigate('guide');
    else navigate(root);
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
    document.title = `${TITLES()[screen]} · Bedrock Atlas`;
    const active = document.activeElement;
    if (mainRef.current && !active?.closest?.('nav') && !mainRef.current.contains(active)) mainRef.current.focus({ preventScroll: true });
  }, [screen, route.page, language]);

  // Lo que la guía quiere señalar en la pantalla que abrió (data-spot). `route` cambia en cada
  // navegación, así que pedir lo mismo otra vez lo vuelve a señalar.
  const { spot } = route;
  const spotAt = useRef(null);
  spotAt.current = spot;
  useEffect(() => (spotAt.current ? spotlight(spotAt.current) : undefined), [screen, spot, returnTo]);

  if (loadError) return <LoadError error={loadError} onRetry={() => setAttempt((n) => n + 1)} />;

  if (!settings || !screen || !caps) {
    return (
      <div className="app-message" aria-busy="true">
        <p className="muted">{t('Abriendo Bedrock Atlas…')}</p>
      </div>
    );
  }

  function renderScreen() {
    switch (screen) {
      case 'home':
        return (
          <HomeScreen
            world={currentWorld}
            params={route.params}
            worlds={worlds}
            settings={settings}
            backupStatus={backupStatus}
            dataVersion={dataVersion}
            onNavigate={navigate}
            onOpenWorld={openWorld}
            onSwitchWorld={switchWorld}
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
            onWorldsChanged={onWorldsChanged}
            dataVersion={dataVersion}
            intent={route.intent}
            onIntentDone={onIntentDone}
            returnTo={returnTo ? { label: returnTo.label, onReturn: goBack } : null}
          />
        );
      case 'worlds':
        if (route.params?.open === 'seeds') return <SeedFinder worlds={worlds} gameVersion={currentWorld?.gameVersion ?? null} onOpenWorld={openWorld} onWorldsChanged={onWorldsChanged} />;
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
        return <SettingsScreen settings={settings} worlds={worlds} onSettingsChanged={onSettingsChanged} onBackupsChanged={refreshBackupStatus} onNavigate={navigate} />;
      default:
        return null;
    }
  }

  return (
    <PlatformContext.Provider value={platform}>
      <CapabilitiesContext.Provider value={caps}>
        <div className="app">
          <Sidebar screen={screen} world={currentWorld} worlds={worlds} backupStatus={backupStatus} settings={settings} onNavigate={navigate} onSwitchWorld={switchWorld} compact={compact} onCompact={setCompact} />
          <main ref={mainRef} className="app-main" tabIndex={-1} data-return={returnTo && !OWN_RETURN.has(screen) ? '' : undefined}>
            {returnTo && !OWN_RETURN.has(screen) && (
              <button type="button" className="app-return" onClick={goBack}>
                <Icon name="back" />
                {t('Volver a «{label}»', { label: returnTo.label })}
              </button>
            )}
            {/* Con otro idioma, la pantalla se dibuja de nuevo; donde se cambia no, para no perder el lugar ni el aviso. */}
            <ScreenErrorBoundary key={KEEPS_PLACE.has(screen) ? screen : `${screen} ${language}`} screenName={TITLES()[screen]}>
              {renderScreen()}
            </ScreenErrorBoundary>
          </main>
          <SharedWorldDialog
            shared={known ? null : shared}
            worlds={worlds}
            onClose={dropShared}
            onAdded={async (world) => {
              await onWorldsChanged();
              openShared(world.id, shared);
            }}
          />
        </div>
      </CapabilitiesContext.Provider>
    </PlatformContext.Provider>
  );
}
