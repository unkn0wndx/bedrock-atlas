// i18n: archivo sin textos
// La brújula de la ventana compañera: un aro de hierro con las letras grabadas y una aguja de dos caras.
// La aguja se dibuja otra vez en cada ángulo, pixel por pixel, como los cuadros de la brújula del juego: girar
// la imagen rompería la cuadrícula. El dibujo es propio. Funciones puras (compass-art.test.mjs).

import { blend, createPixels, dither, dot, noise, rgb, shade } from './canvas-art.mjs';

/** Pixeles por lado. */
export const COMPASS_GRID = 56;
const CENTER = (COMPASS_GRID - 1) / 2;
const R = { out: 28, rim: 26.9, face: 18.6, tip: 16.6, tail: 10.5, half: 3.4 };

const INK = rgb('#0B0F0D');
const IRON = rgb('#A9B0AD');
const NORTH = rgb('#C7362A');
const ENGRAVED = rgb('#2B312E');
const NEEDLE = { tip: [rgb('#FF6A52'), rgb('#B92D22')], tail: [rgb('#E6ECE8'), rgb('#8D9994')] };
const RESTING = { tip: [rgb('#AEB9B3'), rgb('#6D7973')], tail: [rgb('#8D9994'), rgb('#59645E')] };
const GOLD = [rgb('#FFE08A'), rgb('#E0A92E')];

/** La carátula, por dimensión: de la sombra a la luz. */
const FACES = {
  overworld: [rgb('#0F2320'), rgb('#1B3D35'), rgb('#2A5A4B')],
  nether: [rgb('#260B09'), rgb('#4A1510'), rgb('#6E2417')],
  end: [rgb('#15112A'), rgb('#292148'), rgb('#40356B')],
};
const ARRIVED = [rgb('#4A3410'), rgb('#8A6118'), rgb('#D39A2C')];

/** Las letras de los puntos cardinales en los idiomas de la app. */
const LETTERS = {
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '####.'],
  E: ['####', '#...', '###.', '#...', '####'],
  O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'],
  L: ['#...', '#...', '#...', '#...', '####'],
};
export const hasLetter = (letter) => Object.hasOwn(LETTERS, letter);

/** El aro, la carátula y las letras. Casi nunca cambia: PixelCanvas.jsx la guarda. */
export function paintDial({ dim, letters, arrived = false }) {
  const pixels = createPixels(COMPASS_GRID, COMPASS_GRID);
  const face = arrived ? ARRIVED : (FACES[dim] ?? FACES.overworld);
  for (let y = 0; y < COMPASS_GRID; y++) {
    for (let x = 0; x < COMPASS_GRID; x++) {
      const dx = x - CENTER;
      const dy = y - CENTER;
      const r = Math.hypot(dx, dy);
      if (r > R.out) continue;
      if (r > R.rim) dot(pixels, x, y, INK);
      else if (r > R.face) {
        // Hierro: la luz llega de arriba a la izquierda; el filo de adentro queda al revés, como un bisel.
        const light = (-dx - dy) / (r * Math.SQRT2);
        const edge = r > R.rim - 1.4 ? 0.34 : r < R.face + 1.2 ? -0.38 : 0.1;
        dot(pixels, x, y, shade(IRON, 0.92 + light * edge + (noise(x, y, 7) - 0.5) * 0.1));
      } else if (r > R.face - 1) dot(pixels, x, y, INK);
      else {
        const lit = 0.5 + (-dx - dy) / (R.face * 3.2) - r / (R.face * 6);
        const at = Math.max(0, Math.min(0.999, lit)) * (face.length - 1);
        const i = Math.floor(at);
        dot(pixels, x, y, at - i > dither(x, y) ? face[i + 1] : face[i]);
      }
    }
  }
  // Marcas en la carátula: grandes en los puntos cardinales, chicas en los de en medio.
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    const long = k % 4 === 0 ? 3 : k % 2 === 0 ? 2 : 1;
    for (let n = 0; n < long; n++) {
      const r = R.face - 2.2 - n;
      dot(pixels, Math.round(CENTER + Math.sin(a) * r), Math.round(CENTER - Math.cos(a) * r), rgb('#FFFFFF'), k % 2 ? 0.25 : 0.5);
    }
  }
  const middle = (R.rim + R.face) / 2;
  [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach(([sx, sy], i) => {
    const shape = LETTERS[letters[i]];
    if (!shape) return;
    const left = Math.round(CENTER + sx * middle - (shape[0].length - 1) / 2);
    const top = Math.round(CENTER + sy * middle - 2);
    shape.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== '#') continue;
        dot(pixels, left + x, top + y + 1, rgb('#FFFFFF'), 0.35); // el filo de abajo de lo grabado
      }
    });
    shape.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === '#') dot(pixels, left + x, top + y, i === 0 ? NORTH : ENGRAVED);
    });
  });
  return pixels;
}

/**
 * La aguja encima de la carátula.
 * @param {import('./canvas-art.mjs').Pixels} pixels
 * @param {number} degrees  0 es el norte, en el sentido del reloj
 * @param {{ resting?: boolean }} [options]  resting: gris, sin destino
 */
export function paintNeedle(pixels, degrees, { resting = false } = {}) {
  const colors = resting ? RESTING : NEEDLE;
  const a = (degrees * Math.PI) / 180;
  const [ux, uy] = [Math.sin(a), -Math.cos(a)];
  /** Qué tan adentro de la aguja está un punto (más de 0) y de qué lado. */
  const inNeedle = (x, y) => {
    const along = x * ux + y * uy;
    const side = -x * uy + y * ux;
    const reach = along >= 0 ? R.tip : R.tail;
    return { along, side, depth: R.half * (1 - Math.abs(along) / reach) + 0.35 - Math.abs(side) };
  };
  const reach = Math.ceil(R.tip) + 2;
  for (const pass of ['shadow', 'outline', 'fill']) {
    for (let y = -reach; y <= reach; y++) {
      for (let x = -reach; x <= reach; x++) {
        // El centro de la brújula cae entre cuatro pixeles.
        const px = x + 0.5;
        const py = y + 0.5;
        const at = [Math.round(CENTER + px), Math.round(CENTER + py)];
        if (pass === 'shadow') {
          if (inNeedle(px - 1.4, py - 1.8).depth > 0 && Math.hypot(px, py) < R.face - 1) dot(pixels, at[0], at[1], INK, 0.45);
          continue;
        }
        const { along, side, depth } = inNeedle(px, py);
        if (pass === 'outline') {
          if (depth > -1 && Math.abs(along) < (along >= 0 ? R.tip : R.tail) + 0.8) dot(pixels, at[0], at[1], INK);
        } else if (depth > 0) dot(pixels, at[0], at[1], (along >= 0 ? colors.tip : colors.tail)[side < 0 ? 0 : 1]);
      }
    }
  }
  // El eje.
  for (let y = -3; y < 3; y++) {
    for (let x = -3; x < 3; x++) {
      const r = Math.hypot(x + 0.5, y + 0.5);
      if (r > 3.1) continue;
      dot(pixels, Math.round(CENTER + x + 0.5), Math.round(CENTER + y + 0.5), r > 2.2 ? INK : x + y < -1 ? GOLD[0] : resting ? blend(GOLD[1], IRON, 0.5) : GOLD[1]);
    }
  }
  return pixels;
}
