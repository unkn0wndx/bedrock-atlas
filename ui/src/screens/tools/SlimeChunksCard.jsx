import { useMemo, useState } from 'react';
import {
  CHUNK_SIZE,
  SLIME_MAX_Y,
  chunkOf,
  isSlimeChunk,
  nearestSlimeChunk,
  parseCoordinate,
} from '../../../../core/tools/index.mjs';
import CoordFields from './CoordFields.jsx';
import { blocksAway } from './text.js';

// La cuadrícula: 15 chunks de oeste a este y 11 de norte a sur, con el tuyo en medio.
const HALF_COLS = 7;
const HALF_ROWS = 5;

/** Cuadrícula y chunk más cercano alrededor de un punto. */
function slimeView(x, z) {
  const here = chunkOf({ x, z });
  const cells = [];
  for (let dz = -HALF_ROWS; dz <= HALF_ROWS; dz++) {
    for (let dx = -HALF_COLS; dx <= HALF_COLS; dx++) {
      const cx = here.cx + dx;
      const cz = here.cz + dz;
      cells.push({ cx, cz, slime: isSlimeChunk(cx, cz), here: dx === 0 && dz === 0 });
    }
  }
  return { cells, inSlime: isSlimeChunk(here.cx, here.cz), nearest: nearestSlimeChunk({ x, z }) };
}

function cellTitle(c) {
  const x = c.cx * CHUNK_SIZE;
  const z = c.cz * CHUNK_SIZE;
  const range = `X ${x} a ${x + CHUNK_SIZE - 1}, Z ${z} a ${z + CHUNK_SIZE - 1}`;
  return c.slime ? `${range} · con slimes` : range;
}

/**
 * Tarjeta "Chunks de slimes".
 * @param {{ start: { x: number, z: number }|null,
 *           onShowOnMap?: (origin: { x: number, z: number }|null) => void }} props
 *   start: punto inicial (p. ej. tu base). onShowOnMap: "Ver en el mapa" con el punto escrito
 *   (null si está mal escrito).
 */
export default function SlimeChunksCard({ start, onShowOnMap }) {
  const [point, setPoint] = useState(() => ({
    x: start ? String(start.x) : '0',
    z: start ? String(start.z) : '0',
  }));
  const x = parseCoordinate(point.x);
  const z = parseCoordinate(point.z);
  const view = useMemo(() => (x === null || z === null ? null : slimeView(x, z)), [x, z]);

  return (
    <section className="tools-card tools-card--slime" aria-labelledby="tools-slime-title">
      <div>
        <h2 id="tools-slime-title" className="tools-card-title">Chunks de slimes</h2>
        <p className="tools-card-lead">
          En Bedrock son los mismos en todos los mundos. Los slimes aparecen debajo de Y {SLIME_MAX_Y}.
        </p>
      </div>

      <CoordFields x={point.x} z={point.z} onChange={(field, value) => setPoint((p) => ({ ...p, [field]: value }))} />

      {view ? (
        <>
          <div
            className="tools-grid"
            role="img"
            aria-label="Cuadrícula de chunks alrededor del punto; los verdes tienen slimes"
          >
            {view.cells.map((c) => (
              <span
                key={`${c.cx},${c.cz}`}
                className={`tools-cell${c.slime ? ' tools-cell--slime' : ''}${c.here ? ' tools-cell--here' : ''}`}
                title={cellTitle(c)}
              />
            ))}
          </div>
          <div className="tools-legend">
            <span className="tools-legend-item">
              <span className="tools-swatch tools-swatch--slime" />
              Chunk de slimes
            </span>
            <span className="tools-legend-item">
              <span className="tools-swatch tools-swatch--here" />
              Donde estás
            </span>
            <span>1 cuadro = 16 × 16 bloques</span>
          </div>
          <p className="tools-hint">
            {view.inSlime ? 'Estás en un chunk de slimes.' : 'Tu chunk no tiene slimes.'}{' '}
            {view.nearest ? (
              view.inSlime ? (
                <>
                  Empieza en <strong>X {view.nearest.x}, Z {view.nearest.z}</strong>.
                </>
              ) : (
                <>
                  El más cercano empieza en <strong>X {view.nearest.x}, Z {view.nearest.z}</strong>,{' '}
                  {blocksAway(Math.round(view.nearest.distance))}.
                </>
              )
            ) : (
              'No hay ninguno cerca.'
            )}
          </p>
        </>
      ) : (
        <p className="tools-hint">Escribe X y Z para ver los chunks de alrededor.</p>
      )}

      {onShowOnMap && (
        <div className="tools-actions">
          <button
            type="button"
            className="tools-button tools-button--secondary"
            onClick={() => onShowOnMap(x === null || z === null ? null : { x, z })}
          >
            Ver en el mapa
          </button>
        </div>
      )}
    </section>
  );
}
