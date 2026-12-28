import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { companionLayout } from '../../core/api/contract.mjs';
import { COMPANION_FILE, COMPANION_SIZE, companionUrl, createCompanion, isOver, placeOnScreen, readCompanion, resizeInPlace, saveCompanion } from './companion.mjs';

const dir = mkdtempSync(join(tmpdir(), 'atlas-companion-'));
after(() => rmSync(dir, { recursive: true, force: true }));
let files = 0;
const newFile = () => join(dir, `${files++}-${COMPANION_FILE}`);

const display = (x, y, width, height) => ({ bounds: { x, y, width, height }, workArea: { x, y, width, height: height - 48 } });
const MAIN = display(0, 0, 1920, 1080);
const LEFT = display(-1280, 0, 1280, 1024);
const { start, mini } = COMPANION_SIZE;

/** Lo que se usa de una ventana de Electron. */
class FakeWindow extends EventEmitter {
  webContents = Object.assign(new EventEmitter(), { sent: [], send: (...args) => void this.webContents.sent.push(args) });
  calls = [];
  gone = false;
  constructor(place) {
    super();
    this.place = place;
  }
  getBounds = () => ({ ...this.place });
  setBounds = (place) => {
    this.place = place;
    this.emit('resized');
  };
  isDestroyed = () => this.gone;
  isVisible = () => true;
  show = () => this.calls.push('show');
  focus = () => this.calls.push('focus');
  setOpacity = (value) => (this.opacity = value);
  setAlwaysOnTop = (...args) => (this.top = args);
  close = () => {
    this.emit('close');
    this.destroy();
  };
  destroy = () => {
    this.gone = true;
    this.emit('closed');
  };
}

function setup(file = newFile(), displays = [MAIN]) {
  const windows = [];
  const pointer = { x: 0, y: 1000 };
  const companion = createCompanion({
    file,
    createWindow: (place) => {
      windows.push(new FakeWindow(place));
      return /** @type {any} */ (windows.at(-1));
    },
    screen: /** @type {any} */ ({ getAllDisplays: () => displays, getPrimaryDisplay: () => displays[0], getDisplayMatching: () => displays[0], getCursorScreenPoint: () => pointer }),
  });
  return { companion, windows, file, pointer };
}

test('la primera vez va arriba a la derecha de la pantalla principal', () => {
  const place = placeOnScreen(readCompanion(newFile()), [LEFT, MAIN], MAIN);
  assert.deepEqual(place, { x: 1920 - start.width - 24, y: 24, ...start });
});

test('regresa a donde estaba, y a una pantalla que se vea si su monitor ya no está', () => {
  const full = { ...start };
  const place = { x: -900, y: 300, width: 300, height: 360 };
  assert.deepEqual(placeOnScreen({ place, full, opacity: 1 }, [MAIN, LEFT], MAIN), place);
  assert.deepEqual(placeOnScreen({ place, full, opacity: 1 }, [MAIN], MAIN), { x: 1920 - 300 - 24, y: 24, width: 300, height: 360 }, 'conserva su tamaño');
  const low = { x: 1800, y: 900, width: 300, height: 360 };
  assert.deepEqual(placeOnScreen({ place: low, full, opacity: 1 }, [MAIN], MAIN), { ...low, x: 1620, y: 720 }, 'si se salía, entra completa');
  const corner = { x: 1900, y: 1070, width: 300, height: 360 };
  assert.equal(placeOnScreen({ place: corner, full, opacity: 1 }, [MAIN], MAIN).y, 24, 'una orillita no cuenta como verse');
});

test('al cambiar de tamaño se queda en su esquina', () => {
  const area = MAIN.bounds;
  assert.deepEqual(resizeInPlace({ x: 1500, y: 40, width: 360, height: 420 }, mini, area), { x: 1860 - mini.width, y: 40, ...mini });
  assert.deepEqual(resizeInPlace({ x: 20, y: 600, width: 360, height: 420 }, mini, area), { x: 20, y: 1020 - mini.height, ...mini });
  assert.deepEqual(resizeInPlace({ x: 0, y: 1000, width: 260, height: 80 }, start, area), { x: 0, y: 1080 - start.height, ...start }, 'nunca se sale');
});

