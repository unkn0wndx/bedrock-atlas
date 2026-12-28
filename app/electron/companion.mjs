// La ventana compañera (ADR 0039): chica, sin marco y siempre encima, para tenerla junto al juego. Aquí
// está lo que no depende de Electron: dónde y de qué tamaño se abre, que solo haya una, el tamaño chico y
// qué se recuerda. main.mjs crea la ventana y le pasa la pantalla.
//
// Su lugar se guarda en un archivo aparte de los datos de la app, como el tamaño de la app (zoom.mjs): es
// de esta pantalla y no debe viajar en los respaldos.

import { readFileSync, renameSync, writeFileSync } from 'node:fs';
import { COMPANION_OPACITY, companionLayout } from '../../core/api/contract.mjs';

export const COMPANION_FILE = 'companion.json';
export const COMPANION_SIZE = Object.freeze({
  start: Object.freeze({ width: 360, height: 440 }),
  mini: Object.freeze({ width: 260, height: 150 }),
  min: Object.freeze({ width: 240, height: 150 }),
  max: Object.freeze({ width: 560, height: 760 }),
});
/** Separación de la orilla de la pantalla la primera vez. */
const MARGIN = 24;
/** Cuánto se tiene que ver para dejarla donde estaba. */
const VISIBLE = 48;
/** Cada cuánto se mira si el puntero está encima. */
const POINTER_MS = 150;
const SAVE_AFTER_MS = 400;

/**
 * @typedef {{ x: number, y: number, width: number, height: number }} Rect
 * @typedef {{ width: number, height: number }} Size
 * @typedef {{ place: Rect|null, full: Size, opacity: number }} Remembered
 *   full: su último tamaño normal, para regresar del chico.
 */

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const isMini = (size) => companionLayout(size) === 'mini';

/** La misma dirección de la app, con la marca que lee ui/src/main.jsx. */
export function companionUrl(appUrl) {
  const url = new URL(appUrl);
  url.searchParams.set('ventana', 'companera');
  return url.href;
}

/** @returns {Size|null} */
function cleanSize(size) {
  if (![size?.width, size?.height].every(Number.isFinite)) return null;
  const { min, max } = COMPANION_SIZE;
  return { width: Math.round(clamp(size.width, min.width, max.width)), height: Math.round(clamp(size.height, min.height, max.height)) };
}

export function cleanOpacity(value) {
  return Number.isFinite(value) ? Math.round(clamp(value, COMPANION_OPACITY.min, COMPANION_OPACITY.max) * 100) / 100 : 1;
}

/** Lo guardado, o lo de la primera vez si no hay o no se entiende. @returns {Remembered} */
export function readCompanion(file) {
  let data = null;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    // todavía no hay, o está dañado
  }
  const size = cleanSize(data?.place);
  const { x, y } = data?.place ?? {};
  const full = cleanSize(data?.full);
  return {
    place: size && Number.isFinite(x) && Number.isFinite(y) ? { x: Math.round(x), y: Math.round(y), ...size } : null,
    full: full && !isMini(full) ? full : { ...COMPANION_SIZE.start },
    opacity: cleanOpacity(data?.opacity),
  };
}

export function saveCompanion(file, remembered) {
  try {
    writeFileSync(`${file}.tmp`, JSON.stringify(remembered));
    renameSync(`${file}.tmp`, file);
  } catch (err) {
    console.error('[atlas] No se pudo guardar el lugar de la ventana compañera:', err);
  }
}

const overlap = (a, b) => ({
  width: Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x),
  height: Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y),
});

/** Adentro de una pantalla, completa si cabe. */
const inside = (place, area) => ({
  ...place,
  x: Math.round(clamp(place.x, area.x, Math.max(area.x, area.x + area.width - place.width))),
  y: Math.round(clamp(place.y, area.y, Math.max(area.y, area.y + area.height - place.height))),
});

/**
 * Dónde se abre: donde estaba, si ese monitor sigue ahí. Si no, arriba a la derecha del principal.
 * @param {Remembered} remembered
 * @param {{ bounds: Rect, workArea: Rect }[]} displays
 * @param {{ bounds: Rect, workArea: Rect }} primary
 * @returns {Rect}
 */
export function placeOnScreen({ place, full }, displays, primary) {
  if (place) {
    const seen = displays
      .map((display) => ({ display, part: overlap(place, display.bounds) }))
      .filter(({ part }) => part.width >= VISIBLE && part.height >= VISIBLE)
      .sort((a, b) => b.part.width * b.part.height - a.part.width * a.part.height);
    if (seen.length) return inside(place, seen[0].display.bounds);
  }
  const { workArea } = primary;
  const size = place ? { width: place.width, height: place.height } : full;
  return inside({ x: workArea.x + workArea.width - size.width - MARGIN, y: workArea.y + MARGIN, ...size }, workArea);
}

