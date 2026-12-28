// El recuadro de "Marcar varias": se arrastra sobre el mapa para elegir lo que queda adentro o, si ya
// estaba todo elegido, para soltarlo. Mientras se arrastra, los pines de adentro ya se ven como van a
// quedar y la etiqueta dice cuántos son. Qué cambia lo calcula pick-tool.mjs; MapView.jsx le pasa los
// movimientos del puntero, con Mayús o con el botón "Elegir" prendido.
// Estilos en screens/map/pick.css.

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatNumber, perLanguage, t } from '../../../core/i18n/index.mjs';
import { Icon, StructureIcon } from './icons.jsx';
import { boxEffect, boxOf, itemsInBox } from './pick-tool.mjs';
import { screenToWorld, worldToScreen } from './view.mjs';

/** Tipos que caben en la etiqueta; los demás ya se ven en el mapa. */
const TYPES_IN_LABEL = 3;
/** Lo que mide la etiqueta: arriba del recuadro, salvo que no quepa. */
const LABEL_ROOM_PX = 52;
const LABEL_HALF_PX = 96;
const NOTHING = [];

/**
 * El recuadro que se está arrastrando. Una esquina se queda en su bloque: si el mapa se acerca a medio
 * camino, sigue encerrando lo mismo.
 * @param {{
 *   view: import('./view.mjs').View,
 *   objects: import('./pin-layout.mjs').MapObject[],
 *   keys: Set<string>,
 *   onBox: (items: import('./marks.mjs').StructureItem[]) => void,
 * }} opts  keys: las elegidas. onBox: se soltó con esas adentro
 * @returns {{ keys: Set<string>, shape: import('./pick-tool.mjs').Box|null, effect: ReturnType<typeof boxEffect>|null,
 *   start: (p: { x: number, y: number }) => void, move: (p: { x: number, y: number }) => void, end: (keep?: boolean) => void }}
 *   keys: las que hay que dibujar como elegidas ahora mismo. Los puntos van en pixeles del mapa. end(false): se
 *   canceló (un segundo dedo, el sistema lo cortó) y no cambia nada
 */
export function usePickBox({ view, objects, keys, onBox }) {
  /** `from`, la primera esquina, en bloques; `to`, la otra, en pixeles. */
  const [drag, setDrag] = useState(null);
  const latest = useRef(null);
  latest.current = { view, objects, onBox };
  const dragRef = useRef(null);
  const frameRef = useRef(0);

  const shape = useMemo(() => drag && shapeOf(drag, view), [drag, view]);
  const inside = shape ? itemsInBox(objects, view, shape) : NOTHING;
  // Mientras adentro queden las mismas, los pines no se vuelven a dibujar.
  const insideId = inside.map((it) => it.key).join(';');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const effect = useMemo(() => (drag ? boxEffect(keys, inside) : null), [Boolean(drag), keys, insideId]);

  const api = useMemo(() => {
    const show = (next) => {
      dragRef.current = next;
      if (frameRef.current) return;
      frameRef.current = requestAnimationFrame(() => {
        frameRef.current = 0;
        setDrag(dragRef.current);
      });
    };
    const close = () => {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = 0;
      dragRef.current = null;
      setDrag(null);
    };
    return {
      start: (p) => show({ from: screenToWorld(latest.current.view, p.x, p.y), to: p }),
      move: (p) => dragRef.current && show({ ...dragRef.current, to: p }),
      end(keep = true) {
        const last = dragRef.current;
        close();
        if (!last || !keep) return; // sin `last`: se canceló con Esc
        const { view: v, objects: list, onBox: done } = latest.current;
        const items = itemsInBox(list, v, shapeOf(last, v));
        if (items.length) done(items);
      },
    };
  }, []);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);
  // Esc suelta el recuadro sin cambiar nada; todavía no es para la herramienta.
  const dragging = Boolean(drag);
  useEffect(() => {
    if (!dragging) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      api.end(false);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [dragging, api]);

  return { ...api, shape, effect, keys: effect?.keys ?? keys };
}

function shapeOf({ from, to }, view) {
  const a = worldToScreen(view, from.x, from.z);
  return boxOf({ x: a.sx, y: a.sy }, to);
}

/** @param {{ box: ReturnType<typeof usePickBox>, width: number }} props  width: lo que mide el mapa */
export function PickBox({ box, width }) {
  const { shape, effect } = box;
  if (!shape || !effect) return null;
  const { x0, y0, x1, y1 } = shape;
  const { drop, count, types } = effect;
  const middle = Math.max(LABEL_HALF_PX, Math.min((x0 + x1) / 2, width - LABEL_HALF_PX));
  const above = y0 >= LABEL_ROOM_PX;
  const rect = { x: 1.5, y: 1.5, width: Math.max(0, x1 - x0 - 3), height: Math.max(0, y1 - y0 - 3) };
  return (
    <div className="pick-box" data-drop={drop || undefined} aria-hidden="true">
      <svg style={{ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }}>
        <rect className="pick-box-halo" {...rect} />
        <rect className="pick-box-line" {...rect} />
      </svg>
      <span className="pick-box-label" data-side={above ? 'above' : 'below'} style={{ left: middle, top: above ? y0 : y1 }}>
        <strong>{count ? `${drop ? '−' : '+'}${formatNumber(count)}` : '0'}</strong>
        {types.slice(0, TYPES_IN_LABEL).map((r) => (
          <span key={r.type}>
            <StructureIcon type={r.type} size={16} />
            {formatNumber(r.count)}
          </span>
        ))}
        {types.length > TYPES_IN_LABEL && <span>…</span>}
      </span>
    </div>
  );
}

const DRAGS = perLanguage(() => [
  { id: 'move', icon: 'drag_move', label: t('Mover||arrastrar'), title: t('Arrastrar mueve el mapa') },
  { id: 'box', icon: 'drag_box', label: t('Elegir||arrastrar'), title: t('Arrastrar encierra estructuras para elegirlas') },
]);

/** Sobre el mapa: qué hace arrastrar. Con el dedo no hay Mayús, así que es la forma de encerrar varias. */
export function PickDragSwitch({ drag, onDrag }) {
  return (
    <div className="pick-drag" role="group" aria-label={t('Al arrastrar en el mapa')} data-map-overlay>
      {DRAGS().map((d) => (
        <button key={d.id} type="button" aria-pressed={drag === d.id} title={d.title} onClick={() => onDrag(d.id)}>
          <Icon name={d.icon} size={18} />
          {d.label}
        </button>
      ))}
    </div>
  );
}
