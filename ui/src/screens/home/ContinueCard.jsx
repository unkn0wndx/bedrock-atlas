// "Seguir donde te quedaste": el pedazo de mapa que veías, con tus marcas y marcadores encima, y
// el botón para volver ahí. De un mundo que no se ha abierto, su spawn.

import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { formatTimeAgo } from '../../components/format.js';
import { mapPreview } from '../../components/map-image.js';
import { StructureIcon } from '../../map/icons.jsx';
import { MarkerPinShape } from '../../map/MarkerBadge.jsx';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import { markPlace, placeText } from './home-data.mjs';

/** Más grande que la tarjeta: lo que sobra queda recortado, y no hay que calcularlo al cambiar de tamaño. */
const SIZE = { width: 860, height: 420 };

function usePreview(world, view) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    if (!view) return undefined;
    let alive = true;
    let url = null;
    setImage(null);
    mapPreview(world, view, SIZE)
      .then((made) => {
        url = made.url;
        if (alive) setImage(made);
        else URL.revokeObjectURL(url);
      })
      .catch(() => {}); // sin imagen se ve el fondo; el botón sirve igual
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world.seed, world.genVersion, view?.dim, view?.cx, view?.cz, view?.bpp]);
  return image;
}

/** Lo que se ve encima del mapa: { key, left, top } en píxeles desde el centro. */
function pinsOf(list, view) {
  return list
    .map((p) => ({ ...p, left: (p.x + 0.5 - view.cx) / view.bpp, top: (p.z + 0.5 - view.cz) / view.bpp }))
    .filter((p) => p.dim === view.dim && Math.abs(p.left) < SIZE.width / 2 && Math.abs(p.top) < SIZE.height / 2);
}

export default function ContinueCard({ world, place, notes, onOpen }) {
  const { view, at, opened } = place;
  const image = usePreview(world, view);
  const structures = view
    ? pinsOf(
        notes.marks.filter((m) => m.status !== 'unchecked').map((m) => ({ key: `${m.type}|${m.predX}|${m.predZ}`, type: m.type, status: m.status, ...markPlace(m) })),
        view,
      )
    : [];
  const markers = view ? pinsOf(notes.markers.map((m) => ({ key: m.id, marker: m, dim: m.dim, x: m.x, z: m.z })), view) : [];

  return (
    <section className="home-continue" aria-labelledby="inicio-seguir">
      <div className="home-map" onClick={onOpen}>
        <div className="home-map-art" aria-hidden="true">
          {image && <img src={image.url} alt="" draggable={false} style={{ left: `calc(50% + ${image.left}px)`, top: `calc(50% + ${image.top}px)`, width: image.width, height: image.height }} />}
          {structures.map((p) => (
            <span key={p.key} className="home-pin" data-status={p.status} style={{ left: `calc(50% + ${p.left}px)`, top: `calc(50% + ${p.top}px)` }}>
              <StructureIcon type={p.type} size={16} />
            </span>
          ))}
          {markers.map((p) => (
            <span key={p.key} className="home-marker" style={{ left: `calc(50% + ${p.left}px)`, top: `calc(50% + ${p.top}px)` }}>
              <MarkerPinShape marker={p.marker} />
            </span>
          ))}
        </div>
        <h2 id="inicio-seguir" className="home-map-title">
          {opened ? 'Seguir donde te quedaste' : 'Tu mapa está listo'}
        </h2>
      </div>
      <div className="home-continue-foot">
        <p className="home-continue-text">
          <span className="strong">{opened ? placeText(view, notes.markers) : 'Empieza en el spawn'}</span>
          <span className="muted">
            {DIM_LABELS[view?.dim ?? 'overworld']}
            {at ? `, ${formatTimeAgo(new Date(at))}` : ''}
          </span>
        </p>
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          {opened ? 'Seguir en el mapa' : 'Abrir el mapa'}
          <Icon name="arrowRight" strokeWidth={2.2} />
        </button>
      </div>
    </section>
  );
}
