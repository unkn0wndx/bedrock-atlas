// Dibujo en la foto del mapa (canvas 2D) de lo que en pantalla es HTML: los pines de
// los marcadores con su color e ícono y la ruta de "Medir" con sus etiquetas.

import { markerPinGrid } from './marker-pin.mjs';
import { PIN_BOX, PIN_OUTLINE, markerStyle, pinCenter } from './marker-style.mjs';
import { formatBlocks } from './measure.mjs';
import { HIDDEN_OPACITY, drawGrid } from './pin-sprites.mjs';

/**
 * Pin de un marcador con la punta en (x, y), igual que en pantalla.
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} [tilt]  grados que se inclina sobre su punta (markerTilts)
 */
export function drawMarkerPin(ctx, x, y, marker, tilt) {
  ctx.save();
  if (marker.hidden) ctx.globalAlpha *= HIDDEN_OPACITY;
  ctx.translate(Math.round(x), Math.round(y));
  if (tilt === undefined) {
    drawGrid(ctx, markerPinGrid(marker), 0, 0, { originX: PIN_BOX.tipX, originY: PIN_BOX.tipY });
  } else {
    // En abanico: un tallo desde el bloque y el marco más chico en la otra punta.
    const c = pinCenter(tilt);
    ctx.lineCap = 'round';
    for (const [color, width] of [[PIN_OUTLINE, 5], [markerStyle(marker).color, 2.5]]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(c.x, c.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    drawGrid(ctx, markerPinGrid(marker, { tip: false, small: true }), c.x, c.y);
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
