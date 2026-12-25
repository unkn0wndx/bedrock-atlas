// Encabezado del mapa: nombre del mundo, seed, spawn, generación fijada,
// cambio de dimensión, búsqueda (`search`: MapSearch) y "Agregar marcador".
// En un mundo hecho a mano no hay spawn: el que da la semilla no es el suyo.

import { Icon } from '../../map/icons.jsx';
import { DIM_LABELS } from '../../map/structure-types.mjs';
import { t } from '../../../../core/i18n/index.mjs';

const DIMS = ['overworld', 'nether', 'end'];

export default function MapHeader({ world, spawn, dim, onDim, search, onAddMarker }) {
  return (
    <header className="map-header">
      <div className="map-title">
        <h1>{world.name}</h1>
        <div className="map-meta">
          <span>{t('Semilla {seed}', { seed: world.seed })}</span>
          {!world.isCustomMap && <span>{spawn ? t('Spawn {x}, {z}', { x: spawn.x, z: spawn.z }) : t('Spawn…')}</span>}
          <span className="map-meta-lock">
            <Icon name="lock" size={12} />
            {t('Mapa fijado a la generación {genVersion}', { genVersion: world.genVersion })}
          </span>
        </div>
      </div>
      <div role="group" aria-label={t('Dimensión')} className="map-dims" data-spot="dimensions">
        {DIMS.map((d) => (
          <button key={d} type="button" aria-pressed={dim === d} onClick={() => onDim(d)}>
            {DIM_LABELS()[d]}
          </button>
        ))}
      </div>
      {search}
      <button type="button" className="map-btn-primary map-add-marker" title={t('Agregar marcador')} onClick={onAddMarker}>
        <Icon name="plus" size={16} />
        <span className="map-add-marker-label">{t('Agregar marcador')}</span>
      </button>
    </header>
  );
}
