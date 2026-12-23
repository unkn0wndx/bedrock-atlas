// Mis mundos (docs/design/canvas/Mundos.dc.html): tarjetas con versión fijada y progreso,
// aviso de generación más nueva y mundos encontrados en esta PC. También exportar e importar
// un mundo como archivo .atlas.json.
// En el teléfono no hay mundos de la PC ni archivos: solo se agregan escribiendo la seed.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { useCapabilities } from '../api/capabilities.js';
import { compareVersions, loadGenVersions, newerGenFor } from '../api/generations.js';
import Icon from '../components/Icon.jsx';
import WorldThumbnail from '../components/WorldThumbnail.jsx';
import { PLATFORM_LABELS, capitalize, countInWords, formatBytes, formatDaysAgo, plural, reviewProgress } from '../components/format.js';
import AddXboxWorldDialog from './dialogs/AddXboxWorldDialog.jsx';
import { useWorldExport } from './dialogs/ExportWorldDialog.jsx';
import GenChangeDialog from './dialogs/GenChangeDialog.jsx';
import { useWorldImport } from './dialogs/ImportWorldDialog.jsx';
import WorldFileIcon from './dialogs/WorldFileIcon.jsx';

/**
 * @param {{
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   currentWorldId: string|null,
 *   onOpenWorld: (id: string) => void,
 *   onNavigate: (screen: string, params?: object) => void,
 *   onWorldsChanged: () => Promise<unknown>|void,
 * }} props
 */
