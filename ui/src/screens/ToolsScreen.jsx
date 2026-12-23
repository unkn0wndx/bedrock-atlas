// Pantalla de herramientas: atajo por el Nether y chunks de slimes.
// Diseño: docs/design/canvas/Herramientas.dc.html. Cálculos: core/tools (docs/tools.md).
// Sirve sobre todo para escribir coordenadas (en Xbox no hay otra forma). Cada tarjeta tiene
// "Ver en el mapa": abre el mapa con esa herramienta y lo que tiene escrito (tool-handoff.mjs).
import { netherHandoff, slimeHandoff } from '../map/tool-handoff.mjs';
import NetherShortcutCard from './tools/NetherShortcutCard.jsx';
import SlimeChunksCard from './tools/SlimeChunksCard.jsx';
import { useWorldMarkers } from './tools/useWorldMarkers.js';
import './tools/tools.css';

function NoWorld({ onNavigate }) {
  return (
    <div className="tools">
      <header>
        <h1 className="tools-title">Herramientas</h1>
      </header>
      <section className="tools-card tools-empty" aria-labelledby="tools-empty-title">
        <h2 id="tools-empty-title" className="tools-card-title">Todavía no tienes un mundo abierto</h2>
        <p className="tools-card-lead">Agrega o abre uno en Mis mundos para usar tus marcadores en estos cálculos.</p>
        <button type="button" className="tools-button" onClick={() => onNavigate?.('worlds')}>
          Ir a Mis mundos
        </button>
      </section>
    </div>
  );
}

function WorldTools({ world, dataVersion, onNavigate }) {
  const { markers, loaded } = useWorldMarkers(world.id, dataVersion);
  const places = markers.filter((m) => m.dim === 'overworld');
  const portals = markers
    .filter((m) => m.category === 'portal')
    .map((m) => ({ id: m.id, name: m.name, x: m.x, z: m.z, dim: m.dim }));
  const base = places.find((m) => m.category === 'base') ?? places[0] ?? null;
  // Al llegar los marcadores, las tarjetas se vuelven a armar con ellos como valores iniciales.
  const key = `${world.id}:${loaded ? 'listo' : 'cargando'}`;

  return (
    <div className="tools">
      <header>
        <h1 className="tools-title">Herramientas</h1>
        <p className="tools-lead">
          Cálculos rápidos para {world.name}. Usan tus marcadores o las coordenadas que escribas.
        </p>
      </header>
      <div className="tools-cards">
        <NetherShortcutCard
          key={`nether:${key}`}
          places={places}
          portals={portals}
          onShowOnMap={onNavigate ? (points) => onNavigate('map', netherHandoff(world.id, points)) : undefined}
        />
        <SlimeChunksCard
          key={`slime:${key}`}
          start={base ? { x: base.x, z: base.z } : null}
          onShowOnMap={onNavigate ? (origin) => onNavigate('map', slimeHandoff(world.id, origin)) : undefined}
        />
      </div>
    </div>
  );
}

/**
 * @param {{ world: import('../../../core/api/contract.mjs').World|null,
 *           onNavigate?: (screen: string, params?: object) => void }} props
 */
export default function ToolsScreen({ world, onNavigate, dataVersion = 0 }) {
  if (!world) return <NoWorld onNavigate={onNavigate} />;
  return <WorldTools key={world.id} world={world} dataVersion={dataVersion} onNavigate={onNavigate} />;
}
