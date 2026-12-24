// Los íconos sobre el mapa: estructuras, grupos de estructuras, marcadores del usuario y spawn.
//
// Dónde va cada uno lo calcula pin-layout.mjs. Con pocos a la vista cada uno es un botón; con
// muchos se dibujan en un lienzo (PinCanvas.jsx) y solo son botones el que está bajo el cursor,
// el elegido y el que tiene el foco del teclado. Para el usuario responden igual.
//
// - Los marcadores siempre son botones y van encima: ninguna estructura los tapa ni entran en
//   un grupo.
// - Teclado: una sola parada de Tab. Las flechas pasan al ícono más cercano hacia ese lado (y el
//   mapa se mueve si no se ve), Enter lo elige (y el foco pasa al panel) o abre el grupo.

import { memo, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Glyph, StructureIcon } from './icons.jsx';
import { MarkerPinShape } from './MarkerBadge.jsx';
import { markerStyle } from './marker-style.mjs';
import PinCanvas from './PinCanvas.jsx';
import { canvasMode, groupName, groupSummary, markerFace, markerTilts, nearestTo, nextInDirection, objectAt, pinName, worldPx } from './pin-layout.mjs';
import { PIN_ICON_PX, groupSize, ringParts } from './pin-sprites.mjs';
import { statusLabel, typeInfo } from './structure-types.mjs';
import { inRect, visibleRect } from './view.mjs';
import './pins.css';
import { t } from '../../../core/i18n/index.mjs';

/** Margen con el que se preparan los íconos: mover el mapa menos que esto no arma otros. */
const READY_MARGIN_PX = 140;
/** Lo mínimo que tiene que estar listo alrededor de la vista (medio pin y su contorno). */
const NEED_MARGIN_PX = 40;
const structureId = (key) => `s|${key}`;
const markerId = (id) => `m|${id}`;

const StructurePin = memo(
  function StructurePin({ item, left, top, selected, onPick }) {
    return (
      <button
        type="button"
        tabIndex={-1}
        className="map-pin"
        style={{ left, top }}
        aria-label={pinName(item)}
        aria-pressed={selected}
        data-pin={structureId(item.key)}
        data-orphan={item.orphan ? 'true' : undefined}
        data-x={item.x}
        data-z={item.z}
        onClick={(e) => onPick(item, e)}
      >
        <span className="map-pin-face" data-status={item.status}>
          <StructureIcon type={item.type} size={PIN_ICON_PX} tight />
          {item.ship && item.status !== 'missing' && <span className="map-ship-mark" />}
        </span>
      </button>
    );
  },
  (a, b) =>
    a.left === b.left &&
    a.top === b.top &&
    a.selected === b.selected &&
    a.onPick === b.onPick &&
    a.item.key === b.item.key &&
    a.item.x === b.item.x &&
    a.item.z === b.item.z &&
    a.item.status === b.item.status &&
    a.item.orphan === b.item.orphan &&
    a.item.ship === b.item.ship,
);

/** Aro del grupo repartido por estado, igual que drawGroup en pin-sprites.mjs. */
function ringOf(members) {
  const stops = ringParts(members).map((p) => `var(--ring-${p.status}) ${p.from * 100}% ${p.to * 100}%`);
  return `conic-gradient(${stops.join(', ')})`;
}

const sameMembers = (a, b) =>
  a.length === b.length && a.every((m, i) => m.key === b[i].key && m.status === b[i].status && m.orphan === b[i].orphan);

const GroupPin = memo(
  function GroupPin({ group, left, top, onOpen }) {
    return (
      <button
        type="button"
        tabIndex={-1}
        className="map-group"
        style={{ left, top }}
        aria-label={groupName(group)}
        data-pin={structureId(group.id)}
        data-orphan={group.members.some((m) => m.orphan) ? 'true' : undefined}
        data-x={group.item.x}
        data-z={group.item.z}
        onClick={() => onOpen(group)}
      >
        <span className="map-group-face" style={{ '--group-size': `${groupSize(group.members.length)}px`, '--group-ring': ringOf(group.members) }}>
          {group.members.length}
        </span>
        <span className="map-group-label" aria-hidden="true">
          {groupSummary(group.members)}
        </span>
      </button>
    );
  },
  (a, b) => a.left === b.left && a.top === b.top && a.onOpen === b.onOpen && a.group.id === b.group.id && sameMembers(a.group.members, b.group.members),
);

