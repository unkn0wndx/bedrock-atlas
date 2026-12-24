// Dibujo en canvas 2D de los pines de estructuras y de los grupos. Se usa cuando hay muchos
// (PinCanvas.jsx) y en la foto del mapa. Tiene que verse igual que los botones: los estilos de
// los pines están en screens/map/map.css (.map-pin) y los de los grupos en pins.css.

import { FIGURE_GRID, PALETTE, SHADE_OPACITY, iconRuns, plateIcon } from './pixel-icons.mjs';
import { STATUS_INFO } from './structure-types.mjs';

/** Lado de la cara del pin, con su aro de 2 px (map.css, .map-pin-face). */
export const PIN_PX = 32;
/** Tamaño del ícono dentro del aro: cada pixel del dibujo mide 2 px exactos. */
export const PIN_ICON_PX = 28;
const PIN_BASE = '#0B0F0D'; // el fondo de .map-pin-face: se nota en las que no existen
const HALO = 'rgba(5, 8, 7, 0.85)';
const ORPHAN = '#F4B740'; // el mismo de map.css y pins.css, en los dos temas

/** Insignias de la esquina del pin (las mismas de map.css), en una caja de 8×8. */
const STATUS_MARKS = {
  found: { dot: 1.7, color: '#0b120e' },
  completed: { d: 'M1.4 4.3l1.7 1.7 3.5-3.9', color: '#0b120e' },
  missing: { d: 'M2 2l4 4M6 2L2 6', color: '#2a0d0a' },
  moved: { d: 'M1.3 4h5M4.3 1.8L6.5 4 4.3 6.2', color: '#2a1f08' },
};

/** Marca de una ciudad con barco, en la esquina de abajo: un velero (igual en pins.css, .map-ship-mark). */
const SHIP_MARK = 'M1 5.4h6L6 7.2H2zM4.4 0.8v4L7 4.8zM3.6 1.8v3H1.6z';

/** Colores de cada estado leídos de tokens.css ([data-status]). */
export function readStatusColors(host) {
  const out = {};
  for (const { key } of STATUS_INFO()) {
    const el = document.createElement('span');
    el.dataset.status = key;
    host.appendChild(el);
    out[key] = { ring: getComputedStyle(el).getPropertyValue('--st-ring').trim() };
    el.remove();
  }
  return out;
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

/** La placa y la figura dentro del aro. Una que no existe queda gris y tenue. */
function drawPlate(ctx, type, missing) {
  const { plate, shade, figure } = plateIcon(type);
  const off = (PIN_PX - PIN_ICON_PX) / 2;
  // Cada pixel del dibujo se redondea a pixeles enteros para que no se vea borroso. El dibujo
  // trae 1 de margen (16×16): lo que queda fuera de la cara se recorta.
  const scale = ctx.getTransform().a || 1;
  const at = (v) => off + Math.round(((v - 1) * PIN_ICON_PX * scale) / FIGURE_GRID) / scale;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(off, off, PIN_ICON_PX, PIN_ICON_PX, 5);
  ctx.fillStyle = PIN_BASE;
  ctx.fill();
  ctx.clip();
  const alpha = ctx.globalAlpha * (missing ? 0.55 : 1);
  if (missing) ctx.filter = 'grayscale(1)';
  ctx.globalAlpha = alpha;
  ctx.fillStyle = plate;
  ctx.fillRect(off, off, PIN_ICON_PX, PIN_ICON_PX);
  const paint = (rows, opacity) => {
    ctx.globalAlpha = alpha * opacity;
    for (const r of iconRuns(rows)) {
      ctx.fillStyle = PALETTE[r.key];
      ctx.fillRect(at(r.x), at(r.y), at(r.x + r.w) - at(r.x), at(r.y + 1) - at(r.y));
    }
  };
  paint(shade, SHADE_OPACITY);
  paint(figure, 1);
  ctx.restore();
}

/**
 * Pin de una estructura con el centro en (x, y): aro, placa, figura, insignia y, si es huérfana, el
 * contorno punteado.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Record<string, {ring: string}>} colors  de readStatusColors
 * @param {{ status: string, type: string, orphan?: boolean, ship?: boolean }} item
 */
export function drawPin(ctx, x, y, colors, item) {
  const status = colors[item.status] ? item.status : 'unchecked';
  const c = colors[status];
  ctx.save();
  ctx.translate(x - PIN_PX / 2, y - PIN_PX / 2);
  if (item.orphan) ctx.globalAlpha = 0.85;

  // Una que ya revisaste lleva el aro 1 px más ancho hacia afuera.
  const extra = status === 'unchecked' ? 0 : 1;
  const halo = new Path2D();
  halo.roundRect(-1 - extra, -1 - extra, PIN_PX + 2 + 2 * extra, PIN_PX + 2 + 2 * extra, 8 + extra);
  drawHalo(ctx, halo);
  ctx.beginPath();
  ctx.roundRect(-extra, -extra, PIN_PX + 2 * extra, PIN_PX + 2 * extra, 7 + extra);
  ctx.fillStyle = c.ring;
  ctx.fill();
  drawPlate(ctx, item.type, status === 'missing');

  if (item.orphan) {
    ctx.beginPath();
    ctx.roundRect(-3, -3, PIN_PX + 6, PIN_PX + 6, 10);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.strokeStyle = ORPHAN;
    ctx.setLineDash([0.01, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  if (item.ship && status !== 'missing') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(PIN_PX - 2.5, PIN_PX - 2.5, 5.75, 0, Math.PI * 2);
    ctx.fillStyle = '#f0e6ff';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#0b0f0d';
    ctx.stroke();
    ctx.translate(PIN_PX - 6.5, PIN_PX - 6.5);
    ctx.fillStyle = '#3b2456';
    ctx.fill(new Path2D(SHIP_MARK));
    ctx.restore();
  }

  const mark = STATUS_MARKS[status];
  if (mark) {
    ctx.beginPath();
    ctx.arc(PIN_PX - 2.5, 2.5, 5.75, 0, Math.PI * 2);
    ctx.fillStyle = c.ring;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#0b0f0d';
    ctx.stroke();
    ctx.translate(PIN_PX - 7, -2);
    ctx.scale(9 / 8, 9 / 8);
    if (mark.dot) {
      ctx.beginPath();
      ctx.arc(4, 4, mark.dot, 0, Math.PI * 2);
      ctx.fillStyle = mark.color;
      ctx.fill();
    } else {
      ctx.strokeStyle = mark.color;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke(new Path2D(mark.d));
    }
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
