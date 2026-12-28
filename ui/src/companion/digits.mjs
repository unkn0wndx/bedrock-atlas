// i18n: archivo sin textos
// Las cifras de la ventana compañera, en pixeles y dibujadas aquí: de 5×7, todas del mismo ancho para que
// no bailen al cambiar. PixelNumber.jsx las pinta; el número de verdad va al lado para el lector de pantalla.

/** Lo que mide de alto una cifra. La coma baja un renglón más. */
export const DIGIT_ROWS = 7;
/** Espacio entre una cifra y otra. */
const GAP = 1;

const SHAPES = {
  0: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '#####'],
  2: ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  3: ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  4: ['...##', '..#.#', '.#..#', '#...#', '#####', '....#', '....#'],
  5: ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  6: ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.'],
  7: ['#####', '....#', '....#', '...#.', '..#..', '..#..', '..#..'],
  8: ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  9: ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..'],
  '-': ['....', '....', '....', '####', '....', '....', '....'],
  ',': ['..', '..', '..', '..', '..', '.#', '.#', '#.'],
  '.': ['.', '.', '.', '.', '.', '.', '#'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
};

/** Los espacios de miles del francés y el menos tipográfico son otros caracteres. */
const shapeOf = (c) => SHAPES[/\s/.test(c) ? ' ' : c === '\u2212' ? '-' : c] ?? null;

/**
 * Los pixeles de un número, en corridas horizontales.
 * @param {string} text  ya con el formato del idioma; lo que no está dibujado se salta
 * @returns {{ width: number, height: number, runs: { x: number, y: number, w: number }[] }}
 */
export function digitRuns(text) {
  const runs = [];
  let x = 0;
  for (const c of String(text)) {
    const shape = shapeOf(c);
    if (!shape) continue;
    shape.forEach((row, y) => {
      for (const run of row.matchAll(/#+/g)) runs.push({ x: x + run.index, y, w: run[0].length });
    });
    x += shape[0].length + GAP;
  }
  return { width: Math.max(0, x - GAP), height: Math.max(DIGIT_ROWS, ...runs.map((run) => run.y + 1)), runs };
}

/**
 * De cuánto puede ser cada cuadrito para que el número quepa. Múltiplos de un pixel de la pantalla: si
 * no, unos cuadritos saldrían más anchos que otros.
 * @param {string} text
 * @param {number} space   ancho que hay, en px de CSS
 * @param {number} most    lo más grande que se quiere
 * @param {number} [dpr]   devicePixelRatio
 */
export function fitCell(text, space, most, dpr = 1) {
  const { width } = digitRuns(text);
  // Uno más, por la sombra.
  const fits = Math.floor((space * dpr) / (width + 1));
  return Math.max(1, Math.min(Math.floor(most * dpr), fits)) / dpr;
}
