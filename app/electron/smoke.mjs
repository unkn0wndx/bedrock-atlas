// Prueba de humo (--smoke): abre la app de verdad, oculta y con datos temporales, y revisa lo que un
// error dejaría inservible. La corren `npm run smoke`, CI y, con la app ya empaquetada, release.yml.
//
//   1. Sin mundos: window.atlas responde, cada pantalla se dibuja y el motor compila en la ventana.
//   2. Con un mundo: el mapa se dibuja (biomas y estructuras), se marca una como encontrada y queda
//      guardada, y las pantallas se vuelven a recorrer. Al esconder el panel de al lado, el mapa se
//      redibuja en el mismo cuadro: si no, se ve un parpadeo.
//   3. Ctrl + y Ctrl 0 cambian el tamaño de la app.
//   4. La ventana compañera se abre encima de las demás, se dibuja sin cargar el motor y se cierra.
//
// Cualquier error de consola la hace fallar. Busca las cosas por sus atributos (data-screen, data-pin,
// data-status) y no por su texto, que cambia con el idioma del sistema.
//
// smokeScreens(), smokeMap() y smokeCompanion() corren dentro de la página: se mandan con toString(), así que solo usan
// lo que reciben.

/** Un mundo con el spawn entre varios biomas y estructuras cerca. La generación es una que nunca se quita. */
const SMOKE_WORLD = { name: 'Mundo de prueba', seed: '4242', platform: 'otro', gameVersion: '1.21.60', genVersion: '1.21.60' }; // i18n: no se ve

/**
 * @param {import('electron').BrowserWindow} win
 * @param {string} url
 * @param {{ wasmUrl: string|null, companionWindow: () => import('electron').BrowserWindow|null }} options
 * @returns {Promise<{ ok: boolean, [detail: string]: unknown }>}
 */
export async function runSmokeChecks(win, url, { wasmUrl, companionWindow }) {
  const contents = win.webContents;
  const consoleErrors = [];
  const listen = (from) => {
    from.on('console-message', (details) => {
      if (details.level === 'error') consoleErrors.push(String(details.message));
    });
    from.on('preload-error', (_event, _path, err) => consoleErrors.push(`preload: ${err?.message ?? err}`));
  };
  listen(contents);
  const inPage = (fn, options) => contents.executeJavaScript(`(${fn.toString()})(${JSON.stringify(options)})`, true);

  const result = { ok: false, consoleErrors };
  try {
    await win.loadURL(url);
    const empty = await inPage(smokeScreens, { wasmUrl });
    Object.assign(result, empty);
    if (!empty.hasAtlas || !empty.info?.version || !empty.shell || empty.engineWasm === false || !screensOk(empty.screens)) return result;

    await inPage((world) => window.atlas.worlds.add(world), SMOKE_WORLD);
    await win.loadURL(url); // con un mundo, la app abre en el mapa
    result.map = await inPage(smokeMap);
    const { screens } = await inPage(smokeScreens, {});
    result.screensWithWorld = screens;
    result.zoom = await smokeZoom(contents);
    result.companion = await smokeCompanion(contents, companionWindow, listen);

    const { tiles, resize, structure, mark } = result.map;
    result.ok = tiles && resize?.ok && !!structure && mark?.status === 'found' && screensOk(screens) && result.zoom.ok && result.companion.ok && consoleErrors.length === 0;
  } catch (err) {
    result.error = err?.message || String(err);
  }
  return result;
}

const screensOk = (screens) => screens.length >= 4 && screens.every((s) => s.ok);

/** Las teclas pasan por before-input-event, igual que las de verdad. */
async function smokeZoom(contents) {
  const press = async (keyCode) => {
    contents.sendInputEvent({ type: 'keyDown', keyCode, modifiers: ['control'] });
    contents.sendInputEvent({ type: 'keyUp', keyCode, modifiers: ['control'] });
    await new Promise((done) => setTimeout(done, 200));
    return Math.round(contents.getZoomFactor() * 100) / 100;
  };
  const bigger = await press('=');
  const back = await press('0');
  return { bigger, back, ok: bigger === 1.1 && back === 1 };
}

/** La abre como el botón del mapa y espera a que se dibuje. */
async function smokeCompanion(contents, companionWindow, listen) {
  await contents.executeJavaScript('window.atlas.companion.open()', true);
  const win = companionWindow();
  if (!win) return { ok: false, opened: false };
  listen(win.webContents);
  const page = await win.webContents.executeJavaScript(`(${smokeCompanionPage.toString()})()`, true);
  const onTop = win.isAlwaysOnTop();
  await contents.executeJavaScript('window.atlas.companion.close()', true);
  for (let i = 0; i < 40 && companionWindow(); i++) await new Promise((done) => setTimeout(done, 50));
  const closed = !companionWindow();
  return { ...page, onTop, closed, ok: page.drawn && !page.engine && onTop && closed };
}

