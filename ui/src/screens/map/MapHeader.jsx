// Encabezado del mapa: nombre del mundo, seed, spawn, generación fijada,
// cambio de dimensión, búsqueda (`search`: MapSearch) y "Agregar marcador".

import { Icon } from '../../map/icons.jsx';
import { DIM_LABELS } from '../../map/structure-types.mjs';

const DIMS = ['overworld', 'nether', 'end'];

export default function MapHeader({ world, spawn, dim, onDim, search, onAddMarker }) {
  return (
    <header className="map-header">
      <div className="map-title">
        <h1>{world.name}</h1>
        <div className="map-meta">
          <span>Semilla {world.seed}</span>
          <span>{spawn ? `Spawn ${spawn.x}, ${spawn.z}` : 'Spawn…'}</span>
          <span className="map-meta-lock">
            <Icon name="lock" size={12} />
            Mapa fijado a la generación {world.genVersion}
          </span>
        </div>
      </div>
      <div role="group" aria-label="Dimensión" className="map-dims" data-spot="dimensions">
        {DIMS.map((d) => (
          <button key={d} type="button" aria-pressed={dim === d} onClick={() => onDim(d)}>
            {DIM_LABELS[d]}
          </button>
        ))}
      </div>
      {search}
      <button type="button" className="map-btn-primary map-add-marker" title="Agregar marcador" onClick={onAddMarker}>
        <Icon name="plus" size={16} strokeWidth={2.2} />
        <span className="map-add-marker-label">Agregar marcador</span>
      </button>
    </header>
  );
}
