// Mis mundos (docs/design/canvas/Mundos.dc.html): tarjetas con versión fijada y progreso,
// aviso de generación más nueva y mundos encontrados en esta PC. También exportar e importar
// un mundo como archivo .atlas.json, editarlo y borrarlo.
// Un mundo de cualquier plataforma se agrega con su semilla. En el teléfono no hay mundos de la
// PC ni archivos: los de la PC llegan con la sincronización.
// Agregar un mundo, de la lista o a mano, hace siempre lo mismo: se queda aquí y ofrece abrir su mapa.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { useCapabilities } from '../api/capabilities.js';
import { compareVersions, loadGenVersions, newerGenFor } from '../api/generations.js';
import { copyText } from '../components/clipboard.js';
import Icon from '../components/Icon.jsx';
import MenuButton from '../components/MenuButton.jsx';
import WorldThumbnail from '../components/WorldThumbnail.jsx';
import { PLATFORM_LABELS, capitalize, countInWords, formatBytes, formatDaysAgo, plural, reviewProgress } from '../components/format.js';
import AddWorldDialog from './dialogs/AddWorldDialog.jsx';
import EditWorldDialog from './dialogs/EditWorldDialog.jsx';
import { useWorldExport } from './dialogs/ExportWorldDialog.jsx';
import GenChangeDialog from './dialogs/GenChangeDialog.jsx';
import { useWorldImport } from './dialogs/ImportWorldDialog.jsx';
import RemoveWorldDialog from './dialogs/RemoveWorldDialog.jsx';
import WorldFileIcon from './dialogs/WorldFileIcon.jsx';
import './worlds.css';

const sameFolder = (a, b) => Boolean(a && b) && a.toLowerCase() === b.toLowerCase();

/** Muestra la sección Sincronización de Ajustes en cuanto se dibuja (Ajustes la tiene más abajo). */
function showSyncSection() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const title = document.getElementById('s-sincronizacion');
      if (!title) return;
      title.scrollIntoView({ block: 'start' });
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }),
  );
}

/**
 * @param {{
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   currentWorldId: string|null,
 *   onOpenWorld: (id: string) => void,
 *   onNavigate: (screen: string) => void,
 *   onWorldsChanged: () => Promise<unknown>|void,
 * }} props
 */