/** Dentro de la ventana compañera. */
async function smokeCompanionPage() {
  const t0 = Date.now();
  const drawn = () => !!document.querySelector('[data-companion] canvas');
  while (!drawn() && Date.now() - t0 < 10_000) await new Promise((done) => setTimeout(done, 50));
  return { drawn: drawn(), engine: performance.getEntriesByType('resource').some((r) => r.name.endsWith('.wasm')) };
}

/** Dentro de la página: recorre las pantallas por la barra de navegación. */
async function smokeScreens({ wasmUrl }) {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (fn, ms = 10_000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = fn();
      if (v) return v;
      await wait(50);
    }
    return null;
  };
  const atlas = window.atlas;
  if (!atlas) return { hasAtlas: false, info: null, shell: false, screens: [] };
  const methods = Object.entries(atlas).flatMap(([ns, group]) => Object.keys(group).map((fn) => `${ns}.${fn}`));
  const info = await atlas.app.info();

  const nav = await until(() => document.querySelector('nav [data-screen]')?.closest('nav'));
  const screens = [];
  if (nav) {
    for (const button of nav.querySelectorAll('[data-screen]')) {
      button.click();
      await until(() => button.getAttribute('aria-current') === 'page', 3000);
      await wait(300);
      const main = document.querySelector('main');
      screens.push({
        screen: button.dataset.screen,
        ok: !!main && main.textContent.trim().length > 0 && !main.querySelector('[data-screen-error]'),
        title: main?.querySelector('h1')?.textContent?.trim() ?? null,
      });
    }
  }
  // El motor en la ventana: el .wasm llega por app:// con su tipo y compila (null si no hay .wasm).
  let engineWasm = null;
  if (wasmUrl) {
    try {
      const module = await WebAssembly.compileStreaming(fetch(wasmUrl));
      engineWasm = WebAssembly.Module.exports(module).length > 0;
    } catch {
      engineWasm = false;
    }
  }
  return { hasAtlas: true, methods: methods.length, info, shell: !!nav, screens, engineWasm };
}

/** Dentro de la página, con el mapa abierto: espera los biomas y una estructura, y la marca. */
async function smokeMap() {
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const until = async (fn, ms, every = 100) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const v = await fn();
      if (v) return v;
      await wait(every);
    }
    return null;
  };

  /** ¿Se ven biomas? Sin cuadros, el lienzo es casi todo del color del fondo (más las líneas de la cuadrícula). */
  const painted = () => {
    const canvas = document.querySelector('canvas.map-canvas');
    if (!canvas?.width || !canvas.height) return false;
    const small = document.createElement('canvas');
    small.width = small.height = 100;
    const ctx = small.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(canvas, 0, 0, 100, 100);
    const colors = new Uint32Array(ctx.getImageData(0, 0, 100, 100).data.buffer);
    const count = new Map();
    for (const color of colors) count.set(color, (count.get(color) ?? 0) + 1);
    return Math.max(...count.values()) < colors.length * 0.8;
  };
  const tiles = !!(await until(painted, 20_000));

  // Lo que mide el lienzo justo antes de pintarse, al cambiar el ancho del mapa (MapView.jsx).
  const section = document.querySelector('.map-section');
  const canvas = section?.querySelector('canvas.map-canvas');
  const toggle = document.querySelector('[data-spot="map-panel"]');
  const sizes = [];
  const observer = new ResizeObserver(() => sizes.push({ map: Math.round(section.getBoundingClientRect().width * devicePixelRatio), canvas: canvas.width }));
  if (section && toggle) {
    observer.observe(section);
    for (const times of [2, 3]) {
      await until(() => sizes.length >= times - 1, 5000);
      toggle.click(); // lo esconde y lo vuelve a mostrar
      await until(() => sizes.length >= times, 5000);
    }
    observer.disconnect();
  }
  const resize = { sizes, ok: sizes.length >= 3 && sizes.every((s) => Math.abs(s.map - s.canvas) <= 1) };

  // Con muchas a la vista, las estructuras van en un lienzo o en grupos: se acerca hasta tener una como botón.
  let clicks = 0;
  const pin = await until(
    () => {
      const one = document.querySelector('button[data-pin^="s|"][aria-pressed]');
      if (one) return one;
      const closer = document.querySelector('button[data-pin^="s|"]') ?? document.querySelector('button[data-spot="zoom"]');
      if (closer && clicks++ < 12) closer.click();
      return null;
    },
    20_000,
    1000,
  );
  if (!pin) return { tiles, resize, structure: null, mark: null };
  const structure = { id: pin.dataset.pin, x: Number(pin.dataset.x), z: Number(pin.dataset.z) };
  pin.click();
  const found = await until(() => document.querySelector('button[data-status="found"]:not(:disabled)'), 5000);
  found?.click();
  const [world] = await window.atlas.worlds.list();
  const mark = await until(async () => (await window.atlas.marks.list(world.id, 'overworld')).find((m) => m.predX === structure.x && m.predZ === structure.z), 5000);
  return { tiles, resize, structure, mark: mark && { type: mark.type, status: mark.status, genVersion: mark.genVersion } };
}
