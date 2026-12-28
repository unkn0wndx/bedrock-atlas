// i18n: archivo sin textos
// Las zonas en la foto del mapa (MapView.snapshot): lo mismo que se ve en ZoneLayer.jsx, en un canvas.

import { markerColorHex, mixHex } from './marker-style.mjs';
import { worldToScreen, visibleRect } from './view.mjs';
import { SIZE_LINE, labelSpot, zoneInk, zonePath, zonesToDraw } from './zone-shapes.mjs';
import { sizeText } from './zone-tool.mjs';

const DARK = 'rgba(11, 15, 13, 0.85)';
const FONT = "'Space Grotesk', 'Inter Variable', system-ui, sans-serif"; // --font-display

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {(import('./zone-templates.mjs').Zone & { id: string, name: string, category: string, color?: string|null, hidden?: boolean })[]} zones
 * @param {import('./view.mjs').View} view
 * @param {{ x: number, z: number }[]} markers  todos, para que ninguno tape un nombre
 */
export function drawZones(ctx, zones, view, markers) {
  const { bpp } = view;
  const toX = (x) => worldToScreen(view, x, 0).sx;
  const toY = (z) => worldToScreen(view, 0, z).sy;
  ctx.save();
  ctx.lineJoin = 'round';
  const shown = zonesToDraw(zones, { rect: visibleRect(view), bpp });
  for (const zone of shown) {
    const color = markerColorHex(zone.color, zone.category);
    const { fill, line } = zoneInk(zone, bpp, Math.min(view.width, view.height));
    const path = new Path2D(zonePath(zone, toX, toY, bpp));
    const strength = zone.hidden ? 0.5 : 1;
    ctx.globalAlpha = fill * strength;
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.globalAlpha = strength;
    for (const [style, width] of [[DARK, line + 3.5], [color, line]]) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.stroke(path);
    }
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const zone of shown) {
    const spot = labelSpot(zone, zone.name, bpp, markers);
    if (!spot) continue;
    ctx.globalAlpha = zone.hidden ? 0.5 : 1;
    const x = toX(zone.x + 0.5) + spot.x;
    const y = toY(zone.z + 0.5) + spot.y;
    const rows = spot.size ? [[zone.name, y - spot.letter * 0.35, spot.letter], [sizeText(zone), y + spot.letter * 0.62, spot.letter * SIZE_LINE]] : [[zone.name, y, spot.letter]];
    for (const [text, at, size] of rows) {
      ctx.font = `600 ${size}px ${FONT}`;
      ctx.strokeStyle = DARK;
      ctx.lineWidth = Math.max(3, size * 0.22);
      ctx.strokeText(text, x, at);
      ctx.fillStyle = mixHex(markerColorHex(zone.color, zone.category), '#FFFFFF', 0.28);
      ctx.fillText(text, x, at);
    }
  }
  ctx.restore();
}
