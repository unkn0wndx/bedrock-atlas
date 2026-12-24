import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ZOOM_FILE, ZOOM_STEPS, nextZoom, readZoom, saveZoom, zoomCommand } from './zoom.mjs';

const press = (key, code, extra = {}) => zoomCommand({ type: 'keyDown', key, code, control: true, shift: false, alt: false, meta: false, ...extra });

test('Ctrl +, Ctrl - y Ctrl 0 en varios teclados', () => {
  assert.equal(press('+', 'BracketRight'), 'in', 'español');
  assert.equal(press('+', 'Equal', { shift: true }), 'in', 'inglés, con Mayús');
  assert.equal(press('=', 'Equal'), 'in', 'inglés, sin Mayús');
  assert.equal(press('+', 'NumpadAdd'), 'in');
  assert.equal(press('-', 'Slash'), 'out', 'español');
  assert.equal(press('-', 'Digit6'), 'out', 'francés');
  assert.equal(press('-', 'NumpadSubtract'), 'out');
  assert.equal(press('0', 'Digit0'), 'reset');
  assert.equal(press('à', 'Digit0'), 'reset', 'francés');
  assert.equal(press('0', 'Numpad0'), 'reset');
});

test('las demás teclas siguen su camino', () => {
  assert.equal(press('+', 'Equal', { control: false }), null, 'sin Ctrl, + acerca el mapa');
  assert.equal(press('0', 'Digit0', { alt: true }), null, 'AltGr');
  assert.equal(press('+', 'NumpadAdd', { type: 'keyUp' }), null);
  assert.equal(press('c', 'KeyC'), null);
});

test('va de paso en paso y no se sale', () => {
  assert.equal(nextZoom(1, 'in'), 1.1);
  assert.equal(nextZoom(1, 'out'), 0.9);
  assert.equal(nextZoom(1.75, 'reset'), 1);
  assert.equal(nextZoom(ZOOM_STEPS.at(-1), 'in'), 2);
  assert.equal(nextZoom(ZOOM_STEPS[0], 'out'), 0.8);
});

test('se recuerda, y un archivo dañado no estorba', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-zoom-'));
  try {
    const file = join(dir, ZOOM_FILE);
    assert.equal(readZoom(file), 1);
    saveZoom(file, 1.25);
    assert.equal(readZoom(file), 1.25);
    assert.deepEqual(readdirSync(dir), [ZOOM_FILE]);
    for (const bad of ['', '{', 'null', '{"zoom":50}', '{"zoom":"2"}']) {
      writeFileSync(file, bad);
      assert.equal(readZoom(file), 1, bad);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
