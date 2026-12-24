// Dibujo en canvas 2D de los pines de estructuras y de los grupos. Se usa cuando hay muchos
// (PinCanvas.jsx) y en la foto del mapa. Tiene que verse igual que los botones: los estilos de
// los pines están en screens/map/map.css (.map-pin) y los de los grupos en pins.css.

import { ICON_GRID, PALETTE, iconRuns, pixelIconFor } from './pixel-icons.mjs';
import { STATUS_INFO } from './structure-types.mjs';

/** Tamaño del ícono dentro de la cara de 28 px del pin (map.css, .map-pin-face). */
export const PIN_ICON_PX = 20;
const PIN_FACE_BASE = 0x0b0f0d; // mismo fondo que color-mix() en .map-pin-face
const HALO = 'rgba(5, 8, 7, 0.85)';
const ORPHAN = '#F4B740'; // el mismo de map.css y pins.css, en los dos temas

/** Insignias de la esquina del pin (las mismas de map.css), en una caja de 8×8. */
const STATUS_MARKS = {
  completed: { d: 'M1.4 4.3l1.7 1.7 3.5-3.9', color: '#0b120e' },
  missing: { d: 'M2 2l4 4M6 2L2 6', color: '#2a0d0a' },
  moved: { d: 'M1.3 4h5M4.3 1.8L6.5 4 4.3 6.2', color: '#2a1f08' },
};

/** Colores de cada estado leídos de tokens.css ([data-status]). */
export function readStatusColors(host) {
  const out = {};
  for (const { key } of STATUS_INFO()) {
    const el = document.createElement('span');
    el.dataset.status = key;
    host.appendChild(el);
    const cs = getComputedStyle(el);
    out[key] = {
      ring: cs.getPropertyValue('--st-ring').trim(),
      dashed: cs.getPropertyValue('--st-border').trim() === 'dashed',
    };
    el.remove();
  }
  return out;
}

/** Fondo de la cara del pin: 20 % del color del aro sobre el fondo oscuro. */
function pinFaceColor(ring) {
  const m = /^#([0-9a-f]{6})$/i.exec(ring);
  if (!m) return '#0b0f0d';
  const a = parseInt(m[1], 16);
  const ch = (shift) => Math.round(((a >> shift) & 255) * 0.2 + ((PIN_FACE_BASE >> shift) & 255) * 0.8);
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`;
}

/** Sombra y halo oscuro de afuera: separan el aro de los biomas claros. */
function drawHalo(ctx, path) {
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 4 * (ctx.getTransform().a || 1);
  ctx.shadowOffsetY = ctx.getTransform().a || 1;
  ctx.fillStyle = HALO;
  ctx.fill(path);
  ctx.restore();
}

/**
 * Pin de una estructura con el centro en (x, y): aro, ícono, insignia y, si es huérfana, el
 * contorno punteado.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Record<string, {ring: string, dashed: boolean}>} colors  de readStatusColors
 * @param {{ status: string, type: string, orphan?: boolean }} item
 */
export function drawPin(ctx, x, y, colors, item) {
  const status = colors[item.status] ? item.status : 'unchecked';
  const c = colors[status];
  ctx.save();
  ctx.translate(x - 14, y - 14);
  if (item.orphan) ctx.globalAlpha = 0.85;

  const halo = new Path2D();
  halo.roundRect(-1, -1, 30, 30, 9);
  drawHalo(ctx, halo);
  ctx.beginPath();
  ctx.roundRect(0, 0, 28, 28, 8);
  ctx.fillStyle = pinFaceColor(c.ring);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(1, 1, 26, 26, 7);
  ctx.lineWidth = 2;
  ctx.strokeStyle = c.ring;
  if (c.dashed) {
    ctx.setLineDash([4, 2.6]);
    ctx.lineDashOffset = 2;
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Cada pixel del dibujo se redondea a pixeles enteros para que no se vea borroso.
  const scale = ctx.getTransform().a || 1;
  const off = (28 - PIN_ICON_PX) / 2;
  const at = (v) => off + Math.round((v * PIN_ICON_PX * scale) / ICON_GRID) / scale;
  const alpha = ctx.globalAlpha;
  if (status === 'missing') {
    ctx.filter = 'grayscale(1)';
    ctx.globalAlpha = alpha * 0.55;
  }
  for (const r of iconRuns(pixelIconFor(item.type))) {
    ctx.fillStyle = PALETTE[r.key];
    ctx.fillRect(at(r.x), at(r.y), at(r.x + r.w) - at(r.x), at(r.y + 1) - at(r.y));
  }
  ctx.filter = 'none';
  ctx.globalAlpha = alpha;

  if (item.orphan) {
    ctx.beginPath();
    ctx.roundRect(-3, -3, 34, 34, 11);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ORPHAN;
    ctx.setLineDash([0.01, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  const mark = STATUS_MARKS[status];
  if (mark) {
    ctx.beginPath();
    ctx.arc(25.5, 2.5, 5.75, 0, Math.PI * 2);
    ctx.fillStyle = c.ring;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#0b0f0d';
    ctx.stroke();
    ctx.translate(21, -2);
    ctx.scale(9 / 8, 9 / 8);
    ctx.strokeStyle = mark.color;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke(new Path2D(mark.d));
  }
  ctx.restore();
}

/** Diámetro del grupo según cuántas estructuras junta. */
export function groupSize(count) {
  if (count < 10) return 30;
  return count < 100 ? 34 : 40;
}

/**
 * Partes del aro de un grupo: qué fracción tiene cada estado, en el orden de la leyenda.
 * @param {{ status: string }[]} members
 * @returns {{ status: string, from: number, to: number }[]}  de 0 a 1, desde arriba
 */
export function ringParts(members) {
  const counts = new Map();
  for (const m of members) counts.set(m.status, (counts.get(m.status) ?? 0) + 1);
  const out = [];
  let from = 0;
  for (const { key } of STATUS_INFO()) {
    const n = counts.get(key);
    if (!n) continue;
    const to = from + n / members.length;
    out.push({ status: key, from, to });
    from = to;
  }
  return out;
}

/**
 * Grupo con el centro en (x, y): un círculo con cuántas son y el aro repartido por estado.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ status: string, orphan?: boolean }[]} members
 */
export function drawGroup(ctx, x, y, colors, members) {
  const size = groupSize(members.length);
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  const halo = new Path2D();
  halo.arc(0, 0, r + 1, 0, Math.PI * 2);
  drawHalo(ctx, halo);
  ctx.beginPath();
  ctx.arc(0, 0, r - 1, 0, Math.PI * 2);
  ctx.fillStyle = '#151B18';
  ctx.fill();
  ctx.lineWidth = 3;
  for (const p of ringParts(members)) {
    ctx.beginPath();
    ctx.arc(0, 0, r - 1.5, (p.from - 0.25) * Math.PI * 2, (p.to - 0.25) * Math.PI * 2);
    ctx.strokeStyle = (colors[p.status] ?? colors.unchecked).ring;
    ctx.stroke();
  }
  if (members.some((m) => m.orphan)) {
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ORPHAN;
    ctx.setLineDash([0.01, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.font = GROUP_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#E6ECE8';
  ctx.fillText(String(members.length), 0, 4);
  ctx.restore();
}

/** La misma letra de .map-group-face (pins.css). */
export const GROUP_FONT = "700 13px 'Inter Variable', Inter, system-ui, sans-serif";