export default function WorldsScreen({ worlds, currentWorldId, onOpenWorld, onNavigate, onWorldsChanged }) {
  const caps = useCapabilities();
  const [genVersions, setGenVersions] = useState(null);
  const [newestGen, setNewestGen] = useState(null);
  const [detected, setDetected] = useState(null);
  const [detectError, setDetectError] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [adding, setAdding] = useState({}); // sourceFolder → 'adding' | { error }
  const [addForm, setAddForm] = useState(null); // { from: World|null }: diálogo de agregar abierto
  const [editing, setEditing] = useState(null); // { world, fromThisPc }
  const [removing, setRemoving] = useState(null);
  const [genChange, setGenChange] = useState(null);
  const [changed, setChanged] = useState({}); // worldId → generación a la que se acaba de cambiar
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState(null); // { text, worldId? }: lo último que se hizo, abajo de la pantalla
  const titleRef = useRef(null);
  const pcHeadingRef = useRef(null);
  const openMapRef = useRef(null);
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

  // Un aviso sin nada que tocar se quita solo; el de "Abrir mapa" espera a que lo cierren.
  useEffect(() => {
    if (!notice || notice.worldId) return undefined;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);

  async function scan(focusSection) {
    setScanning(true);
    try {
      setDetected(await atlas.worlds.detectLocal());
      setDetectError(null);
      await onWorldsChanged?.(); // buscar también anota la versión nueva del juego en los ya agregados
    } catch (err) {
      setDetectError(err.message);
    } finally {
      setScanning(false);
    }
    if (focusSection) showLocalList();
  }

  function showLocalList() {
    pcHeadingRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    pcHeadingRef.current?.focus({ preventScroll: true });
  }

  /** Generación más nueva que le corresponde al mundo, o null si está al día. */
  function pendingGen(world) {
    if (genVersions?.length) return newerGenFor(world, genVersions);
    if (!newestGen) return null;
    const reaches = !world.gameVersion || compareVersions(world.gameVersion, newestGen) >= 0;
    return reaches && compareVersions(newestGen, world.genVersion) > 0 ? newestGen : null;
  }

  /** Avisa lo que se hizo: abajo de la pantalla y para el lector de pantalla. */
  function tell(text, worldId = null) {
    setMessage(text);
    setNotice({ text, worldId });
  }

  async function addDetected(d) {
    setAdding((a) => ({ ...a, [d.sourceFolder]: 'adding' }));
    const done = (state) => setAdding(({ [d.sourceFolder]: _, ...rest }) => (state ? { ...rest, [d.sourceFolder]: state } : rest));
    try {
      // Sin genVersion: el servicio la elige con el motor según la versión del juego.
      const world = await atlas.worlds.add({
        name: d.name || 'Mundo sin nombre',
        seed: d.seed,
        platform: 'pc',
        gameVersion: d.gameVersion,
        sourceFolder: d.sourceFolder,
        isCustomMap: !!d.isCustomMap,
      });
      await onWorldsChanged?.();
      done(null);
      tell(`Agregamos ${world.name} a tus mundos.`, world.id); // el botón de la fila ya dice "Abrir mapa"
    } catch (err) {
      done({ error: err.message });
    }
  }

  async function onAdded(world) {
    const corrected = addForm?.from;
    setAddForm(null);
    await onWorldsChanged?.();
    tell(
      corrected
        ? `Agregamos ${world.name} con la otra semilla. El anterior sigue en tu lista: si ya no lo quieres, bórralo en «Más».`
        : `Agregamos ${world.name} a tus mundos.`,
      world.id,
    );
    requestAnimationFrame(() => openMapRef.current?.focus({ preventScroll: true }));
  }

  async function onSaved(world) {
    setEditing(null);
    await onWorldsChanged?.();
    tell(`Guardamos los cambios de ${world.name}.`);
  }

  async function onRemoved(world) {
    setRemoving(null);
    await onWorldsChanged?.();
    tell(`Borramos ${world.name}.`);
    titleRef.current?.focus({ preventScroll: true }); // su tarjeta ya no está
  }

  async function onGenChanged(world, target) {
    setGenChange(null);
    setChanged((c) => ({ ...c, [world.id]: target }));
    setMessage(`Listo: ${world.name} ahora usa la generación ${target}.`);
    await onWorldsChanged?.();
  }

  const count = worlds.length;
  const where = caps.localWorlds ? 'en esta PC' : 'en este teléfono';
  const firstSteps = !count && !caps.localWorlds;

  return (
    <div className="screen">
      <div className="page">
        <header className="page-header">
          <div className="page-intro">
            <h1 className="page-title" ref={titleRef} tabIndex={-1}>
              Mis mundos
            </h1>
            <p className="page-lead">
              {count
                ? `${countInWords(count, 'mundo', 'mundos')}. Los mapas se calculan ${where}, sin internet.`
                : caps.localWorlds
                  ? 'Todavía no tienes mundos. Agrega uno de los de esta PC, aquí abajo, o escribe la semilla de uno de consola o teléfono.'
                  : 'Todavía no tienes mundos. Elige cómo empezar.'}
            </p>
          </div>
          {!firstSteps && (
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
              <button type="button" className="btn btn-primary" onClick={() => setAddForm({ from: null })}>
                <Icon name="plus" size={16} strokeWidth={2.2} />
                Agregar mundo
              </button>
            </div>
          )}
        </header>

        <p className="visually-hidden" role="status">
          {message}
        </p>

        {firstSteps && (
          <FirstSteps
            onAdd={() => setAddForm({ from: null })}
            onSync={() => {
              onNavigate('settings');
              showSyncSection();
            }}
          />
        )}

        {count > 0 && (
          <div className="world-grid">
            {worlds.map((w) => (
              <WorldCard
                key={w.id}
                world={w}
                current={w.id === currentWorldId}
                pending={changed[w.id] === w.genVersion ? null : pendingGen(w)}
                justChanged={changed[w.id] === w.genVersion ? w.genVersion : null}
                photos={caps.backups}
                onOpen={() => onOpenWorld(w.id)}
                onReview={(target) => setGenChange({ world: w, target })}
                onExport={caps.worldFiles ? () => exporter.exportWorld(w) : null}
                exporting={exporter.exportingId === w.id}
                exportBusy={!!exporter.exportingId}
                onEdit={() => setEditing({ world: w, fromThisPc: Boolean(detected?.some((d) => !d.error && sameFolder(d.sourceFolder, w.sourceFolder))) })}
                onRemove={() => setRemoving(w)}
                onCopied={(ok) => setMessage(ok ? `Copiamos la semilla de ${w.name}.` : 'No se pudo copiar la semilla.')}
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
              <span className="section-note">Solo se leen el nombre, la semilla y la versión. La app nunca modifica la carpeta del juego.</span>
            </div>
            <DetectedTable
              detected={detected}
              error={detectError}
              scanning={scanning}
              adding={adding}
              worldOf={(d) => worlds.find((w) => sameFolder(w.sourceFolder, d.sourceFolder)) ?? null}
              onAdd={addDetected}
              onOpenWorld={onOpenWorld}
            />
          </section>
        )}

        {notice && (
          <div className="world-notice">
            <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
            <span className="world-notice-text">{notice.text}</span>
            {notice.worldId && worlds.some((w) => w.id === notice.worldId) && (
              <button type="button" className="btn btn-primary" ref={openMapRef} onClick={() => onOpenWorld(notice.worldId)}>
                Abrir mapa
              </button>
            )}
            <button type="button" className="btn-icon" aria-label="Cerrar el aviso" onClick={() => setNotice(null)}>
              <Icon name="close" strokeWidth={2} />
            </button>
          </div>
        )}
      </div>

      <EditWorldDialog
        editing={editing}
        onClose={() => setEditing(null)}
        onSaved={onSaved}
        onWrongSeed={(world) => {
          setEditing(null);
          setAddForm({ from: world });
        }}
        genVersions={genVersions}
        newestGenVersion={newestGen}
      />
      {/* Después del de editar: al pasar de uno al otro, este guarda a dónde regresa el foco. */}
      <AddWorldDialog
        open={!!addForm}
        from={addForm?.from ?? null}
        onClose={() => setAddForm(null)}
        onAdded={onAdded}
        onShowLocal={() => {
          setAddForm(null);
          requestAnimationFrame(showLocalList); // después de que el diálogo devuelve el foco
        }}
        genVersions={genVersions}
        newestGenVersion={newestGen}
      />
      <RemoveWorldDialog world={removing} onClose={() => setRemoving(null)} onRemoved={onRemoved} />
      <GenChangeDialog change={genChange} onClose={() => setGenChange(null)} onChanged={onGenChanged} />
      {exporter.dialog}
      {importer.dialog}
    </div>
  );
}

/** La primera vez en el teléfono: escribir un mundo o traer los de la PC. */
function FirstSteps({ onAdd, onSync }) {
  return (
    <div className="first-steps">
      <button type="button" className="first-step" onClick={onAdd}>
        <span className="first-step-icon">
          <Icon name="plus" size={22} strokeWidth={2} />
        </span>
        <span className="first-step-text">
          <span className="strong">Agregar mundo con su semilla</span>
          <span className="small muted">Juegues donde juegues: PC, Xbox, PlayStation, Nintendo Switch o teléfono.</span>
        </span>
      </button>
      <button type="button" className="first-step" onClick={onSync}>
        <span className="first-step-icon">
          <Icon name="monitor" size={22} strokeWidth={2} />
        </span>
        <span className="first-step-text">
          <span className="strong">Traer mis mundos de la PC</span>
          <span className="small muted">Si ya usas Bedrock Atlas en la PC: llegan con sus marcas y marcadores. Se configura en Ajustes, en Sincronización.</span>
        </span>
      </button>
    </div>
  );
}

function WorldCard({ world, current, pending, justChanged, photos, onOpen, onReview, onExport, exporting, exportBusy, onEdit, onRemove, onCopied }) {
  const progress = reviewProgress(world.stats);
  const completed = Number(world.stats?.marks?.completed) || 0;
  const markers = world.stats?.markers ?? 0;
  const opened = world.lastOpenedAt ? `abierto ${formatDaysAgo(world.lastOpenedAt)}` : 'todavía sin abrir';
  const progressLabelId = `progreso-${world.id}`;
  const actions = [
    { id: 'edit', label: 'Editar', icon: <Icon name="edit" strokeWidth={2} />, onSelect: onEdit },
    onExport && { id: 'export', label: 'Exportar a un archivo', icon: <WorldFileIcon name="export" strokeWidth={2} />, onSelect: onExport },
    { id: 'remove', label: 'Borrar', icon: <Icon name="trash" strokeWidth={2} />, danger: true, onSelect: onRemove },
  ].filter(Boolean);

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
          <span>{world.gameVersion ? `Bedrock ${world.gameVersion}` : 'Versión del juego sin anotar'}</span>
          <span>Mapa fijado a la generación {world.genVersion}</span>
          <span>
            {markers ? capitalize(plural(markers, 'marcador', 'marcadores')) : 'Sin marcadores'} · {opened}
          </span>
          {world.isCustomMap && <span className="warn-text">Mapa descargado: las estructuras predichas pueden no coincidir</span>}
        </div>

        <SeedRow world={world} onCopied={onCopied} />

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
              El juego ya usa {pending} para los terrenos nuevos. Tu mapa no cambia hasta que tú lo decidas
              {photos ? '; antes de cambiarlo guardamos una foto del mapa actual.' : '.'}
            </p>
            <button type="button" className="btn btn-warn" onClick={() => onReview(pending)}>
              Revisar el cambio
            </button>
          </div>
        )}

        {justChanged && (
          <div className="notice notice-ok">
            <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
            <span>{photos ? `Foto guardada · mapa en ${justChanged}` : `Listo: mapa en ${justChanged}`}</span>
          </div>
        )}

        <div className="world-card-actions">
          <button type="button" className="btn world-card-open" onClick={onOpen}>
            Abrir mapa
          </button>
          <MenuButton
            className="btn-quiet"
            icon="more"
            text={exporting ? 'Exportando…' : 'Más'}
            label={exporting ? `Exportando… ${world.name}` : `Más opciones de ${world.name}`}
            disabled={exportBusy}
            items={actions}
          />
        </div>
      </div>
    </article>
  );
}

/** La semilla siempre a la vista, con un botón para copiarla y pegarla en otro dispositivo. */
function SeedRow({ world, onCopied }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    const ok = await copyText(world.seed);
    onCopied(ok);
    setCopied(ok);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="seed-row">
      <span className="seed-row-text">
        <span className="small muted">Semilla</span>
        <span className="input-mono seed-value">{world.seed}</span>
      </span>
      <button type="button" className="btn-icon" onClick={copy} aria-label={`Copiar la semilla de ${world.name}`} title={copied ? 'Copiada' : 'Copiar la semilla'}>
        {copied ? <Icon name="check" strokeWidth={2.2} color="var(--accent)" /> : <Icon name="copy" strokeWidth={2} />}
      </button>
    </div>
  );
}

