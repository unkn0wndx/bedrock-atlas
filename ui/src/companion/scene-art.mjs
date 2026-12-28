// i18n: archivo sin textos
// El paisaje detrás de la brújula, según la dimensión: lomas de bloques con su sol o su luna, el mar de
// lava del Nether o las islas del End. Se corre cuando caminas, y donde está tu destino sube un rayo de luz como
// el de un faro, más ancho mientras más cerca. Dibujo propio, sin texturas. Funciones puras (scene-art.test.mjs).

import { blend, box, createPixels, dithered, dot, hills, noise, rgb, shade } from './canvas-art.mjs';

const all = (...list) => list.map(rgb);

const NIGHT = { sky: all('#070B1C', '#0E1633', '#1B2750', '#32406F'), far: '#1C2A4A', middle: '#16302F', grass: '#3E7A34', dirt: '#5B4128', stone: '#3A4448', leaves: '#235226', trunk: '#4A3420' };
const DAY = { sky: all('#4E94E8', '#79B4F5', '#A9D2FB', '#D6ECFF'), far: '#8FB4D6', middle: '#6E9F86', grass: '#6DB53D', dirt: '#8E6442', stone: '#8A9094', leaves: '#3F7F2F', trunk: '#6B4A2A' };
const NETHER = { sky: all('#170404', '#330A08', '#5E160C', '#98300F'), roof: '#3A0D0C', rock: '#5B1A17', lava: all('#FFD257', '#FF8A1E', '#D9480F'), glow: '#FFD98A', fort: '#23090C' };
const END = { sky: all('#08060F', '#0F0B1C', '#1A1430', '#271E45'), stone: '#D9DB9B', under: '#8D8F5C', pillar: '#171125', crystal: '#F3B4F0', far: '#4A4A3C' };

/** Lomas de escalones de `step` pixeles, como los bloques. */
const steps = (x, { wide, tall, seed, step }) => Math.round((hills(Math.floor(x / step) * step, wide, seed) * tall) / step) * step;

function sky(p, colors, horizon) {
  for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) dot(p, x, y, dithered(colors, y / horizon, x, y));
}

function stars(p, horizon, shift, color, many) {
  for (let y = 1; y < horizon - 4; y++) {
    for (let x = 0; x < p.width; x++) {
      const n = noise(x + shift, y, 91);
      if (n < many) dot(p, x, y, color, n < many / 3 ? 0.95 : 0.45);
    }
  }
}

/** El rayo hacia tu destino, del color de su marcador. `power`: de 0 a 1. */
function beam(p, { color, power }, floor) {
  const tint = rgb(color);
  const half = 1 + Math.round(power * 4);
  const middle = Math.round(p.width * 0.13); // a un lado: en medio va la brújula
  for (let y = 0; y < floor; y++) {
    for (let x = -half * 3; x < half * 3; x++) {
      const at = Math.abs(x + 0.5);
      const alpha = at < half * 0.5 ? 0.9 : at < half ? 0.55 : 0.2 * (1 - (at - half) / (half * 2));
      dot(p, middle + x, y, at < half * 0.5 ? blend(tint, [255, 255, 255], 0.65) : tint, alpha * (0.45 + power * 0.55));
    }
  }
}