/**
 * Otro tamaño sin que se vaya de su esquina: la que está más cerca de una orilla no se mueve.
 * @param {Rect} place
 * @param {Size} size
 * @param {Rect} area  la pantalla donde está
 * @returns {Rect}
 */
export function resizeInPlace(place, size, area) {
  const right = place.x + place.width / 2 > area.x + area.width / 2;
  const bottom = place.y + place.height / 2 > area.y + area.height / 2;
  return inside(
    { x: right ? place.x + place.width - size.width : place.x, y: bottom ? place.y + place.height - size.height : place.y, width: size.width, height: size.height },
    area,
  );
}

/** ¿El punto está sobre la ventana? */
export const isOver = (point, r) => point.x >= r.x && point.y >= r.y && point.x < r.x + r.width && point.y < r.y + r.height;

/**
 * @param {{
 *   file: string,
 *   createWindow: (place: Rect) => import('electron').BrowserWindow,   ya cargando la página; se muestra sola
 *   screen: Pick<import('electron').Screen, 'getAllDisplays'|'getPrimaryDisplay'|'getDisplayMatching'|'getCursorScreenPoint'>,
 * }} options
 */
export function createCompanion({ file, createWindow, screen }) {
  /** @type {import('electron').BrowserWindow|null} */
  let win = null;
  let remembered = readCompanion(file);
  /** @type {NodeJS.Timeout|undefined} */
  let saving;

  const areaOf = (place) => screen.getDisplayMatching(place).bounds;

  function note() {
    if (!win || win.isDestroyed()) return;
    const place = win.getBounds();
    remembered = { ...remembered, place, full: isMini(place) ? remembered.full : { width: place.width, height: place.height } };
  }
  function noteAndSave() {
    note();
    clearTimeout(saving);
    saving = setTimeout(() => saveCompanion(file, remembered), SAVE_AFTER_MS);
  }

  /**
   * La ventana se arrastra desde cualquier lugar vacío, y en esas partes la página no se entera del
   * puntero: Windows se lo queda. Aquí se mira si está encima, para enseñar los controles.
   */
  function watchPointer(target) {
    let over = false;
    const timer = setInterval(() => {
      if (target.isDestroyed()) return;
      const now = target.isVisible() && isOver(screen.getCursorScreenPoint(), target.getBounds());
      if (now === over) return;
      over = now;
      target.webContents.send('companion:pointer', over);
    }, POINTER_MS);
    return () => clearInterval(timer);
  }

  const state = () => ({ opacity: remembered.opacity, mini: isMini(win ? win.getBounds() : (remembered.place ?? remembered.full)) });

  function open() {
    if (win) {
      win.show();
      win.focus();
      return;
    }
    const opened = createWindow(placeOnScreen(remembered, screen.getAllDisplays(), screen.getPrimaryDisplay()));
    win = opened;
    // El nivel más alto: también encima de un juego en pantalla completa sin bordes.
    opened.setAlwaysOnTop(true, 'screen-saver');
    opened.setOpacity(remembered.opacity);
    const stopPointer = watchPointer(opened);
    opened.on('moved', noteAndSave);
    opened.on('resized', noteAndSave);
    opened.on('close', () => {
      note();
      clearTimeout(saving);
      saveCompanion(file, remembered);
    });
    opened.on('closed', () => {
      stopPointer();
      if (win === opened) win = null;
    });
    opened.webContents.on('render-process-gone', (_event, { reason }) => {
      if (reason === 'clean-exit' || opened.isDestroyed()) return;
      console.error(`[atlas] La ventana compañera se cayó (${reason}).`);
      opened.destroy(); // se abre otra vez desde el mapa
    });
  }

  return {
    open,
    state,
    get window() {
      return win;
    },

    close() {
      win?.close();
    },

    /** @param {{ opacity?: number, mini?: boolean }} [patch] */
    update({ opacity, mini } = {}) {
      if (opacity !== undefined) {
        remembered = { ...remembered, opacity: cleanOpacity(opacity) };
        win?.setOpacity(remembered.opacity);
      }
      if (win && typeof mini === 'boolean' && mini !== state().mini) {
        const place = win.getBounds();
        note();
        win.setBounds(resizeInPlace(place, mini ? COMPANION_SIZE.mini : remembered.full, areaOf(place)));
      }
      noteAndSave();
      return state();
    },
  };
}