const MarkerPin = memo(function MarkerPin({ marker, left, top, tilt, selected, crowded, onPick }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className="map-marker"
      style={{ left, top, '--marker-color': markerStyle(marker).color }}
      aria-label={t('Mi marcador: {name}, X {x}, Z {z}', { name: marker.name, x: marker.x, z: marker.z })}
      aria-pressed={selected}
      data-fanned={tilt === undefined ? undefined : 'true'}
      data-crowded={crowded && tilt === undefined ? 'true' : undefined}
      data-pin={markerId(marker.id)}
      data-x={marker.x}
      data-z={marker.z}
      data-marker-id={marker.id}
      onClick={(e) => onPick(marker, e)}
    >
      <MarkerPinShape marker={marker} tilt={tilt} />
      <span className="map-marker-label" aria-hidden="true">
        {marker.name}
      </span>
    </button>
  );
});

/** Los botones. Aparte y con memo: al mover el mapa solo cambia el transform del contenedor. */
const Buttons = memo(function Buttons({ objects, markers, tilts, crowded, ax, ay, bpp, selection, onPickItem, onPickMarker, onOpenGroup }) {
  const selectedKey = selection?.kind === 'structure' ? selection.key : null;
  const selectedId = selection?.kind === 'marker' ? selection.id : null;
  return (
    <>
      <div className="map-pins-structures">
        {objects.map((o) =>
          o.kind === 'group' ? (
            <GroupPin key={o.id} group={o} left={o.x - ax} top={o.y - ay} onOpen={onOpenGroup} />
          ) : (
            <StructurePin key={o.id} item={o.item} left={o.x - ax} top={o.y - ay} selected={o.id === selectedKey} onPick={onPickItem} />
          ),
        )}
      </div>
      {markers.map((m) => (
        <MarkerPin
          key={m.id}
          marker={m}
          left={worldPx(m.x, bpp) - ax}
          top={worldPx(m.z, bpp) - ay}
          tilt={tilts.get(m)}
          selected={m.id === selectedId}
          crowded={crowded.has(m.id)}
          onPick={onPickMarker}
        />
      ))}
    </>
  );
});

/** Área (en bloques) para la que ya están listos los íconos; solo cambia cuando la vista se sale. */
function useReadyRect(view) {
  const ref = useRef(null);
  if (!view.width) return null;
  const need = visibleRect(view, NEED_MARGIN_PX);
  const r = ref.current;
  if (!r || r.bpp !== view.bpp || need.x0 < r.x0 || need.z0 < r.z0 || need.x1 > r.x1 || need.z1 > r.z1) {
    ref.current = { ...visibleRect(view, READY_MARGIN_PX), bpp: view.bpp };
  }
  return ref.current;
}

const NOTHING = [];

/**
 * @param {object} props
 * @param {import('./view.mjs').View} props.view
 * @param {{x: number, z: number}} props.anchor  bloque respecto al que se ubican los botones
 * @param {import('./pin-layout.mjs').MapObject[]} props.objects  de layoutPins, a view.bpp
 * @param {(item: import('./marks.mjs').StructureItem, e: MouseEvent) => void} props.onPickItem
 * @param {(marker: object, e: MouseEvent) => void} props.onPickMarker
 * @param {(group: import('./pin-layout.mjs').MapObject) => void} props.onOpenGroup
 * @param {(e: KeyboardEvent) => void} props.onMapKey  teclas del mapa (+, -, Inicio, Esc)
 * @param {(x: number, z: number) => void} props.onReveal  mueve el mapa si ese bloque no se ve
 * @param {() => void} props.onLeave  lo que tenía el foco ya no existe: el foco vuelve al mapa
 * @param {React.ReactNode} props.children  lo que va encima, en el mismo contenedor que se mueve
 */