test('lo dañado no estorba, y lo que se pasa de los límites se corrige', () => {
  const file = newFile();
  for (const bad of ['', '{', 'null', '[]', '{"place":{"x":"1"},"opacity":"x","full":3}']) {
    writeFileSync(file, bad);
    assert.deepEqual(readCompanion(file), { place: null, full: start, opacity: 1 }, bad);
  }
  saveCompanion(file, { place: { x: 1, y: 2, width: 9000, height: 10 }, full: { width: 300, height: 100 }, opacity: 0.01 });
  assert.deepEqual(readCompanion(file), { place: { x: 1, y: 2, width: COMPANION_SIZE.max.width, height: COMPANION_SIZE.min.height }, full: start, opacity: 0.4 });
  assert.deepEqual(readdirSync(dir).filter((f) => f.endsWith('.tmp')), []);
});

test('el tamaño chico y el normal caen cada uno de su lado', () => {
  assert.deepEqual([mini, COMPANION_SIZE.min, start, COMPANION_SIZE.max].map(companionLayout), ['mini', 'mini', 'full', 'full']);
  assert.equal(companionLayout({ width: 300, height: 300 }), 'compact');
  assert.equal(companionLayout({ width: 250, height: 300 }), 'mini', 'angosta, la brújula a un lado no cabe');
});

test('solo hay una: abrirla otra vez la trae al frente', () => {
  const { companion, windows } = setup();
  companion.open();
  companion.open();
  assert.equal(windows.length, 1);
  assert.deepEqual(windows[0].calls, ['show', 'focus']);
  assert.deepEqual(windows[0].top, [true, 'screen-saver'], 'también encima de un juego sin bordes');
  companion.close();
  assert.equal(companion.window, null);
  companion.open();
  assert.equal(windows.length, 2);
  companion.close();
  companion.close(); // ya no está: no pasa nada
});

test('se hace chica y vuelve a como estaba, y todo se recuerda', () => {
  const { companion, windows, file } = setup();
  assert.deepEqual(companion.state(), { opacity: 1, mini: false });
  companion.open();
  const [win] = windows;
  win.setBounds({ x: 100, y: 100, width: 400, height: 500 });
  assert.deepEqual(companion.update({ mini: true }), { opacity: 1, mini: true });
  assert.deepEqual(win.getBounds(), { x: 100, y: 100, ...mini });
  assert.deepEqual(companion.update({ opacity: 0.7 }), { opacity: 0.7, mini: true });
  assert.equal(win.opacity, 0.7);
  companion.close();

  const again = setup(file);
  assert.deepEqual(again.companion.state(), { opacity: 0.7, mini: true });
  again.companion.open();
  assert.deepEqual(again.windows[0].getBounds(), { x: 100, y: 100, ...mini });
  assert.equal(again.windows[0].opacity, 0.7);
  again.companion.update({ mini: false });
  assert.deepEqual(again.windows[0].getBounds(), { x: 100, y: 100, width: 400, height: 500 });
  again.companion.close();
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).full.width, 400);
});

test('la página sabe cuándo el puntero está encima', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'setTimeout'] });
  const { companion, windows, pointer } = setup();
  companion.open();
  const { x, y } = windows[0].getBounds();
  t.mock.timers.tick(500);
  Object.assign(pointer, { x: x + 5, y: y + 5 });
  t.mock.timers.tick(500);
  Object.assign(pointer, { x: 0, y: 0 });
  t.mock.timers.tick(500);
  assert.deepEqual(windows[0].webContents.sent, [['companion:pointer', true], ['companion:pointer', false]]);
  assert.equal(isOver({ x: 10, y: 10 }, { x: 0, y: 0, width: 10, height: 20 }), false);
  companion.close();
});

test('si se cae, se cierra y se puede abrir otra vez', () => {
  const { companion, windows } = setup();
  companion.open();
  const { error } = console;
  console.error = () => {};
  windows[0].webContents.emit('render-process-gone', {}, { reason: 'crashed' });
  console.error = error;
  assert.equal(companion.window, null);
});

test('la dirección lleva la marca y conserva lo demás', () => {
  assert.equal(companionUrl('app://atlas/index.html'), 'app://atlas/index.html?ventana=companera');
  assert.equal(companionUrl('http://localhost:5173/?ejemplo=jugando'), 'http://localhost:5173/?ejemplo=jugando&ventana=companera');
});
