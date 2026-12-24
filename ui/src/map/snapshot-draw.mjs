// Dibujo en la foto del mapa (canvas 2D) de lo que en pantalla es HTML: los pines de
// los marcadores con su color e ícono y la ruta de "Medir" con sus etiquetas.

import { MARKER_ICONS } from './marker-icons.mjs';
import { PALETTE, iconRuns } from './pixel-icons.mjs';
import { PIN_BOX, PIN_OUTLINE, PIN_PATH, markerStyle, tiltedIcon } from './marker-style.mjs';
import { formatBlocks } from './measure.mjs';

/**
 * Pin de un marcador con la punta en (x, y), igual que en pantalla.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [tilt]  grados que se inclina sobre su punta (markerTilts)
 */
export function drawMarkerPin(ctx, x, y, marker, tilt = 0) {
  const s = markerStyle(marker);
  const b = PIN_BOX;
  const icon = tiltedIcon(tilt);
  ctx.save();
  ctx.translate(Math.round(x) - b.tipX, Math.round(y) - b.tipY);
  ctx.save();
  ctx.translate(b.tipX, b.tipY);
  ctx.rotate((tilt * Math.PI) / 180);
  ctx.translate(-b.tipX, -b.tipY);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = 3;
  ctx.shadowOffsetY = 1;
  const body = new Path2D(PIN_PATH);
  ctx.fillStyle = s.color;
  ctx.fill(body);
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = PIN_OUTLINE;
  ctx.stroke(body);
  ctx.beginPath();
  ctx.arc(b.faceX, b.faceY, b.faceR, 0, Math.PI * 2);
  ctx.fillStyle = s.face;
  ctx.fill();
  ctx.restore();
  for (const r of iconRuns((MARKER_ICONS()[s.icon] ?? MARKER_ICONS().flag).rows)) {
    ctx.fillStyle = PALETTE[r.key];
    ctx.fillRect(icon.x + r.x, icon.y + r.y, r.w, 1);
  }
  ctx.restore();
}

/** Colores de la ruta: los mismos de .map-measure en map-tools.css. */
const ROUTE = { line: '#FFFFFF', halo: 'rgba(11, 15, 13, 0.85)', point: '#6EA8FE', label: '#0E1311', text: '#E6ECE8' };

/**
 * Ruta de "Medir": línea, puntos y la distancia de cada tramo.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x: number, y: number}[]} pts  puntos en pixeles
 * @param {number[]} blocks  lo que mide cada tramo (uno menos que los puntos)
 */
export function drawMeasureRoute(ctx, pts, blocks) {
  if (!pts.length) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (pts.length > 1) {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.strokeStyle = ROUTE.halo;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = ROUTE.line;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const [i, p] of pts.entries()) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, i === 0 ? 6 : 5, 0, Math.PI * 2);
    ctx.fillStyle = i === 0 ? ROUTE.line : ROUTE.point;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = ROUTE.halo;
    ctx.stroke();
  }
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 1; i < pts.length; i++) {
    const text = formatBlocks(blocks[i - 1] ?? 0);
    const mx = (pts[i - 1].x + pts[i].x) / 2;
    const my = (pts[i - 1].y + pts[i].y) / 2;
    const w = ctx.measureText(text).width + 14;
    ctx.beginPath();
    ctx.roundRect(mx - w / 2, my - 11, w, 22, 6);
    ctx.fillStyle = ROUTE.label;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.stroke();
    ctx.fillStyle = ROUTE.text;
    ctx.fillText(text, mx, my + 0.5);
  }
  ctx.restore();
}