export default function WorldsScreen({ worlds, currentWorldId, onOpenWorld, onWorldsChanged }) {
  const caps = useCapabilities();
  const [genVersions, setGenVersions] = useState(null);
  const [newestGen, setNewestGen] = useState(null);
  const [detected, setDetected] = useState(null);
  const [detectError, setDetectError] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [adding, setAdding] = useState({}); // sourceFolder → 'adding' | 'added' | { error }
  const [xboxOpen, setXboxOpen] = useState(false);
  const [genChange, setGenChange] = useState(null);
  const [changed, setChanged] = useState({}); // worldId → generación a la que se acaba de cambiar
  const [message, setMessage] = useState('');
  const pcHeadingRef = useRef(null);
  const exporter = useWorldExport();
  const importer = useWorldImport({
    worlds,
    onOpenWorld,
    onImported: async (result) => {
      setMessage(result.mode === 'merge' ? `Unimos el archivo con ${result.world.name}.` : `Agregamos ${result.world.name} a tus mundos.`);
      await onWorldsChanged?.();
    },
  });

  useEffect(() => {
    loadGenVersions()
      .then(setGenVersions)
      .catch(() => setGenVersions([]));
    atlas.app
      .info()
      .then((info) => setNewestGen(info.newestGenVersion))
      .catch(() => {});
    if (caps.localWorlds) scan(false);
  }, []);

  async function scan(focusSection) {
    setScanning(true);
    try {
      setDetected(await atlas.worlds.detectLocal());
      setDetectError(null);
    } catch (err) {
      setDetectError(err.message);
    } finally {
      setScanning(false);
    }
    if (focusSection) {
      pcHeadingRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      pcHeadingRef.current?.focus({ preventScroll: true });
    }
  }

  /** Generación más nueva que le corresponde al mundo, o null si está al día. */
  function pendingGen(world) {
    if (genVersions?.length) return newerGenFor(world, genVersions);
    if (!newestGen) return null;
    const reaches = !world.gameVersion || compareVersions(world.gameVersion, newestGen) >= 0;
    return reaches && compareVersions(newestGen, world.genVersion) > 0 ? newestGen : null;
  }

  async function addDetected(d) {
    setAdding((a) => ({ ...a, [d.sourceFolder]: 'adding' }));
    try {
      // Sin genVersion: el servicio la elige con el motor según la versión del juego.
      await atlas.worlds.add({
        name: d.name || 'Mundo sin nombre',
        seed: d.seed,
        platform: 'pc',
        gameVersion: d.gameVersion,
        sourceFolder: d.sourceFolder,
        isCustomMap: !!d.isCustomMap,
      });
      setAdding((a) => ({ ...a, [d.sourceFolder]: 'added' }));
      setMessage(`Agregamos ${d.name || 'el mundo'} a tus mundos.`);
      await onWorldsChanged?.();
    } catch (err) {
      setAdding((a) => ({ ...a, [d.sourceFolder]: { error: err.message } }));
    }
  }

  async function onXboxAdded(world) {
    setXboxOpen(false);
    await onWorldsChanged?.();
    onOpenWorld(world.id);
  }

  async function onGenChanged(world, target) {
    setGenChange(null);
    setChanged((c) => ({ ...c, [world.id]: target }));
    setMessage(`Listo: guardamos la foto del mapa y ${world.name} ahora usa la generación ${target}.`);
    await onWorldsChanged?.();
  }

  const count = worlds.length;
  const where = caps.localWorlds ? 'en esta PC' : 'en este teléfono';

  return (
    <div className="screen">
      <div className="page">
        <header className="page-header">
          <div className="page-intro">
            <h1 className="page-title">Mis mundos</h1>
            <p className="page-lead">
              {count
                ? `${countInWords(count, 'mundo', 'mundos')}. Los mapas se calculan ${where}, sin internet.`
                : caps.localWorlds
                  ? 'Todavía no tienes mundos. Agrega uno de esta PC o de Xbox para ver su mapa.'
                  : 'Todavía no tienes mundos. Agrega uno escribiendo su seed para ver su mapa.'}
            </p>
          </div>
          <div className="page-actions">
            {caps.localWorlds && (
              <button type="button" className="btn" onClick={() => scan(true)} disabled={scanning}>
                <Icon name="monitor" size={16} strokeWidth={2} />
                {scanning ? 'Buscando…' : 'Buscar mundos en esta PC'}
              </button>
            )}
            {caps.worldFiles && (
              <button type="button" className="btn" onClick={importer.importWorld} disabled={importer.opening}>
                <WorldFileIcon name="import" size={16} strokeWidth={2} />
                {importer.opening ? 'Abriendo…' : 'Importar mundo'}
              </button>
            )}
            <button type="button" className="btn btn-primary" onClick={() => setXboxOpen(true)}>
              <Icon name="plus" size={16} strokeWidth={2.2} />
              Agregar mundo de Xbox
            </button>
          </div>
        </header>

        <p className="visually-hidden" role="status">
          {message}
        </p>

        {count > 0 && (
          <div className="world-grid">
            {worlds.map((w) => (
              <WorldCard
                key={w.id}
                world={w}
                current={w.id === currentWorldId}
                pending={changed[w.id] === w.genVersion ? null : pendingGen(w)}
                justChanged={changed[w.id] === w.genVersion ? w.genVersion : null}
                onOpen={() => onOpenWorld(w.id)}
                onReview={(target) => setGenChange({ world: w, target })}
                onExport={caps.worldFiles ? () => exporter.exportWorld(w) : null}
                exporting={exporter.exportingId === w.id}
                exportBusy={!!exporter.exportingId}
              />
            ))}
          </div>
        )}

        {caps.localWorlds && (
          <section aria-labelledby="pc-titulo" className="section">
            <div className="section-head">
              <h2 id="pc-titulo" className="section-title" ref={pcHeadingRef} tabIndex={-1}>
                Encontrados en esta PC
              </h2>
              <span className="section-note">Solo se leen el nombre, la seed y la versión. La app nunca modifica la carpeta del juego.</span>
            </div>
            <DetectedTable detected={detected} error={detectError} scanning={scanning} adding={adding} onAdd={addDetected} />
          </section>
        )}
      </div>

      <AddXboxWorldDialog
        open={xboxOpen}
        onClose={() => setXboxOpen(false)}
        onAdded={onXboxAdded}
        genVersions={genVersions}
        newestGenVersion={newestGen}
      />
      <GenChangeDialog change={genChange} onClose={() => setGenChange(null)} onChanged={onGenChanged} />
      {exporter.dialog}
      {importer.dialog}
    </div>
  );
}

