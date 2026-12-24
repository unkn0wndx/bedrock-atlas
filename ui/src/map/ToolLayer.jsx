// Lo que dibuja una herramienta del mapa (map-tools.mjs) encima de los biomas: líneas,
// puntos y áreas, en bloques de la dimensión que se ve. Las figuras las calculan funciones
// puras (los *-tool.mjs):
//   { kind: 'line', id, from, to, label?,
//     variant: 'surface'|'nether'|'guide'|'link-ok'|'link-maybe'|'link-bad' }
//   { kind: 'point', id, x, z, label?,
//     variant: 'portal'|'nether-portal'|'far-portal'|'target'|'origin'|'hit'|'me'|'base'|'place',
//     text? }   text: lo que va adentro ('place')
//     con onTap, un toque ahí lo llama si no hay un pin (lo revisa MapView)
//   { kind: 'area', id, x0, z0, x1, z1, variant: 'slime', label? }   bloques con los bordes
// Va dentro de .map-pins (se mueve con el mapa): px y pz dan el centro de un bloque en
// pixeles de ese contenedor y bpp los bloques por pixel. Es decorativo (los datos están en
// el panel de la herramienta) y no recibe clics: los pines de abajo se siguen tocando.
// Estilos en screens/map/map-tools.css.

import { Icon } from './icons.jsx';
import { LABEL_GAP, markRadius, placeLabels } from './tool-labels.mjs';

/** Una línea más corta que esto en pantalla no lleva etiqueta (no cabría). */
const MIN_LABEL_PX = 72;
/** Un área más chica que esto en pantalla se dibuja como un aro (no se vería). */
const MIN_AREA_PX = 14;

/** El ícono de un punto, por su variante. */
const POINT_ICON = { portal: 'portal', 'nether-portal': 'portal', base: 'base' };

/**
 * @param {{
 *   shapes: object[],
 *   px: (x: number) => number,
 *   pz: (z: number) => number,
 *   bpp: number,
 *   area: import('./tool-labels.mjs').Box,
 *   taken: import('./tool-labels.mjs').Box[],
 * }} props
 *   area: lo que se ve del mapa; taken: los botones y la leyenda que lo tapan. En los pixeles de px y pz.
 */
export default function ToolLayer({ shapes, px, pz, bpp, area, taken }) {
  if (!shapes?.length) return null;
  const lines = shapes.filter((s) => s.kind === 'line');
  const areas = shapes.filter((s) => s.kind === 'area');
  const points = shapes.filter((s) => s.kind === 'point');

  const at = (p) => ({ x: px(p.x), y: pz(p.z) });
  const { sides, spots } = placeLabels({
    points: points.map((p) => ({ id: p.id, ...at(p), variant: p.variant, label: p.label })),
    lines: lines
      .map((l) => ({ id: l.id, from: at(l.from), to: at(l.to), label: l.label }))
      .filter((l) => Math.hypot(l.to.x - l.from.x, l.to.y - l.from.y) >= MIN_LABEL_PX),
    area,
    taken,
  });

  return (
    <>
      {areas.map((a) => {
        const w = (a.x1 - a.x0 + 1) / bpp;
        const h = (a.z1 - a.z0 + 1) / bpp;
        const small = Math.min(w, h) < MIN_AREA_PX;
        const style = small
          ? { left: px((a.x0 + a.x1) / 2), top: pz((a.z0 + a.z1) / 2) }
          : { left: px(a.x0 - 0.5), top: pz(a.z0 - 0.5), width: w, height: h };
        return (
          <span key={a.id} className="map-tool-area" data-variant={a.variant} data-small={small ? 'true' : undefined} style={style} aria-hidden="true">
            {a.label && !small && h >= 40 && <span className="map-tool-area-label">{a.label}</span>}
          </span>
        );
      })}

      {lines.length > 0 && (
        <svg className="map-tool-lines" width="1" height="1" aria-hidden="true" focusable="false">
          {lines.map((l) => (
            <g key={l.id} data-variant={l.variant}>
              <line className="map-tool-halo" x1={px(l.from.x)} y1={pz(l.from.z)} x2={px(l.to.x)} y2={pz(l.to.z)} />
              <line x1={px(l.from.x)} y1={pz(l.from.z)} x2={px(l.to.x)} y2={pz(l.to.z)} />
            </g>
          ))}
        </svg>
      )}
      {lines.map((l) => {
        const spot = spots.get(l.id);
        return spot ? (
          <span key={`label-${l.id}`} className="map-tool-line-label" data-variant={l.variant} style={{ left: spot.x, top: spot.y }} aria-hidden="true">
            {l.label}
          </span>
        ) : null;
      })}

      {points.map((p) => (
        <span key={p.id} className="map-tool-point" data-variant={p.variant} data-id={p.id} style={{ left: px(p.x), top: pz(p.z) }} aria-hidden="true">
          <span className="map-tool-point-mark">{POINT_ICON[p.variant] && <Icon name={POINT_ICON[p.variant]} size={16} />}{p.text}</span>
          {sides.has(p.id) && (
            <span className="map-tool-point-label" data-side={sides.get(p.id)} style={{ '--from-point': `${markRadius(p.variant) + LABEL_GAP}px` }}>
              {p.label}
            </span>
          )}
        </span>
      ))}
    </>
  );
}
