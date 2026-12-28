// Pruebas de las capacidades por plataforma.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CAPABILITY_KEYS, DESKTOP_CAPABILITIES, MOBILE_CAPABILITIES, WEB_CAPABILITIES, capabilitiesOf, platformOf } from './capabilities.mjs';

test('sin capacidades en app.info es el escritorio y puede todo, menos abrir la cámara', () => {
  for (const info of [undefined, null, {}, { version: '0.1.0' }]) {
    assert.deepEqual(capabilitiesOf(info), DESKTOP_CAPABILITIES);
    assert.equal(platformOf(info), 'desktop');
  }
  assert.deepEqual(CAPABILITY_KEYS.filter((key) => !DESKTOP_CAPABILITIES[key]), ['camera']);
});

test('el teléfono no tiene lo de la PC', () => {
  const info = { platform: 'android', capabilities: MOBILE_CAPABILITIES };
  assert.equal(platformOf(info), 'android');
  assert.deepEqual(capabilitiesOf(info), MOBILE_CAPABILITIES);
  assert.deepEqual(CAPABILITY_KEYS.filter((key) => MOBILE_CAPABILITIES[key]), ['updates', 'sync', 'camera']);
  assert.equal(MOBILE_CAPABILITIES.companion, false, 'la ventana compañera es de la PC');
});

test('la web solo tiene archivos y actualizaciones', () => {
  const info = { platform: 'web', capabilities: WEB_CAPABILITIES };
  assert.equal(platformOf(info), 'web');
  assert.deepEqual(capabilitiesOf(info), WEB_CAPABILITIES);
  assert.deepEqual(CAPABILITY_KEYS.filter((key) => WEB_CAPABILITIES[key]).sort(), ['updates', 'worldFiles']);
});

test('una llave que falta o no es true cuenta como false, y las desconocidas se ignoran', () => {
  const caps = capabilitiesOf({ capabilities: { backups: true, updates: 'sí', nueva: true } });
  assert.deepEqual(Object.keys(caps), [...CAPABILITY_KEYS]);
  assert.equal(caps.backups, true);
  assert.equal(caps.updates, false);
  assert.equal(caps.localWorlds, false);
  assert.equal('nueva' in caps, false);
});

test('una plataforma desconocida se trata como escritorio', () => {
  assert.equal(platformOf({ platform: 'ios' }), 'desktop');
});