function DetectedTable({ detected, error, scanning, adding, worldOf, onAdd, onOpenWorld }) {
  if (error) {
    return (
      <div className="notice notice-error" role="alert">
        <span>No pudimos revisar la carpeta del juego: {error}</span>
      </div>
    );
  }
  if (!detected) return <p className="empty">{scanning ? 'Buscando mundos de Minecraft Bedrock…' : ''}</p>;
  if (!detected.length) {
    return <p className="empty">No encontramos mundos de Minecraft Bedrock en esta PC. Si juegas en consola o en el teléfono, usa «Agregar mundo» y escribe su semilla.</p>;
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
            const added = worldOf(d);
            const state = adding[d.sourceFolder];
            const busy = state === 'adding';
            const failed = !added && state?.error;
            const unreadable = !!d.error || !d.seed;
            const name = d.name || 'Mundo sin nombre';
            return (
              <tr key={d.sourceFolder}>
                <th scope="row">
                  <span className="cell-stack">
                    {name}
                    {added && <span className="small muted">Ya está en tus mundos{added.name === name ? '' : ` como ${added.name}`}</span>}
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
                  {/* El mismo botón pasa de "Agregar" a "Abrir mapa": así no pierde el foco. */}
                  <button
                    type="button"
                    className={`btn btn-sm${added ? ' btn-outline' : ''}`}
                    disabled={unreadable && !added}
                    aria-disabled={busy || undefined}
                    onClick={() => (added ? onOpenWorld(added.id) : busy ? null : onAdd(d))}
                    aria-label={added ? `Abrir mapa de ${added.name}` : `Agregar ${name}`}
                  >
                    {added ? 'Abrir mapa' : busy ? 'Agregando…' : 'Agregar'}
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
