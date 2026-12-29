// "Seguir donde te quedaste": el pedazo de mapa que veías, con tus marcas y marcadores encima, y
// el botón para volver ahí. De un mundo que no se ha abierto, su spawn o su mapa real.

import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { formatTimeAgo } from '../../components/format.js';
import { mapPreview } from '../../components/map-image.js';
import { MarkerPinShape } from '../../map/MarkerBadge.jsx';
import { isMoved, toItem } from '../../map/marks.mjs';
import { PinImage } from '../../map/PinImage.jsx';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import { markPlace, placeText } from './home-data.mjs';
import { perLanguage, t } from '../../../../core/i18n/index.mjs';

/**
 * Más grande que la tarjeta: lo que sobra queda recortado, y no hay que calcularlo al cambiar de
 * tamaño. En una pantalla grande la tarjeta crece (home.css); lo que cuenta es la pantalla y no la
 * ventana, que se puede maximizar después.
 */
const SIZE = Math.max(window.screen.width, window.innerWidth) >= 1600 ? { width: 1880, height: 560 } : { width: 860, height: 420 };

/**
 * La última imagen: calcularla tarda un momento, y la tarjeta se quita y se pone al buscar y al ir
 * a otra pantalla.
 * @type {{ key: string, image: Awaited<ReturnType<typeof mapPreview>> }|null}
 */
let lastPreview = null;

/** @param {string} look  lo que cambia cómo se ve el mapa, además de la semilla */
function usePreview(world, view, look) {
  const key = view && [world.seed, world.genVersion, look, view.dim, view.cx, view.cz, view.bpp].join('|');
  const [made, setMade] = useState(lastPreview);
  useEffect(() => {
    if (!key || lastPreview?.key === key) {
      setMade(lastPreview);
      return undefined;
    }
    let alive = true;
    mapPreview(world, view, SIZE)
      .then((image) => {
        if (!alive) {
          URL.revokeObjectURL(image.url);
          return;
        }
        if (lastPreview) URL.revokeObjectURL(lastPreview.image.url);
        lastPreview = { key, image };
        setMade(lastPreview);
      })
      .catch(() => {}); // sin imagen se ve el fondo; el botón sirve igual
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return made?.key === key ? made.image : null;
}

/** Con miles de marcadores juntos no se distingue nada, y dibujarlos traba la pantalla. */
const MAX_PINS = 60;

/** Lo que se ve encima del mapa, lo más cercano al centro: { key, left, top } en píxeles desde ahí. */
function pinsOf(list, view) {
  return list
    .map((p) => ({ ...p, left: (p.x + 0.5 - view.cx) / view.bpp, top: (p.z + 0.5 - view.cz) / view.bpp }))
    .filter((p) => p.dim === view.dim && Math.abs(p.left) < SIZE.width / 2 && Math.abs(p.top) < SIZE.height / 2)
    .sort((a, b) => Math.hypot(a.left, a.top) - Math.hypot(b.left, b.top))
    .slice(0, MAX_PINS);
}

/** Dónde empieza el mapa de un mundo que no se ha abierto. */
const STARTS = perLanguage(() => ({ spawn: t('Empieza en el spawn'), map: t('Empieza con todo el mapa a la vista'), origin: t('Empieza en el centro: X 0, Z 0') }));

/** @param {{ settings: import('../../../../core/api/contract.mjs').Settings|null, dataVersion: number, [prop: string]: any }} props */
export default function ContinueCard({ world, settings, dataVersion, place, notes, onOpen }) {
  const { view, at, opened, start } = place;
  // Los datos del mapa real pueden llegar después, con la sincronización.
  const look = world.realMap && settings?.showRealMap !== false ? `${world.realMap.id}|${Boolean(world.isCustomMap)}|${dataVersion}` : '';
  const image = usePreview(world, view, look);
  const structures = view
    ? pinsOf(
        notes.marks
          .filter((m) => (m.status !== 'unchecked' || m.added || isMoved(m) || m.photos?.length) && m.status !== 'hidden')
          .map((m) => ({ ...toItem(m.type, m.predX, m.predZ, m), ...markPlace(m) })),
        view,
      )
    : [];
  const markers = view ? pinsOf(notes.markers.filter((m) => !m.hidden).map((m) => ({ key: m.id, marker: m, dim: m.dim, x: m.x, z: m.z })), view) : [];

  return (
    <section className="home-continue" aria-labelledby="inicio-seguir">
      <div className="home-map" onClick={onOpen}>
        <div className="home-map-art" aria-hidden="true">
          {image && <img src={image.url} alt="" draggable={false} style={{ left: `calc(50% + ${image.left}px)`, top: `calc(50% + ${image.top}px)`, width: image.width, height: image.height }} />}
          {structures.map((p) => (
            <span key={p.key} className="home-pin" style={{ left: `calc(50% + ${p.left}px)`, top: `calc(50% + ${p.top}px)` }}>
              <PinImage look={p} />
            </span>
          ))}
          {markers.map((p) => (
            <span key={p.key} className="home-marker" style={{ left: `calc(50% + ${p.left}px)`, top: `calc(50% + ${p.top}px)` }}>
              <MarkerPinShape marker={p.marker} />
            </span>
          ))}
        </div>
        <h2 id="inicio-seguir" className="home-map-title">
          {opened ? t('Seguir donde te quedaste') : view ? t('Tu mapa está listo') : t('Tu mapa')}
        </h2>
      </div>
      <div className="home-continue-foot">
        <p className="home-continue-text">
          <span className="strong">{opened ? placeText(view, notes.markers) : STARTS()[start]}</span>
          <span className="muted">
            {DIM_LABELS()[view?.dim ?? 'overworld']}
            {at ? `, ${formatTimeAgo(new Date(at))}` : ''}
          </span>
        </p>
        <button type="button" className="btn btn-primary" onClick={onOpen}>
          {opened ? t('Seguir en el mapa') : t('Abrir el mapa')}
          <Icon name="arrowRight" />
        </button>
      </div>
    </section>
  );
}
