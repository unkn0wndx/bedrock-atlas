// Las zonas sobre el mapa (ADR 0038): las guardadas (ZoneLayer), que van debajo de los íconos, y la que se está
// dibujando (ZoneDraft), que va encima con sus esquinas para arrastrar.
//
// - Las guardadas se preparan un poco más allá de lo que se ve: al mover el mapa solo cambia el transform de
//   su contenedor, como los íconos. Cuáles se dibujan y qué tan fuerte lo decide zone-shapes.mjs.
// - No reciben clics: cuál se tocó o tiene el puntero encima lo busca MapView (zoneAt), así arrastrar sobre
//   una mueve el mapa como siempre.
// - Son decorativas: cada zona es un marcador, con su botón y su nombre en PinLayer.jsx. Las esquinas de
//   ZoneDraft sí son botones y se mueven con las flechas.
// Estilos en screens/map/zones.css.

import { memo, useId, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Icon } from './icons.jsx';
import { formatBlocks } from './measure.mjs';
import { markerColorHex, mixHex } from './marker-style.mjs';
import { visibleRect } from './view.mjs';
import { SIZE_LINE, chunkGrid, cornersCrowded, labelSpot, noteSpot, sideMiddles, zoneInk, zonePath, zonesToDraw } from './zone-shapes.mjs';
import { canClose, chunksText, cornersOf, drop, grab, insertCorner, letGo, moveCorner, moveEdge, moveZone, nudgeCorner, pickCorner, previewZone, pullSide, removeCorner, setRadius, sideText, sizeText, spotText, whileHeld } from './zone-tool.mjs';
import { zoneBounds, zoneSize } from '../../../core/zones/area.mjs';
import { t } from '../../../core/i18n/index.mjs';
import '../screens/map/zones.css';

/** Margen con el que se preparan, y lo mínimo que tiene que estar listo alrededor de la vista. */
const READY_MARGIN_PX = 260;
const NEED_MARGIN_PX = 20;
/** Lo que la orilla oscura se asoma a cada lado de la de color. */
const HALO_PX = 1.75;

/** El color de una zona y uno más claro, para su nombre. */
function zoneColors(marker) {
  const color = markerColorHex(marker.color, marker.category);
  return { '--zone': color, '--zone-name': mixHex(color, '#FFFFFF', 0.28) };
}

// ---------------------------------------------------------------- las guardadas

const Zone = memo(function Zone({ zone, ax, az, bpp, viewSide, lit, selected, fresh }) {
  const clipId = useId();
  const path = useMemo(() => zonePath(zone, (x) => (x - ax) / bpp, (z) => (z - az) / bpp, bpp), [zone, ax, az, bpp]);
  const { fill, line, glow } = zoneInk(zone, bpp, viewSide);
  return (
    <g className="zone-shape" style={zoneColors(zone)} data-lit={lit || undefined} data-selected={selected || undefined} data-hidden={zone.hidden || undefined} data-fresh={fresh || undefined}>
      <path className="zone-fill" d={path} fillOpacity={fill} />
      {glow > 0 && (
        <>
          <clipPath id={clipId}>
            <path d={path} />
          </clipPath>
          <g className="zone-glow" clipPath={`url(#${clipId})`}>
            <path d={path} strokeWidth={glow * 2} />
            <path d={path} strokeWidth={glow} />
          </g>
        </>
      )}
      <path className="zone-aura" d={path} strokeWidth={line + 14} />
      <path className="zone-halo" d={path} strokeWidth={line + HALO_PX * 2} />
      <path className="zone-line" d={path} strokeWidth={line} pathLength="1" />
    </g>
  );
});

const ZoneName = memo(function ZoneName({ zone, markers, ax, az, bpp }) {
  const spot = useMemo(() => labelSpot(zone, zone.name, bpp, markers), [zone, markers, bpp]);
  if (!spot) return null;
  const x = (zone.x + 0.5 - ax) / bpp + spot.x;
  const y = (zone.z + 0.5 - az) / bpp + spot.y;
  return (
    <text className="zone-name" x={x} y={y} fontSize={spot.letter} dy={spot.size ? '0' : '0.35em'} style={zoneColors(zone)} data-hidden={zone.hidden || undefined}>
      {zone.name}
      {spot.size && (
        <tspan className="zone-size" x={x} dy="1.45em" fontSize={spot.letter * SIZE_LINE}>
          {sizeText(zone)}
        </tspan>
      )}
    </text>
  );
});

