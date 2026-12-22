// Botones de capas encima del mapa (Aldeas, Templos e iglús, …, Mis marcadores, Poco confiables).

export default function LayerChips({ groups, layers, onToggle, tooFar }) {
  const regular = groups.filter((g) => g.defaultOn);
  const extra = groups.filter((g) => !g.defaultOn);
  return (
    <div className="map-chips" data-map-overlay role="group" aria-label="Capas del mapa">
      {regular.map((g) => (
        <button key={g.id} type="button" className="map-chip" aria-pressed={Boolean(layers[g.id])} onClick={() => onToggle(g.id)}>
          {g.label}
        </button>
      ))}
      <button type="button" className="map-chip map-chip-markers" aria-pressed={Boolean(layers.markers)} onClick={() => onToggle('markers')}>
        Mis marcadores
      </button>
      {extra.map((g) => (
        <button
          key={g.id}
          type="button"
          className="map-chip map-chip-extra"
          aria-pressed={Boolean(layers[g.id])}
          title={g.unreliable ? 'Geodas, lagos de lava y barrancos: el motor los calcula, pero a veces no coinciden con el juego' : undefined}
          onClick={() => onToggle(g.id)}
        >
          {g.label}
        </button>
      ))}
      {tooFar && <span className="map-chips-hint">Acércate para ver más estructuras</span>}
    </div>
  );
}