function WorldCard({ world, current, pending, justChanged, onOpen, onReview, onExport, exporting, exportBusy }) {
  const progress = reviewProgress(world.stats);
  const completed = Number(world.stats?.marks?.completed) || 0;
  const markers = world.stats?.markers ?? 0;
  const opened = world.lastOpenedAt ? `abierto ${formatDaysAgo(world.lastOpenedAt)}` : 'todavía sin abrir';
  const seedText = world.platform === 'xbox' ? 'seed escrita a mano' : `seed ${world.seed}`;
  const progressLabelId = `progreso-${world.id}`;

  return (
    <article className="world-card" data-current={current || undefined} aria-label={world.name}>
      <WorldThumbnail world={world} alt={`Mapa de ${world.name}`} className="world-card-thumb" />
      <div className="world-card-body">
        <div className="world-card-title-row">
          <h2 className="world-card-name">
            {world.name}
            {current && <span className="visually-hidden"> (mundo actual)</span>}
          </h2>
          <span className="badge">{PLATFORM_LABELS[world.platform] ?? world.platform}</span>
        </div>

        <div className="world-card-meta">
          <span title={world.platform === 'xbox' ? `Seed ${world.seed}` : undefined}>
            {world.gameVersion ? `Bedrock ${world.gameVersion}` : 'Versión del juego sin anotar'} · {seedText}
          </span>
          <span>Mapa fijado a la generación {world.genVersion}</span>
          <span>
            {markers ? capitalize(plural(markers, 'marcador', 'marcadores')) : 'Sin marcadores'} · {opened}
          </span>
          {world.isCustomMap && <span className="warn-text">Mapa descargado: las estructuras predichas pueden no coincidir</span>}
        </div>

        {progress.revised > 0 && (
          // El total de estructuras de un mundo no tiene fin, así que no hay barra de avance:
          // el avance por zona está en el mapa.
          <p className="progress-row" id={progressLabelId}>
            <span>Estructuras revisadas</span>
            <span>
              {progress.revised}
              {completed > 0 && ` · ${completed} ${completed === 1 ? 'completada' : 'completadas'}`}
            </span>
          </p>
        )}

        {pending && (
          <div className="gen-notice">
            <strong>Hay una generación más nueva</strong>
            <p>
              El juego ya usa {pending} para los terrenos nuevos. Tu mapa no cambia hasta que tú lo decidas; antes de cambiarlo guardamos una foto del mapa actual.
            </p>
            <button type="button" className="btn btn-warn" onClick={() => onReview(pending)}>
              Revisar el cambio
            </button>
          </div>
        )}

        {justChanged && (
          <div className="notice notice-ok">
            <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
            <span>Foto guardada · mapa en {justChanged}</span>
          </div>
        )}

        <div className="world-card-actions">
          <button type="button" className="btn world-card-open" onClick={onOpen}>
            Abrir mapa
          </button>
          {onExport && (
            <button
              type="button"
              className="btn btn-quiet"
              onClick={onExport}
              disabled={exportBusy}
              aria-label={exporting ? `Exportando ${world.name}` : `Exportar ${world.name} a un archivo`}
            >
              <WorldFileIcon name="export" size={16} strokeWidth={2} />
              {exporting ? 'Exportando…' : 'Exportar'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function DetectedTable({ detected, error, scanning, adding, onAdd }) {
  if (error) {
    return (
      <div className="notice notice-error" role="alert">
        <span>No pudimos revisar la carpeta del juego: {error}</span>
      </div>
    );
  }
  if (!detected) return <p className="empty">{scanning ? 'Buscando mundos de Minecraft Bedrock…' : ''}</p>;
  if (!detected.length) {
    return <p className="empty">No encontramos mundos de Minecraft Bedrock en esta PC. Si juegas en Xbox, agrégalo a mano.</p>;
  }
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col" style={{ width: '36%' }}>
              Mundo
            </th>
            <th scope="col" style={{ width: '16%' }}>
              Versión
            </th>
            <th scope="col" style={{ width: '12%' }}>
              Tamaño
            </th>
            <th scope="col" style={{ width: '16%' }}>
              Último uso
            </th>
            <th scope="col" style={{ width: '20%' }}>
              <span className="visually-hidden">Acción</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {detected.map((d) => {
            const state = d.alreadyAdded ? 'added' : adding[d.sourceFolder];
            const failed = state && typeof state === 'object' ? state.error : null;
            const unreadable = !!d.error || !d.seed;
            const name = d.name || 'Mundo sin nombre';
            return (
              <tr key={d.sourceFolder}>
                <th scope="row">
                  <span className="cell-stack">
                    {name}
                    {d.isCustomMap && <span className="small warn-text">Mapa descargado: las estructuras predichas pueden no coincidir</span>}
                    {unreadable && <span className="small danger-text">No se pudo leer este mundo{d.error ? `: ${d.error}` : ''}</span>}
                    {failed && (
                      <span className="small danger-text" role="alert">
                        No se pudo agregar: {failed}
                      </span>
                    )}
                  </span>
                </th>
                <td>{d.gameVersion ?? '—'}</td>
                <td>{formatBytes(d.sizeBytes)}</td>
                <td>{d.lastPlayedAt ? capitalize(formatDaysAgo(d.lastPlayedAt)) : '—'}</td>
                <td className="cell-action">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={unreadable || state === 'added' || state === 'adding'}
                    onClick={() => onAdd(d)}
                    aria-label={state === 'added' ? `${name} ya está agregado` : `Agregar ${name}`}
                  >
                    {state === 'added' ? 'Agregado' : state === 'adding' ? 'Agregando…' : 'Agregar'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
