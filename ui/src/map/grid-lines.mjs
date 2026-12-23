// Cuadrícula con coordenadas sobre el mapa ("Cuadrícula" en los filtros del mapa).
//
// - Las líneas van cada 16 · 2ⁿ bloques (16, 32, 64, … siempre bordes de chunk), con el
//   espacio más chico que deje al menos GRID_MIN_PX píxeles entre línea y línea. Como cada
//   paso es el doble del anterior, quedan entre 60 y 120 px; solo al acercarse al máximo
//   pasan de eso, porque nunca bajan de 16 bloques.
// - Los ejes X = 0 y Z = 0 se marcan más fuerte.
// - Arriba va la X de cada línea vertical y a la izquierda la Z de cada horizontal.
// - Es otra cosa que la "Cuadrícula de chunks" de Ajustes: esa son líneas finas cada 16
//   bloques que solo aparecen muy de cerca; las dos pueden ir juntas.
//
// gridSpacing y gridLayout son puras (se prueban con node:test). drawGrid solo usa el
// contexto 2D que recibe, así que también vale para la foto del mapa.

import { visibleRect, worldToScreen } from './view.mjs';

export const GRID_BASE = 16;
export const GRID_MIN_PX = 60;
const GRID_MAX_BLOCKS = 1 << 24;

/** Sin etiquetas tan cerca de la esquina de arriba a la izquierda (ahí se enciman X y Z). */
export const LABEL_CORNER_PX = { x: 72, z: 30 };
/** Ni tan cerca del borde de la derecha o de abajo (quedarían cortadas). */
export const LABEL_EDGE_PX = 24;

/** Bloques entre línea y línea a un acercamiento (bloques por píxel). */
export function gridSpacing(bpp, minPx = GRID_MIN_PX) {
  let s = GRID_BASE;
  while (s / bpp < minPx && s < GRID_MAX_BLOCKS) s *= 2;
  return s;
}

/** Texto de la etiqueta: "X 256", "Z -1024". */
export function gridLabel(axis, value) {
  return `${axis} ${value === 0 ? 0 : value}`;
}

/**
 * Líneas visibles y sus etiquetas, en píxeles de CSS del lienzo.
 * @param {import('./view.mjs').View} view
 * @returns {{ spacing: number,
 *   xs: { value: number, px: number, axis: boolean, label: string|null }[],
 *   zs: { value: number, px: number, axis: boolean, label: string|null }[] }}
 */
export function gridLayout(view, spacing = gridSpacing(view.bpp)) {
  const r = visibleRect(view);
  const xs = [];
  const zs = [];
  for (let x = Math.ceil(r.x0 / spacing) * spacing; x <= r.x1; x += spacing) {
    const value = x === 0 ? 0 : x;
    const px = worldToScreen(view, x, 0).sx;
    const labeled = px >= LABEL_CORNER_PX.x && px <= view.width - LABEL_EDGE_PX;
    xs.push({ value, px, axis: value === 0, label: labeled ? gridLabel('X', value) : null });
  }
  for (let z = Math.ceil(r.z0 / spacing) * spacing; z <= r.z1; z += spacing) {
    const value = z === 0 ? 0 : z;
    const px = worldToScreen(view, 0, z).sy;
    const labeled = px >= LABEL_CORNER_PX.z && px <= view.height - LABEL_EDGE_PX;
    zs.push({ value, px, axis: value === 0, label: labeled ? gridLabel('Z', value) : null });
  }
  return { spacing, xs, zs };
}

/** Colores si la pantalla no trae los suyos (variables --grid-* de map-filters.css). */
export const GRID_COLORS = Object.freeze({
  line: 'rgba(240, 245, 242, 0.30)',
  shadow: 'rgba(5, 8, 7, 0.22)',
  axis: 'rgba(255, 255, 255, 0.78)',
  labelBg: 'rgba(14, 19, 17, 0.80)',
  labelFg: '#E6ECE8',
});

const COLOR_VARS = { line: '--grid-line', shadow: '--grid-shadow', axis: '--grid-axis', labelBg: '--grid-label-bg', labelFg: '--grid-label-fg' };

/** Colores de las variables --grid-* de un estilo calculado (getComputedStyle del mapa). */
export function gridColorsFrom(style) {
  const out = {};
  for (const [key, name] of Object.entries(COLOR_VARS)) {
    const v = style?.getPropertyValue?.(name)?.trim();
    if (v) out[key] = v;
  }
  return out;
}

/**
 * Dibuja la cuadrícula. El contexto está en píxeles del dispositivo (dpr).
 * @param {CanvasRenderingContext2D} ctx
 * @param {import('./view.mjs').View} view
 * @param {number} dpr
 * @param {Partial<typeof GRID_COLORS>} [colors]
 */
export function drawGrid(ctx, view, dpr, colors = {}) {
  const c = { ...GRID_COLORS, ...colors };
  const { xs, zs } = gridLayout(view);
  const W = Math.round(view.width * dpr);
  const H = Math.round(view.height * dpr);
  const snap = (v) => Math.round(v * dpr) + 0.5;

  ctx.save();
  // Una línea clara con una sombra de un pixel: se distingue sobre biomas claros y oscuros.
  const lines = (list, vertical, axis) => {
    ctx.beginPath();
    for (const l of list) {
      if (l.axis !== axis) continue;
      const p = snap(l.px);
      if (vertical) {
        ctx.moveTo(p, 0);
        ctx.lineTo(p, H);
      } else {
        ctx.moveTo(0, p);
        ctx.lineTo(W, p);
      }
    }
  };
  ctx.lineWidth = Math.max(1, Math.round(dpr));
  ctx.translate(ctx.lineWidth, ctx.lineWidth);
  ctx.strokeStyle = c.shadow;
  lines(xs, true, false);
  ctx.stroke();
  lines(zs, false, false);
  ctx.stroke();
  ctx.translate(-ctx.lineWidth, -ctx.lineWidth);
  ctx.strokeStyle = c.line;
  lines(xs, true, false);
  ctx.stroke();
  lines(zs, false, false);
  ctx.stroke();
  ctx.lineWidth = Math.max(2, Math.round(2 * dpr));
  ctx.strokeStyle = c.axis;
  lines(xs, true, true);
  ctx.stroke();
  lines(zs, false, true);
  ctx.stroke();

  // Etiquetas en una pastilla, para que se lean sobre cualquier bioma.
  const fontPx = Math.round(11 * dpr);
  ctx.font = `600 ${fontPx}px 'Inter Variable', Inter, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  const padX = Math.round(5 * dpr);
  const boxH = Math.round(16 * dpr);
  const edge = Math.round(4 * dpr);
  const pill = (text, x, y) => {
    const w = Math.ceil(ctx.measureText(text).width) + padX * 2;
    ctx.fillStyle = c.labelBg;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, boxH, Math.round(4 * dpr));
    else ctx.rect(x, y, w, boxH);
    ctx.fill();
    ctx.fillStyle = c.labelFg;
    ctx.fillText(text, x + padX, y + boxH / 2 + 0.5);
    return w;
  };
  for (const l of xs) {
    if (!l.label) continue;
    const w = Math.ceil(ctx.measureText(l.label).width) + padX * 2;
    pill(l.label, Math.round(l.px * dpr - w / 2), edge);
  }
  for (const l of zs) {
    if (!l.label) continue;
    pill(l.label, edge, Math.round(l.px * dpr - boxH / 2));
  }
  ctx.restore();
}
