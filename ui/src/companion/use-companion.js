// Los datos de la ventana compañera. Es la misma app en otra ventana: el mundo abierto, «Tú», el destino, el
// tema y el idioma están en localStorage, y el evento `storage` avisa cuando la otra los cambia. Lo demás
// (los mundos y los marcadores) se lee otra vez al volver a la ventana y cada cierto tiempo.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { capabilitiesOf } from '../api/capabilities.js';
import { applyLanguage, rememberedLanguage } from '../components/language.js';
import { HERE_KEY, parseHere, rememberHere } from '../map/here-memory.mjs';
import { readStorage, writeStorage } from '../screens/map/storage.js';
import { ASK_EVERY_MS, FOLLOW_KEY, RETRY_MS, followOf, isNewSave, parseFollow, setFollow } from './follow.mjs';

/** Las mismas llaves de App.jsx y language.js. */
const WORLD_KEY = 'atlas.currentWorldId';
const THEME_KEY = 'atlas.theme';
const LANGUAGE_KEY = 'atlas.language';
const REFRESH_MS = 20_000;
const NOWHERE = Object.freeze({ me: null, dest: null, at: 0 });

const systemIsLight = () => window.matchMedia('(prefers-color-scheme: light)');

/** Igual que en App.jsx: el tema elegido, o el del sistema. */
export function applyTheme() {
  const theme = readStorage(THEME_KEY) ?? 'dark';
  const light = theme === 'light' || (theme === 'system' && systemIsLight().matches);
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
}

/** El tema y el idioma siguen a los de la app. Devuelve [¿tema claro?, idioma]. */
export function useLook() {
  const [look, setLook] = useState(() => ({ light: document.documentElement.dataset.theme === 'light', language: document.documentElement.lang }));
  useEffect(() => {
    let alive = true;
    const theme = () => {
      applyTheme();
      setLook((prev) => ({ ...prev, light: document.documentElement.dataset.theme === 'light' }));
    };
    const onStorage = ({ key }) => {
      if (key === THEME_KEY || key === null) theme();
      if (key !== LANGUAGE_KEY && key !== null) return;
      applyLanguage(rememberedLanguage())
        .then((language) => alive && setLook((prev) => ({ ...prev, language })))
        .catch((err) => console.error('[atlas] No se pudo cambiar el idioma:', err));
    };
    const query = systemIsLight();
    query.addEventListener('change', theme);
    window.addEventListener('storage', onStorage);
    return () => {
      alive = false;
      query.removeEventListener('change', theme);
      window.removeEventListener('storage', onStorage);
    };
  }, []);
  return look;
}

