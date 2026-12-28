import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LANGUAGE_IDS } from '../../../core/i18n/languages.mjs';
import { t, useLanguage } from '../../../core/i18n/index.mjs';
import { COMPASS_GRID, hasLetter, paintDial, paintNeedle } from './compass-art.mjs';

const dial = () => paintDial({ dim: 'overworld', letters: 'NESO' });
const needle = (degrees, options) => paintNeedle(dial(), degrees, options);
const same = (a, b) => Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;

/** Cuántos pixeles rojos (la punta de la aguja) hay en cada mitad de la carátula, sin contar el aro ni el eje. */
function redSide(pixels) {
  const c = COMPASS_GRID / 2;
  const count = { up: 0, down: 0, left: 0, right: 0 };
  for (let y = 0; y < COMPASS_GRID; y++) {
    for (let x = 0; x < COMPASS_GRID; x++) {
      const i = (y * COMPASS_GRID + x) * 4;
      const [r, g, b] = pixels.data.slice(i, i + 3);
      const [dx, dy] = [x + 0.5 - c, y + 0.5 - c];
      if (Math.hypot(dx, dy) > 17 || !(r > 150 && g < 130 && b < 110)) continue;
      if (Math.abs(dy) > 4) count[dy < 0 ? 'up' : 'down']++;
      if (Math.abs(dx) > 4) count[dx < 0 ? 'left' : 'right']++;
    }
  }
  return count;
}

test('la punta roja apunta al rumbo, con el norte arriba', () => {
  for (const [degrees, side] of [[0, 'up'], [90, 'right'], [180, 'down'], [270, 'left']]) {
    const { [side]: there, ...others } = redSide(needle(degrees));
    assert.ok(there > 10, `${degrees}°: se ve de ese lado`);
    assert.ok(Object.values(others).every((n) => n < there / 4), `${degrees}°: ${side} ${there}, ${JSON.stringify(others)}`);
  }
});

test('gira de a poco y siempre se dibuja igual', () => {
  assert.ok(same(needle(40), needle(40)));
  assert.ok(same(needle(40), needle(400)), 'una vuelta de más no cambia nada');
  assert.ok(!same(needle(40), needle(46)), 'seis grados ya se notan');
});

test('sin destino, la aguja descansa en gris', () => {
  assert.equal(redSide(needle(0, { resting: true })).up, 0);
});

test('cada dimensión tiene su carátula, y al llegar cambia', () => {
  const dials = ['overworld', 'nether', 'end'].map((dim) => paintDial({ dim, letters: 'NESO' }));
  dials.push(paintDial({ dim: 'overworld', letters: 'NESO', arrived: true }));
  for (const [i, a] of dials.entries()) for (const b of dials.slice(i + 1)) assert.ok(!same(a, b));
});

test('la brújula es redonda: las esquinas son transparentes y el centro no', () => {
  const { data } = dial();
  const alpha = (x, y) => data[(y * COMPASS_GRID + x) * 4 + 3];
  const last = COMPASS_GRID - 1;
  assert.deepEqual([alpha(0, 0), alpha(last, 0), alpha(0, last), alpha(last, last)], [0, 0, 0, 0]);
  assert.equal(alpha(last / 2 | 0, last / 2 | 0), 255);
});

test('están dibujadas las letras de los puntos cardinales de cada idioma', async () => {
  try {
    for (const language of LANGUAGE_IDS) {
      await useLanguage(language);
      for (const letter of [t('N||norte, en la brújula'), t('E||este, en la brújula'), t('S||sur, en la brújula'), t('O||oeste, en la brújula')]) {
        assert.ok(hasLetter(letter), `${language}: falta dibujar la "${letter}" en compass-art.mjs`);
      }
    }
  } finally {
    await useLanguage('es');
  }
});