/** Con memo: al mover el mapa no se vuelven a dibujar. */
const Zones = memo(function Zones({ zones, markers, ax, az, bpp, rect, viewSide, litId, selectedId, freshId }) {
  const shown = useMemo(() => zonesToDraw(zones, { rect, bpp, keepId: selectedId }), [zones, rect, bpp, selectedId]);
  if (!shown.length) return null;
  return (
    <svg className="zone-shapes" width="1" height="1" aria-hidden="true" focusable="false">
      {shown.map((zone) => (
        <Zone key={zone.id} zone={zone} ax={ax} az={az} bpp={bpp} viewSide={viewSide} lit={zone.id === litId} selected={zone.id === selectedId} fresh={zone.id === freshId} />
      ))}
      {shown.map((zone) => (
        <ZoneName key={zone.id} zone={zone} markers={markers} ax={ax} az={az} bpp={bpp} />
      ))}
    </svg>
  );
});

/**
 * @param {object} props
 * @param {(import('../../../core/api/contract.mjs').Marker & { area: object })[]} props.zones  las de la dimensión que se ven con los filtros
 * @param {{ x: number, z: number }[]} props.markers  todos los que se ven: sus íconos no deben tapar un nombre
 * @param {import('./view.mjs').View} props.view
 * @param {{ x: number, z: number }} props.anchor  bloque respecto al que se ubican (MapView)
 * @param {string|null} [props.selectedId]
 * @param {string|null} [props.freshId]  la recién guardada: entra con una animación corta
 * `ref` da hover(id): la que tiene el puntero encima, o null.
 */
export default function ZoneLayer({ ref, zones, markers, view, anchor, selectedId = null, freshId = null }) {
  const [litId, setLitId] = useState(/** @type {string|null} */ (null));
  useImperativeHandle(ref, () => ({ hover: setLitId }), []);
  const readyRef = useRef(null);
  if (!view.width) return null;
  const { bpp } = view;
  const need = visibleRect(view, NEED_MARGIN_PX);
  const ready = readyRef.current;
  if (!ready || ready.bpp !== bpp || need.x0 < ready.x0 || need.z0 < ready.z0 || need.x1 > ready.x1 || need.z1 > ready.z1) {
    readyRef.current = { ...visibleRect(view, READY_MARGIN_PX), bpp };
  }
  const move = `translate3d(${view.width / 2 - (view.cx - anchor.x) / bpp}px, ${view.height / 2 - (view.cz - anchor.z) / bpp}px, 0)`;
  return (
    <div className="map-pins" style={{ transform: move }}>
      <Zones zones={zones} markers={markers} ax={anchor.x} az={anchor.z} bpp={bpp} rect={readyRef.current} viewSide={Math.min(view.width, view.height)} litId={litId} selectedId={selectedId} freshId={freshId} />
    </div>
  );
}

// ---------------------------------------------------------------- la que se está dibujando

/** Con las flechas del teclado: un bloque, o un chunk con Mayús. */
// i18n: no se ve
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const FAR_STEP = 16;
/** En una zona más chica que esto en pantalla, el punto para moverla va afuera, abajo: adentro taparía las esquinas. */
const MOVE_INSIDE_PX = 100;
/** Una medida del juego no tiene esquinas que tapar. */
const MOVE_INSIDE_GAME_PX = 48;
const MOVE_OUTSIDE_PX = 40;

/** Un punto para arrastrar: 44 px para tocarlo, menos en pantalla. */
function Handle({ kind, x, y, label, picked, tabIndex = 0, children, ...on }) {
  return (
    <button type="button" className="zone-handle" data-kind={kind} data-picked={picked || undefined} style={{ left: x, top: y }} aria-label={label} tabIndex={tabIndex} {...on}>
      <span>{children}</span>
    </button>
  );
}

/**
 * Va dentro de lo que se mueve con el mapa, encima de los íconos.
 * @param {object} props
 * @param {import('./zone-tool.mjs').ZoneTool} props.tool
 * @param {(x: number) => number} props.px  del centro de un bloque a pixeles del contenedor
 * @param {(z: number) => number} props.pz
 * @param {number} props.bpp
 * @param {import('./zone-shapes.mjs').Box} props.area  lo que se ve del mapa, en esos pixeles
 * @param {(clientX: number, clientY: number) => { x: number, z: number }} props.toSpot  el punto del mapa, con decimales
 * @param {(fn: (tool: import('./zone-tool.mjs').ZoneTool) => import('./zone-tool.mjs').ZoneTool) => void} props.onChange
 * `ref` da point(spot, touch): por dónde va el puntero sobre el mapa mientras se dibuja, o null si se fue.
 */