function overworld(p, { light, shift, target }) {
  const c = light ? DAY : NIGHT;
  const { width, height } = p;
  const horizon = Math.round(height * 0.72);
  sky(p, c.sky, horizon);
  if (!light) stars(p, horizon, Math.round(shift * 0.05), rgb('#FFFFFF'), 0.016);

  // El sol y la luna son cuadrados.
  const [ox, oy] = [Math.round(width * 0.8), Math.round(height * 0.16)];
  const orb = light ? all('#FFF6C9', '#FFE27A') : all('#EEF2F6', '#C3CDD8');
  box(p, ox - 6, oy - 6, 12, 12, orb[1], 0.18);
  box(p, ox - 4, oy - 4, 8, 8, orb[1]);
  box(p, ox - 3, oy - 3, 6, 6, orb[0]);
  if (!light) for (const [x, y] of [[-2, -1], [1, 1], [0, -3], [2, -2]]) dot(p, ox + x, oy + y, orb[1]);

  // Nubes planas, de bloques.
  for (let i = -1; i < width / 34 + 1; i++) {
    const drift = Math.round(shift * 0.12);
    const n = Math.floor(drift / 34) + i;
    const x = i * 34 - (drift % 34) + Math.round(noise(n, 1, 5) * 12);
    const y = Math.round(height * (0.1 + noise(n, 2, 5) * 0.24));
    const w = 10 + Math.round(noise(n, 3, 5) * 12);
    box(p, x, y, w, 3, light ? rgb('#FFFFFF') : rgb('#6A7AA8'), light ? 0.85 : 0.28);
    box(p, x + 3, y - 2, w - 7, 2, light ? rgb('#FFFFFF') : rgb('#6A7AA8'), light ? 0.85 : 0.28);
  }

  // Montañas de lejos, con nieve en lo más alto.
  for (let x = 0; x < width; x++) {
    const tall = steps(x + Math.round(shift * 0.25), { wide: 26, tall: height * 0.4, seed: 3, step: 2 });
    for (let y = horizon - tall; y < horizon; y++) dot(p, x, y, tall > height * 0.27 && y < horizon - tall + 3 ? blend(rgb(c.far), [255, 255, 255], light ? 0.75 : 0.45) : rgb(c.far));
  }
  if (target) beam(p, target, horizon + 2);
  for (let x = 0; x < width; x++) {
    const tall = steps(x + Math.round(shift * 0.5), { wide: 18, tall: height * 0.2, seed: 11, step: 2 });
    for (let y = horizon - tall; y < height; y++) dot(p, x, y, shade(rgb(c.middle), 0.94 + noise(x + Math.round(shift * 0.5), y, 4) * 0.12));
  }

  // El suelo de cerca: pasto, tierra y piedra, y árboles encima.
  const near = Math.round(shift);
  const top = (x) => horizon + 4 - steps(x, { wide: 22, tall: 8, seed: 23, step: 4 }) / 2;
  for (let x = 0; x < width; x++) {
    const wx = x + near;
    const y0 = Math.round(top(wx));
    for (let y = y0; y < height; y++) {
      const deep = y - y0;
      const grain = 0.88 + noise(wx, y, 8) * 0.24;
      const edge = 2 + Math.floor(noise(wx, 0, 9) * 2);
      dot(p, x, y, shade(rgb(deep < edge ? c.grass : deep < 9 ? c.dirt : c.stone), deep === 0 ? 1.18 : grain));
    }
  }
  const every = 19;
  for (let i = -1; i < width / every + 2; i++) {
    const n = Math.floor(near / every) + i;
    if (noise(n, 0, 31) < 0.45) continue;
    const wx = n * every + Math.floor(noise(n, 1, 31) * 9);
    const x = wx - near;
    const y = Math.round(top(wx));
    const trunk = 4 + Math.floor(noise(n, 2, 31) * 3);
    box(p, x, y - trunk, 2, trunk, rgb(c.trunk));
    for (let ly = 0; ly < 6; ly++) {
      const wide = ly < 2 ? 2 : 4;
      for (let lx = -wide; lx < wide; lx++) dot(p, x + 1 + lx, y - trunk - 5 + ly, shade(rgb(c.leaves), (lx < 0 && ly < 3 ? 1.22 : 0.86) + noise(wx + lx, ly, 6) * 0.22));
    }
  }
}

