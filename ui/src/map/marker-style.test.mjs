import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MARKER_CATEGORIES } from '../../../core/api/contract.mjs';
import { MARKER_ICONS } from './marker-icons.mjs';
import {
  CATEGORY_STYLE,
  MARKER_COLORS,
  PIN_BOX,
  colorLabel,
  initialChoice,
  luminance,
  markerColorHex,
  markerIconId,
  markerStyle,
  mixHex,
  stylePatch,
  tiltedIcon,
} from './marker-style.mjs';

test('la paleta tiene llaves únicas, cortas y colores hexadecimales', () => {
  const ids = new Set();
  for (const c of MARKER_COLORS()) {
    assert.match(c.hex, /^#[0-9A-F]{6}$/, c.id);
    assert.ok(c.id.length <= 32, 'cabe en la columna color (32 letras)');
    assert.ok(!ids.has(c.id), `"${c.id}" repetido`);
    ids.add(c.id);
    assert.ok(c.label, `"${c.id}" sin nombre`);
  }
  assert.ok(MARKER_COLORS().length >= 10 && MARKER_COLORS().length <= 14);
});

test('todos los colores se ven con el contorno oscuro del pin (ninguno casi negro)', () => {
  for (const c of MARKER_COLORS()) assert.ok(luminance(c.hex) > 0.12, `${c.id} es muy oscuro para el contorno`);
});

test('cada categoría tiene un color y un ícono por defecto que existen', () => {
  for (const cat of MARKER_CATEGORIES) {
    const s = CATEGORY_STYLE[cat];
    assert.ok(s, `falta "${cat}"`);
    assert.ok(MARKER_COLORS().some((c) => c.id === s.color), `${cat}: color "${s.color}"`);
    assert.ok(MARKER_ICONS()[s.icon], `${cat}: ícono "${s.icon}"`);
  }
});

test('el color elegido manda; lo vacío o desconocido cae en el de la categoría', () => {
  assert.equal(markerColorHex('blue', 'base'), '#4A9FF5');
  assert.equal(markerColorHex('#57d38c', 'base'), '#57D38C', 'acepta un hexadecimal que llegue de otro lado');
  assert.equal(markerColorHex(null, 'base'), '#F4B740');
  assert.equal(markerColorHex('turquesa-neon', 'farm'), '#F4B740', 'una llave de una versión más nueva');
  assert.equal(markerColorHex(42, 'farm'), '#F4B740');
  assert.equal(markerColorHex(null, 'categoria-nueva'), markerColorHex(null, 'other'));
});

test('el ícono elegido manda; lo vacío o desconocido cae en el de la categoría', () => {
  assert.equal(markerIconId('sword', 'base'), 'sword');
  assert.equal(markerIconId(null, 'base'), 'house');
  assert.equal(markerIconId(null, 'storage'), 'chest');
  assert.equal(markerIconId(null, 'portal'), 'portal');
  assert.equal(markerIconId(null, 'farm'), 'wheat');
  assert.equal(markerIconId('dragon', 'storage'), 'chest', 'un ícono de una versión más nueva');
  assert.equal(markerIconId('constructor', 'storage'), 'chest', 'no confunde propiedades de Object');
  assert.equal(markerIconId(undefined, undefined), 'flag');
});

test('markerStyle nunca falla y dice si usa lo de la categoría', () => {
  assert.deepEqual(markerStyle({ category: 'portal', color: 'purple', icon: 'gem' }), {
    color: '#B27CF0',
    face: mixHex('#B27CF0', '#0B0F0D', 0.22),
    icon: 'gem',
    autoColor: false,
    autoIcon: false,
  });
  const fallback = markerStyle({ category: 'base', color: 'nuevo', icon: 'nuevo' });
  assert.equal(fallback.icon, 'house');
  assert.equal(fallback.autoColor, true);
  assert.equal(fallback.autoIcon, true);
  assert.doesNotThrow(() => markerStyle(null));
  assert.doesNotThrow(() => markerStyle({}));
});

test('mixHex mezcla como color-mix()', () => {
  assert.equal(mixHex('#FFFFFF', '#000000', 0.5), '#808080');
  assert.equal(mixHex('#F4B740', '#0B0F0D', 1), '#F4B740');
  assert.equal(mixHex('#F4B740', '#0B0F0D', 0), '#0B0F0D');
});

test('el diálogo abre con lo conocido y lo desconocido como Automático', () => {
  assert.deepEqual(initialChoice({ color: 'red', icon: 'key' }), { color: 'red', icon: 'key' });
  assert.deepEqual(initialChoice({ color: 'nuevo', icon: 'nuevo' }), { color: null, icon: null });
  assert.deepEqual(initialChoice({}), { color: null, icon: null });
});

test('al editar solo se manda lo que cambió: un valor de una versión más nueva no se pierde', () => {
  const newer = { color: 'aurora', icon: 'dragon' };
  assert.deepEqual(stylePatch(newer, initialChoice(newer), false), {}, 'sin tocar nada no se manda');
  assert.deepEqual(stylePatch(newer, { color: 'blue', icon: null }, false), { color: 'blue' });
  assert.deepEqual(stylePatch({ color: 'red', icon: 'key' }, { color: null, icon: 'key' }, false), { color: null }, 'volver a Automático');
  assert.deepEqual(stylePatch({}, { color: null, icon: null }, true), { color: null, icon: null }, 'al crear se manda todo');
});

test('nombre del color', () => {
  assert.equal(colorLabel('green'), 'Verde');
  assert.equal(colorLabel('#123456'), 'Personalizado');
  assert.equal(colorLabel(null), 'Automático');
});

test('el ícono de un pin inclinado sigue a la cara, en pixeles enteros', () => {
  assert.deepEqual(tiltedIcon(), { x: PIN_BOX.iconX, y: PIN_BOX.iconY });
  const r = PIN_BOX.tipY - PIN_BOX.faceY;
  assert.deepEqual(tiltedIcon(90), { x: PIN_BOX.iconX + r, y: PIN_BOX.iconY + r });
  assert.deepEqual(tiltedIcon(-90), { x: PIN_BOX.iconX - r, y: PIN_BOX.iconY + r });
  const { x, y } = tiltedIcon(37);
  assert.ok(Number.isInteger(x) && Number.isInteger(y));
});