/** Algo que se pregunta cada tanto mientras la ventana se ve. `ask` devuelve en cuántos ms preguntar otra vez. */
function useAsking(ask, on) {
  const latest = useRef(ask);
  latest.current = ask;
  useEffect(() => {
    if (!on) return undefined;
    let timer = 0;
    let alive = true;
    const next = async () => {
      const wait = document.hidden ? ASK_EVERY_MS : await latest.current();
      if (alive) timer = window.setTimeout(next, wait);
    };
    next();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [on]);
}

/**
 * El mundo abierto, dónde estás, a dónde vas y tus marcadores.
 *   - ready: false mientras no se sabe si hay mundos.
 *   - canFollow: el mundo es de esta PC, así que se puede leer dónde te quedaste.
 *   - game: { player, error }, lo último que se leyó con «Seguir mi partida» prendido.
 */
export function useCompanionData() {
  const [worlds, setWorlds] = useState(null);
  const [worldId, setWorldId] = useState(() => readStorage(WORLD_KEY));
  const [caps, setCaps] = useState(null);
  const [error, setError] = useState(null);
  const [allHere, setAllHere] = useState(() => parseHere(readStorage(HERE_KEY)));
  const [allFollow, setAllFollow] = useState(() => parseFollow(readStorage(FOLLOW_KEY)));
  const [found, setFound] = useState({ worldId: null, markers: [] });
  const [game, setGame] = useState({ worldId: null, player: null, error: null });

  // El mundo recordado o, como en la app, el último que se abrió.
  const world = useMemo(() => worlds?.find((w) => w.id === worldId) ?? worlds?.[0] ?? null, [worlds, worldId]);
  const id = world?.id ?? null;

  const loadWorlds = useCallback(async () => {
    try {
      const [list, info] = await Promise.all([atlas.worlds.list(), atlas.app.info().catch(() => null)]);
      setWorlds(list);
      setCaps(capabilitiesOf(info));
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);
  const loadMarkers = useCallback(async () => {
    if (!id) return;
    // Sin ellos la ventana sirve igual: se intenta otra vez en la siguiente vuelta.
    const markers = await atlas.markers.list(id).catch(() => null);
    if (markers) setFound({ worldId: id, markers });
  }, [id]);

  useEffect(() => {
    loadWorlds();
  }, [loadWorlds, worldId]);
  const destId = allHere[id]?.dest?.markerId;
  useEffect(() => {
    loadMarkers();
  }, [loadMarkers, destId]); // el destino puede ser un marcador recién hecho
  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return;
      loadWorlds();
      loadMarkers();
    };
    const timer = setInterval(refresh, REFRESH_MS);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [loadWorlds, loadMarkers]);

  useEffect(() => {
    const onStorage = ({ key }) => {
      if (key === WORLD_KEY || key === null) setWorldId(readStorage(WORLD_KEY));
      if (key === HERE_KEY || key === null) setAllHere(parseHere(readStorage(HERE_KEY)));
      if (key === FOLLOW_KEY || key === null) setAllFollow(parseFollow(readStorage(FOLLOW_KEY)));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  /** Cambia «Tú» o el destino; el mapa se entera solo. */
  const change = useCallback(
    (patch) => {
      const all = parseHere(readStorage(HERE_KEY)); // lo más nuevo: la otra ventana también escribe
      const next = rememberHere(all, id, { ...(all[id] ?? NOWHERE), ...patch }, Date.now());
      writeStorage(HERE_KEY, JSON.stringify(next));
      setAllHere(next);
    },
    [id],
  );

  const canFollow = Boolean(caps?.localWorlds && world?.sourceFolder);
  const follow = followOf(allFollow, id);
  const changeFollow = useCallback(
    (next) => {
      const all = setFollow(parseFollow(readStorage(FOLLOW_KEY)), id, next);
      writeStorage(FOLLOW_KEY, JSON.stringify(all));
      setAllFollow(all);
    },
    [id],
  );

  const following = canFollow && follow.on;
  useAsking(async () => {
    try {
      const player = await atlas.worlds.player(id);
      setGame({ worldId: id, player, error: null });
      const now = followOf(parseFollow(readStorage(FOLLOW_KEY)), id); // pudo apagarse mientras se leía
      if (isNewSave(now, player)) {
        changeFollow({ on: true, seen: player.savedAt });
        change({ me: { dim: player.dim, x: player.x, y: player.y, z: player.z } });
      }
      return ASK_EVERY_MS;
    } catch (err) {
      setGame((prev) => ({ worldId: id, player: prev.worldId === id ? prev.player : null, error: err }));
      return RETRY_MS;
    }
  }, following && id);

  return {
    ready: worlds !== null && caps !== null,
    error,
    retry: loadWorlds,
    world,
    here: allHere[id] ?? NOWHERE,
    markers: found.worldId === id ? found.markers : [],
    markersReady: found.worldId === id,
    change,
    canFollow,
    follow,
    onFollow: (on) => changeFollow({ on, seen: null }),
    game: following && game.worldId === id ? game : null,
  };
}

/** Cómo está la ventana (opacidad y tamaño chico), y cómo cambiarla. */
export function useCompanionWindow() {
  const [state, setState] = useState({ opacity: 1, mini: false });
  useEffect(() => {
    let timer = 0;
    const read = () => atlas.companion.state().then((next) => next && setState(next), () => {});
    // También cambia de tamaño al jalarle una orilla.
    const onResize = () => {
      clearTimeout(timer);
      timer = window.setTimeout(read, 150);
    };
    read();
    window.addEventListener('resize', onResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, []);
  const update = useCallback((patch) => {
    setState((prev) => ({ ...prev, ...patch }));
    atlas.companion.update(patch).then((next) => next && setState(next), (err) => console.warn('[atlas]', err));
  }, []);
  return [state, update];
}

/** ¿Se pidió menos movimiento? */
export function useCalm() {
  const [calm, setCalm] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setCalm(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return calm;
}

/** Lo que mide un elemento, en px de CSS enteros: lo de adentro, o con su orilla si `box` es 'border'. */
export function useSize(ref, box = 'content') {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const [{ inlineSize: width, blockSize: height }] = box === 'border' ? entry.borderBoxSize : entry.contentBoxSize;
      setSize((prev) => (prev.width === Math.floor(width) && prev.height === Math.floor(height) ? prev : { width: Math.floor(width), height: Math.floor(height) }));
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, box]);
  return size;
}

/** La hora, que avanza sola cada `every` ms (null: detenida). */
export function useNow(every) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!every) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(timer);
  }, [every]);
  return now;
}