function nether(p, { shift, target }) {
  const { width, height } = p;
  const sea = Math.round(height * 0.78);
  sky(p, NETHER.sky, sea);
  // Un puente de fortaleza a lo lejos.
  const far = Math.round(shift * 0.25);
  const deck = Math.round(height * 0.5);
  for (let x = 0; x < width; x++) {
    const m = (((x + far) % 22) + 22) % 22;
    box(p, x, deck, 1, 3, rgb(NETHER.fort));
    if (m < 5) box(p, x, deck + 3, 1, sea - deck, rgb(NETHER.fort));
    else if (m < 7 || m > 19) box(p, x, deck + 3, 1, 3, rgb(NETHER.fort));
    if (m % 4 < 2) dot(p, x, deck - 1, rgb(NETHER.fort));
  }
  if (target) beam(p, target, sea);
  // El mar de lava, con sus brillos.
  for (let y = sea; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const wave = noise(Math.floor((x + Math.round(shift * 0.7)) / 3), y, 14);
      dot(p, x, y, y === sea ? NETHER.lava[0] : wave > 0.82 ? NETHER.lava[0] : wave > 0.4 ? NETHER.lava[1] : NETHER.lava[2]);
    }
  }
  // El techo y el suelo de netherrack.
  for (let x = 0; x < width; x++) {
    const wx = x + Math.round(shift);
    const roof = 3 + steps(wx, { wide: 9, tall: height * 0.26, seed: 41, step: 2 });
    for (let y = 0; y < roof; y++) dot(p, x, y, shade(rgb(NETHER.roof), 0.8 + noise(wx, y, 2) * 0.5));
    const rock = steps(wx, { wide: 24, tall: 20, seed: 57, step: 2 }) - 7;
    for (let y = height - rock; y < height; y++) dot(p, x, y, shade(rgb(NETHER.rock), (y === height - rock ? 1.3 : 0.8) + noise(wx, y, 3) * 0.4));
  }
  // Piedra luminosa colgada del techo.
  const every = 27;
  for (let i = -1; i < width / every + 2; i++) {
    const n = Math.floor(shift / every) + i;
    const wx = n * every + Math.floor(noise(n, 1, 61) * 14);
    const y = 2 + steps(wx, { wide: 9, tall: height * 0.26, seed: 41, step: 2 });
    for (let gy = 0; gy < 4; gy++) for (let gx = -2; gx < 3; gx++) if (noise(wx + gx, gy, 62) > 0.12 * gy * Math.abs(gx)) dot(p, wx - Math.round(shift) + gx, y + gy, shade(rgb(NETHER.glow), 0.8 + noise(wx + gx, gy, 63) * 0.3));
  }
}

function theEnd(p, { shift, target }) {
  const { width, height } = p;
  const ground = Math.round(height * 0.76);
  sky(p, END.sky, height);
  stars(p, ground, Math.round(shift * 0.05), rgb('#B79AE8'), 0.03);
  // Islas de lejos.
  for (let x = 0; x < width; x++) {
    const h = hills(x + Math.round(shift * 0.25), 15, 71);
    if (h < 0.52) continue;
    const y0 = Math.round(height * 0.5 - (h - 0.52) * 6);
    for (let y = y0; y < y0 + (h - 0.52) * 26; y++) dot(p, x, y, shade(rgb(END.far), y === y0 ? 1.35 : 0.9));
  }
  if (target) beam(p, target, ground + 2);
  // Las torres de obsidiana, con su cristal.
  const every = 24;
  const near = Math.round(shift * 0.6);
  for (let i = -1; i < width / every + 2; i++) {
    const n = Math.floor(near / every) + i;
    const x = n * every + Math.floor(noise(n, 1, 81) * 12) - near;
    const tall = Math.round(height * (0.3 + noise(n, 2, 81) * 0.34));
    for (let y = ground - tall; y < ground + 3; y++) for (let k = 0; k < 6; k++) dot(p, x + k, y, shade(rgb(END.pillar), k === 0 ? 2 : 0.8 + noise(x + k + near, y, 82) * 0.7));
    box(p, x + 1, ground - tall - 5, 4, 4, rgb(END.crystal), 0.35);
    box(p, x + 2, ground - tall - 4, 2, 2, rgb('#FFFFFF'));
  }
  for (let x = 0; x < width; x++) {
    const wx = x + Math.round(shift);
    const y0 = ground + 3 - steps(wx, { wide: 26, tall: 6, seed: 73, step: 2 });
    for (let y = y0; y < height; y++) dot(p, x, y, shade(rgb(y - y0 < 5 ? END.stone : END.under), (y === y0 ? 1.08 : 0.8) + noise(wx, y, 74) * 0.18));
  }
}

const SCENES = { overworld, nether, end: theEnd };

/**
 * @param {number} width
 * @param {number} height
 * @param {{ dim: 'overworld'|'nether'|'end', light: boolean, shift: number, target?: { color: string, power: number }|null }} view
 *   light: de día (solo en la superficie). shift: cuánto has caminado, en pixeles. target: el rayo de tu destino.
 */
export function paintScene(width, height, view) {
  const pixels = createPixels(width, height);
  (SCENES[view.dim] ?? overworld)(pixels, view);
  return pixels;
}