export default function PinLayer({ ref, view, anchor, objects, markers, spawn, selection, onPickItem, onPickMarker, onOpenGroup, onMapKey, onReveal, onLeave, children }) {
  const { bpp } = view;
  const rect = useReadyRect(view);
  const layerRef = useRef(null);
  const [hoverKey, setHoverKey] = useState(null);
  /** Ícono con el foco del teclado (data-pin) o null. */
  const [activeId, setActiveId] = useState(null);
  const lastActiveRef = useRef(null);
  const wasCanvasRef = useRef(false);

  const ax = anchor.x / bpp;
  const ay = anchor.z / bpp;
  const px = (x) => worldPx(x, bpp) - ax;
  const pz = (z) => worldPx(z, bpp) - ay;

  const selectedKey = selection?.kind === 'structure' ? selection.key : null;
  const activeKey = activeId?.startsWith('s|') ? activeId.slice(2) : null;

  // --- Qué se ve y cómo --------------------------------------------------------------

  const ready = useMemo(() => {
    if (!rect) return NOTHING;
    const inside = (o) => inRect(rect, o.x * bpp, o.y * bpp) || (o.kind === 'pin' && o.item.moved && inRect(rect, o.item.predX, o.item.predZ));
    return objects.filter(inside);
  }, [objects, rect, bpp]);
  const canvas = canvasMode(ready.length, wasCanvasRef.current);
  wasCanvasRef.current = canvas;

  const asButtons = useMemo(() => {
    const special = (o) => o.id === selectedKey || o.id === activeKey || o.id === hoverKey;
    if (canvas) return objects.filter(special);
    if (!activeKey || ready.some((o) => o.id === activeKey)) return ready;
    // El que tiene el foco sigue ahí aunque el mapa se haya movido; si no, el foco se perdería.
    return [...ready, ...objects.filter((o) => o.id === activeKey)];
  }, [canvas, ready, objects, selectedKey, activeKey, hoverKey]);
  const skip = useMemo(() => new Set(asButtons.map((o) => o.id)), [asButtons]);

  const readyMarkers = useMemo(
    () => (rect ? markers.filter((m) => inRect(rect, m.x, m.z) || markerId(m.id) === activeId) : NOTHING),
    [markers, rect, activeId],
  );
  const tilts = useMemo(() => markerTilts(markers, bpp), [markers, bpp]);
  // Marcadores con una estructura justo debajo: su zona tocable termina antes de la punta, para
  // que la estructura también se pueda tocar.
  const crowded = useMemo(() => {
    const out = new Set();
    for (const m of readyMarkers) if (objectAt(ready, worldPx(m.x, bpp), worldPx(m.z, bpp) + 6, 22)) out.add(m.id);
    return out;
  }, [ready, readyMarkers, bpp]);

  const moved = useMemo(() => ready.filter((o) => o.kind === 'pin' && o.item.moved), [ready]);
  const selectedPin = selectedKey ? asButtons.find((o) => o.id === selectedKey && o.kind === 'pin') : null;

  // --- Cursor ---------------------------------------------------------------------------

  const stateRef = useRef(null);
  stateRef.current = { view, objects, ready, markers, tilts, canvas, selection };

  useImperativeHandle(
    ref,
    () => ({
      /** Lo dibujado en el lienzo bajo un pixel del mapa; null si ahí hay botones o nada. */
      objectAt(sx, sy) {
        const s = stateRef.current;
        if (!s.canvas) return null;
        const v = s.view;
        return objectAt(s.ready, sx + v.cx / v.bpp - v.width / 2, sy + v.cz / v.bpp - v.height / 2);
      },
      hover: (o) => setHoverKey(o?.id ?? null),
      /** El foco del teclado al ícono elegido; false si no está en el mapa. */
      focusSelected() {
        const stop = stops().find((o) => o.id === selectedId());
        if (stop) goTo(stop);
        return Boolean(stop);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onReveal],
  );

  // --- Teclado ----------------------------------------------------------------------------

  function stops() {
    const s = stateRef.current;
    return [
      ...s.objects.map((o) => ({ id: structureId(o.id), x: o.x, y: o.y })),
      // De un marcador cuenta el centro de su cara, que es lo que se ve; no su punta.
      ...s.markers.map((m) => {
        const face = markerFace(s.tilts.get(m) ?? 0);
        return { id: markerId(m.id), x: worldPx(m.x, s.view.bpp) + face.x, y: worldPx(m.z, s.view.bpp) + face.y };
      }),
    ];
  }

  function selectedId() {
    const sel = stateRef.current.selection;
    return sel && (sel.kind === 'marker' ? markerId(sel.id) : structureId(sel.key));
  }

  function goTo(stop) {
    const s = stateRef.current;
    setActiveId(stop.id);
    onReveal(Math.floor(stop.x * s.view.bpp), Math.floor(stop.y * s.view.bpp));
  }

  /** Por dónde entra el foco: donde se quedó, lo elegido o lo más cercano al centro. */
  function enter() {
    const v = stateRef.current.view;
    const cx = v.cx / v.bpp;
    const cy = v.cz / v.bpp;
    const seen = stops().filter((o) => Math.abs(o.x - cx) < v.width / 2 - 14 && Math.abs(o.y - cy) < v.height / 2 - 14);
    const selId = selectedId();
    const target = seen.find((o) => o.id === selId) ?? seen.find((o) => o.id === lastActiveRef.current) ?? nearestTo(seen, cx, cy) ?? nearestTo(stops(), cx, cy);
    if (target) goTo(target);
  }

  function onKeyDown(e) {
    const from = e.target.closest?.('[data-pin]')?.dataset.pin;
    if (!from || e.ctrlKey || e.altKey || e.metaKey) return;
    // i18n: no se ve
    if (!e.key.startsWith('Arrow')) {
      if (e.key !== 'Enter' && e.key !== ' ') onMapKey(e);
      return;
    }
    e.preventDefault();
    const next = nextInDirection(stops(), from, e.key);
    if (next) goTo(next);
  }

  function onFocus(e) {
    const id = e.target.dataset?.pin;
    if (!id) return;
    lastActiveRef.current = id;
    setActiveId(id);
  }

  function onBlur(e) {
    if (!e.target.dataset?.pin || e.relatedTarget?.dataset?.pin) return;
    // Si la que perdió el foco es la ventana, el ícono lo conserva para cuando vuelva.
    if (document.activeElement === e.target) return;
    setActiveId(null);
  }

  // Lleva el foco al ícono activo. Si dejó de existir porque ahora está en un grupo (o el grupo
  // se abrió), pasa a lo que lo representa; si ya no está en el mapa, vuelve al mapa.
  useLayoutEffect(() => {
    if (!activeId) return;
    const el = layerRef.current.querySelector(`[data-pin="${CSS.escape(activeId)}"]`);
    if (el) {
      if (document.activeElement !== el) el.focus({ preventScroll: true });
      return;
    }
    const home = activeKey ? objects.find((o) => o.members.some((m) => m.key === activeKey)) : null;
    if (home) {
      setActiveId(structureId(home.id));
      return;
    }
    setActiveId(null);
    onLeave();
  }, [activeId, activeKey, objects, asButtons, readyMarkers, onLeave]);

  const move = { transform: `translate3d(${view.width / 2 - (view.cx - anchor.x) / bpp}px, ${view.height / 2 - (view.cz - anchor.z) / bpp}px, 0)` };
  const total = objects.length + markers.length;

  return (
    <>
      <div className="map-pins" style={move}>
        {moved.length > 0 && (
          <svg className="map-moved-lines" width="1" height="1" aria-hidden="true" focusable="false">
            {moved.map((o) => (
              <g key={o.id}>
                <line x1={px(o.item.predX)} y1={pz(o.item.predZ)} x2={px(o.item.x)} y2={pz(o.item.z)} />
                <circle cx={px(o.item.predX)} cy={pz(o.item.predZ)} r="4" />
              </g>
            ))}
          </svg>
        )}
        {spawn && rect && inRect(rect, spawn.x, spawn.z) && (
          <span className="map-spawn" role="img" aria-label={spawn.label} style={{ left: px(spawn.x), top: pz(spawn.z) }}>
            <Glyph d="M12 2v5M12 17v5M2 12h5M17 12h5M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" size={26} strokeWidth={2.2} />
          </span>
        )}
      </div>

      {canvas && <PinCanvas view={view} objects={ready} skip={skip} />}

      <div ref={layerRef} role="application" aria-label={t('Íconos del mapa')} onKeyDown={onKeyDown} onFocus={onFocus} onBlur={onBlur}>
        {total > 0 && (
          <button type="button" className="map-pins-entry" tabIndex={activeId ? -1 : 0} onFocus={enter} onClick={enter}>
            {t('Recorrer estructuras y marcadores con las flechas')}
          </button>
        )}
        <div className="map-pins" style={move}>
          <Buttons
            objects={asButtons}
            markers={readyMarkers}
            tilts={tilts}
            crowded={crowded}
            ax={ax}
            ay={ay}
            bpp={bpp}
            selection={selection}
            onPickItem={onPickItem}
            onPickMarker={onPickMarker}
            onOpenGroup={onOpenGroup}
          />
          {selectedPin && (
            <span className="map-pin-label" style={{ left: selectedPin.x - ax, top: selectedPin.y - ay }} aria-hidden="true">
              {typeInfo(selectedPin.item.type).label} · {selectedPin.item.orphan ? t('Huérfana') : statusLabel(selectedPin.item.status)}
            </span>
          )}
          {children}
        </div>
      </div>
    </>
  );
}