export function ZoneDraft({ ref, tool, px, pz, bpp, area, toSpot, onChange }) {
  const patternId = useId();
  const clipId = useId();
  const rootRef = useRef(null);
  const dragRef = useRef(null);
  const [pointer, setPointer] = useState(/** @type {{ x: number, z: number, touch: boolean }|null} */ (null));
  const [dragging, setDragging] = useState(false);
  useImperativeHandle(ref, () => ({ point: (p, touch = false) => setPointer(p && { ...p, touch }) }), []);

  const toX = (x) => px(x - 0.5);
  const toY = (z) => pz(z - 0.5);
  const zone = tool.zone ?? previewZone(tool, pointer);
  const { path } = tool;
  const open = !tool.zone && tool.mode === 'free' && path.length > 0;

  // --- Arrastrar un punto: el contenedor captura el puntero, porque el punto se puede dibujar de nuevo ---

  function start(e, apply, from) {
    if (e.button !== 0 || dragRef.current) return;
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.focus({ preventScroll: true });
    try {
      rootRef.current.setPointerCapture(e.pointerId);
    } catch {
      return; // el puntero ya se levantó
    }
    const spot = toSpot(e.clientX, e.clientY);
    // El punto se toca de cualquier parte de sus 44 px: no salta a donde está el puntero.
    dragRef.current = { id: e.pointerId, apply, x: e.clientX, y: e.clientY, first: spot, off: from ? { x: from.x - spot.x, z: from.z - spot.z } : { x: 0, z: 0 }, last: null, moved: false, raf: 0 };
  }
  function step(d) {
    const { off, first, apply, last } = d;
    const spot = toSpot(last.x, last.y);
    onChange((tool) => whileHeld(tool, (current) => apply(current, { x: spot.x + off.x, z: spot.z + off.z }, { x: spot.x - first.x, z: spot.z - first.z })));
    setPointer({ ...spot, touch: last.touch });
  }
  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    const at = { x: e.clientX, y: e.clientY, touch: e.pointerType === 'touch' };
    if (!d.moved) {
      if (Math.hypot(at.x - d.x, at.y - d.y) < 2) return; // solo se tocó
      d.moved = true;
      setDragging(true);
      onChange(grab);
    }
    d.last = at;
    d.raf ||= requestAnimationFrame(() => {
      d.raf = 0;
      step(d);
    });
  }
  function finish(e) {
    const d = dragRef.current;
    if (!d || d.id !== e.pointerId) return;
    e.stopPropagation();
    cancelAnimationFrame(d.raf);
    dragRef.current = null;
    setDragging(false);
    if (d.moved && e.type !== 'pointercancel') {
      step(d);
      onChange(drop);
    } else if (d.moved) onChange(letGo);
    setPointer(null);
  }

  // --- Las flechas hacen lo mismo ---

  const keys = (nudge, remove) => (e) => {
    const arrow = ARROWS[e.key];
    if (arrow) {
      const far = e.shiftKey ? FAR_STEP : 1;
      onChange((current) => nudge(current, arrow[0] * far, arrow[1] * far));
    } else if (e.key === 'Enter' && e.currentTarget.dataset.kind === 'add') {
      e.stopPropagation(); // agrega la esquina: no guarda
      return;
    } else if (remove && e.key === 'Delete') onChange(remove); // Retroceso deshace, como en el resto del mapa
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  /** Con la forma completa se puede ajustar; mientras se traza, los puntos estorbarían. */
  const done = tool.path.length ? null : tool.zone;
  const byHand = tool.source === 'hand'; // una medida del juego solo se mueve
  const corners = byHand && tool.mode !== 'circle' ? cornersOf(done) : [];
  const crowded = cornersCrowded(corners, bpp);
  const circle = tool.zone?.area.shape === 'circle' ? tool.zone : null;
  const grid = zone && chunkGrid(toX, toY, bpp);
  const d = zone && zonePath(zone, toX, toY, bpp);
  const edge = done && zoneBounds(done);
  const small = edge && Math.min(edge.x1 - edge.x0, edge.z1 - edge.z0) / bpp < (byHand ? MOVE_INSIDE_PX : MOVE_INSIDE_GAME_PX);
  const drawing = Boolean(tool.held) || (!tool.zone && path.length > 0);

  /** Lo que mide, junto al puntero: la forma o, en Libre, el lado que se está poniendo. */
  let note = null;
  if (pointer && (drawing || dragging)) {
    if (tool.template) note = { text: spotText(tool), more: sizeText(zone) };
    else if (zone) note = { text: sizeText(zone), more: chunksText(zoneSize(zone).chunks) };
    else if (open) note = { text: sideText(path[path.length - 1], [pointer.x, pointer.z]), more: null };
  }
  const noteAt = note && noteSpot({ x: toX(pointer.x), y: toY(pointer.z) }, area, pointer.touch);
  const line = open ? [...path, ...(pointer ? [[pointer.x, pointer.z]] : [])].map(([x, z]) => `${toX(x)},${toY(z)}`).join(' ') : null;

  return (
    <div ref={rootRef} className="zone-draft" style={zoneColors(tool)} data-dragging={dragging || undefined} onPointerMove={onPointerMove} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      <svg className="zone-shapes" width="1" height="1" aria-hidden="true" focusable="false">
        {grid && (
          <>
            <pattern id={patternId} patternUnits="userSpaceOnUse" x={grid.x} y={grid.y} width={grid.side} height={grid.side}>
              <path className="zone-chunks" d={`M0 0H${grid.side}M0 0V${grid.side}`} />
            </pattern>
            <path d={d} fill={`url(#${patternId})`} />
          </>
        )}
        {zone && (
          <g className="zone-shape zone-live">
            <clipPath id={clipId}>
              <path d={d} />
            </clipPath>
            <path className="zone-fill" d={d} fillOpacity={0.2} />
            <g className="zone-glow" clipPath={`url(#${clipId})`}>
              <path d={d} strokeWidth={28} />
              <path d={d} strokeWidth={14} />
            </g>
            <path className="zone-halo" d={d} strokeWidth={6.5} />
            <path className="zone-line" d={d} strokeWidth={3} />
            <path className="zone-march" d={d} strokeWidth={3} />
          </g>
        )}
        {circle && <line className="zone-radius" x1={toX(circle.x + 0.5)} y1={toY(circle.z + 0.5)} x2={toX(circle.x + 0.5 + circle.area.r)} y2={toY(circle.z + 0.5)} />}
        {line && (
          <g className="zone-shape zone-live">
            <polygon className="zone-fill" points={line} fillOpacity={0.16} />
            <polyline className="zone-halo" points={line} strokeWidth={6.5} />
            <polyline className="zone-line" points={line} strokeWidth={3} />
          </g>
        )}
      </svg>

      {/* Lo que va puesto y todavía no se cierra. No se arrastra: los toques son para la siguiente esquina. */}
      {!tool.zone &&
        path.map(([x, z], i) => {
          const center = tool.mode === 'circle' ? 0.5 : 0;
          return <span key={i} className="zone-dot" data-close={i === 0 && canClose(tool) ? 'true' : undefined} style={{ left: toX(x + center), top: toY(z + center) }} aria-hidden="true" />;
        })}

      {done && (
        <Handle
          kind="move"
          x={px(done.x)}
          y={small ? toY(edge.z1) + MOVE_OUTSIDE_PX : pz(done.z)}
          label={t('Mover la zona. Está en X {x}, Z {z}', { x: done.x, z: done.z })}
          onPointerDown={(e) => start(e, (current, _p, by) => moveZone(current, by.x, by.z))}
          onKeyDown={keys((current, dx, dz) => moveZone(current, dx, dz))}
        >
          <Icon name="move" size={16} />
        </Handle>
      )}
      {circle &&
        done &&
        byHand &&
        [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, z], i) => {
          const at = { x: circle.x + 0.5 + x * circle.area.r, z: circle.z + 0.5 + z * circle.area.r };
          return (
            <Handle
              key={`e${i}`}
              kind="edge"
              x={toX(at.x)}
              y={toY(at.z)}
              label={t('Orilla del círculo. Radio {n}', { n: circle.area.r })}
              tabIndex={i === 0 ? 0 : -1}
              onPointerDown={(e) => start(e, moveEdge, at)}
              onKeyDown={keys((current, dx, dz) => setRadius(current, current.zone.area.r + dx - dz, current.zone))}
            />
          );
        })}
      {tool.mode === 'free' &&
        sideMiddles(corners, bpp).map(({ i, x, z }) => (
          <Handle
            key={`m${i}`}
            kind="add"
            x={toX(x)}
            y={toY(z)}
            label={t('Agregar una esquina entre la {a} y la {b}', { a: i, b: (i % corners.length) + 1 })}
            onPointerDown={(e) => start(e, (current, p) => pullSide(current, i, corners.length, p), { x, z })}
            onKeyDown={keys((current) => current)}
            onClick={(e) => e.detail === 0 && onChange((current) => insertCorner(current, i, { x, z }))}
          />
        ))}
      {corners.map(([x, z], i) => crowded && tool.corner !== i ? null : (
        <Handle
          key={`c${i}`}
          kind="corner"
          x={toX(x)}
          y={toY(z)}
          picked={tool.corner === i}
          label={t('Esquina {n}: X {x}, Z {z}', { n: i + 1, x, z })}
          onPointerDown={(e) => {
            start(e, (current, p) => moveCorner(current, i, p), { x, z });
            onChange((current) => pickCorner(current, i));
          }}
          onKeyDown={keys(
            (current, dx, dz) => nudgeCorner(current, i, dx, dz),
            // En un rectángulo no se quitan: la tecla deshace, como en el resto del mapa.
            tool.mode === 'free' ? (current) => removeCorner(current, i) : undefined,
          )}
        />
      ))}

      {note && (
        <span className="zone-note" style={{ left: noteAt.x, top: noteAt.y }} aria-hidden="true">
          <strong>{note.text}</strong>
          {note.more && <span>{note.more}</span>}
        </span>
      )}
    </div>
  );
}
