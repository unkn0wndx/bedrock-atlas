// De qué lado de su punto va cada etiqueta de una herramienta (ToolLayer.jsx), para que no se
// encimen entre ellas, ni tapen otro punto, ni queden debajo de los botones del mapa. La que no
// cabe en ningún lado no se dibuja: lo mismo se lee en el panel. Funciones puras, en pixeles
// (tool-labels.test.mjs).

/**
 * @typedef {{ x0: number, y0: number, x1: number, y1: number }} Box
 * @typedef {'right'|'left'|'below'|'above'} Side
 */

/** Alto de una etiqueta y lo que mide de más que su texto (map-tools.css). */
const HEIGHT = 24;
const PADDING = 16;
/** Ancho de una letra, con margen: medir el texto en cada cuadro costaría más. */
const LETTER = 7.2;
/** Separación entre el punto y su etiqueta. */
export const LABEL_GAP = 5;

/** Radio de cada punto dibujado (map-tools.css). */
const RADIUS = { hit: 27, base: 19, me: 19, origin: 10, 'far-portal': 9 };
export const markRadius = (variant) => RADIUS[variant] ?? 13;

/** El de la otra dimensión, abajo: a un lado taparía la línea al portal que está cerca. */
const SIDES = { 'far-portal': ['below', 'above', 'right', 'left'] };
const DEFAULT_SIDES = ['right', 'left', 'below', 'above'];
/** En qué parte de una línea se intenta poner su etiqueta. */
const ALONG = [0.5, 0.35, 0.65];

const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const inside = (a, b) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
const widthOf = (text) => text.length * LETTER + PADDING;
const centered = (x, y, w, h) => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });

function boxAt(side, { x, y, variant, label }) {
  const far = markRadius(variant) + LABEL_GAP;
  const w = widthOf(label);
  if (side === 'right') return centered(x + far + w / 2, y, w, HEIGHT);
  if (side === 'left') return centered(x - far - w / 2, y, w, HEIGHT);
  return centered(x, y + (side === 'below' ? 1 : -1) * (far + HEIGHT / 2), w, HEIGHT);
}

/**
 * @param {{
 *   points: { id: string, x: number, y: number, variant: string, label?: string|null }[],
 *   lines: { id: string, from: { x: number, y: number }, to: { x: number, y: number }, label?: string|null }[],
 *   area: Box,      lo que se ve del mapa
 *   taken?: Box[],  lo que lo tapa: los botones y la leyenda
 * }} what
 * @returns {{ sides: Map<string, Side>, spots: Map<string, { x: number, y: number }> }}
 *   de cada punto con etiqueta, su lado; de cada línea, dónde va la suya. Las que faltan no caben.
 */
export function placeLabels({ points, lines, area, taken = [] }) {
  const used = [...taken];
  const marks = points.map((p) => ({ id: p.id, box: centered(p.x, p.y, 2 * markRadius(p.variant), 2 * markRadius(p.variant)) }));
  const fits = (box, own) => inside(box, area) && !used.some((u) => overlap(u, box)) && !marks.some((m) => m.id !== own && overlap(m.box, box));
  const sides = new Map();
  // Primero el lugar para la base: es lo que se está viendo.
  const order = [...points].sort((a, b) => Number(b.variant === 'base') - Number(a.variant === 'base'));
  for (const p of order) {
    if (!p.label) continue;
    const side = (SIDES[p.variant] ?? DEFAULT_SIDES).find((s) => fits(boxAt(s, p), p.id));
    if (!side) continue;
    sides.set(p.id, side);
    used.push(boxAt(side, p));
  }
  const spots = new Map();
  for (const l of lines) {
    if (!l.label) continue;
    const at = ALONG.map((k) => ({ x: l.from.x + (l.to.x - l.from.x) * k, y: l.from.y + (l.to.y - l.from.y) * k }));
    const spot = at.find((p) => fits(centered(p.x, p.y, widthOf(l.label), HEIGHT)));
    if (!spot) continue;
    spots.set(l.id, spot);
    used.push(centered(spot.x, spot.y, widthOf(l.label), HEIGHT));
  }
  return { sides, spots };
}
