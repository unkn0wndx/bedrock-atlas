// Mis mundos (docs/design/canvas/Mundos.dc.html): tarjetas con versión fijada y progreso,
// aviso de generación más nueva y mundos encontrados en esta PC. También exportar e importar
// un mundo como archivo .atlas.json, editarlo y borrarlo.
// Un mundo de cualquier plataforma se agrega con su semilla. En el teléfono no hay mundos de la
// PC ni archivos: los de la PC llegan con la sincronización. En la web, con un archivo.
// Agregar un mundo, de la lista o a mano, hace siempre lo mismo: se queda aquí y ofrece abrir su mapa.
// Si es uno de la PC hecho a mano, además lee enseguida su mapa real (ADR 0031): el de la semilla no le sirve.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../api/atlas.js';
import { useCapabilities, usePlatform } from '../api/capabilities.js';
import { compareVersions, loadGenVersions, newerGenFor } from '../api/generations.js';
import { calmBehavior } from '../components/calm-scroll.js';
import { copyText } from '../components/clipboard.js';
import Icon from '../components/Icon.jsx';
import { keepFocus } from '../components/keep-focus.js';
import MenuButton from '../components/MenuButton.jsx';
import WorldThumbnail from '../components/WorldThumbnail.jsx';
import { PLATFORM_LABELS, capitalize, formatBytes, formatDaysAgo, reviewProgress } from '../components/format.js';
import { showSyncSection } from '../components/sync-status.js';
import AddWorldDialog from './dialogs/AddWorldDialog.jsx';
import EditWorldDialog from './dialogs/EditWorldDialog.jsx';
import { useWorldExport } from './dialogs/ExportWorldDialog.jsx';
import GenChangeDialog from './dialogs/GenChangeDialog.jsx';
import { useWorldImport } from './dialogs/ImportWorldDialog.jsx';
import RealMapDialog from './dialogs/RealMapDialog.jsx';
import RealMapImage, { useCardMap } from './dialogs/RealMapImage.jsx';
import ShareDialog from './dialogs/ShareDialog.jsx';
import RemoveWorldDialog from './dialogs/RemoveWorldDialog.jsx';
import { sameFolder } from './dialogs/real-map-copies.mjs';
import { offersRealMap, readFineWorlds, saveFineWorld } from './dialogs/real-map-offer.mjs';
import './worlds.css';
import { FIND_SEED } from './seeds/find-seed.js';
import { t, tn } from '../../../core/i18n/index.mjs';

/**
 * @param {{
 *   worlds: import('../../../core/api/contract.mjs').World[],
 *   currentWorldId: string|null,
 *   params?: { open?: 'add' }|{ open: 'generation', worldId: string }|null,
 *   onOpenWorld: (id: string) => void,
 *   onNavigate: (screen: string) => void,
 *   onWorldsChanged: () => Promise<unknown>|void,
 * }} props
 *   params.open 'add': abre el diálogo de agregar (lo pide otra pantalla); 'generation': el de cambiar la
 *   generación de ese mundo, si hay una más nueva.
 */
export default function WorldsScreen({ worlds, currentWorldId, params = null, onOpenWorld, onNavigate, onWorldsChanged }) {
  const caps = useCapabilities();
  const platform = usePlatform();
  const [genVersions, setGenVersions] = useState(null);
  const [newestGen, setNewestGen] = useState(null);
  const [detected, setDetected] = useState(null);
  const [detectError, setDetectError] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [sharing, setSharing] = useState(null); // mundo que se comparte con un enlace
  const [adding, setAdding] = useState({}); // sourceFolder → 'adding' | { error }
  const [addForm, setAddForm] = useState(null); // { from: World|null }: diálogo de agregar abierto
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [genChange, setGenChange] = useState(null);
  const [realMapOf, setRealMapOf] = useState(null); // { world, path? }: diálogo del mapa real abierto
  const [fine, setFine] = useState(readFineWorlds); // los que se dejaron sin mapa real a propósito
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
      setMessage(result.mode === 'merge' ? t('Unimos el archivo con {name}.', { name: result.world.name }) : t('Agregamos {name} a tus mundos.', { name: result.world.name }));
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

  useEffect(() => {
    if (params?.open === 'add') setAddForm({ from: null });
  }, [params]);
  // Espera a saber qué generaciones hay, y se abre una sola vez.
  const reviewedRef = useRef(null);
  useEffect(() => {
    if (params?.open !== 'generation' || !genVersions || reviewedRef.current === params) return;
    reviewedRef.current = params;
    const world = worlds.find((w) => w.id === params.worldId);
    const target = world && pendingGen(world);
    if (target) setGenChange({ world, target });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, genVersions]);

  // Un aviso sin nada que tocar se quita solo; el de "Abrir mapa" espera a que lo cierren.
  useEffect(() => {
    if (!notice || notice.worldId) return undefined;
    const timer = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(timer);
  }, [notice]);
  // Lo que se tocó pudo desaparecer (el aviso del mapa real en la tarjeta): el foco sigue en "Abrir mapa".
  useEffect(() => {
    if (notice?.worldId && document.activeElement === document.body) openMapRef.current?.focus({ preventScroll: true });
  }, [notice]);

  async function scan(focusSection) {
    setScanning(true);
    try {
      // Enseguida, la lista; medirlos y ver cuáles están hechos a mano tarda unos segundos más.
      if (!detected) setDetected(await atlas.worlds.detectLocal({ sizes: false }));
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
    pcHeadingRef.current?.scrollIntoView({ block: 'start', behavior: calmBehavior() });
    pcHeadingRef.current?.focus({ preventScroll: true });
  }

  /** Generación más nueva que le corresponde al mundo, o null si está al día. */
  function pendingGen(world) {
    if (genVersions?.length) return newerGenFor(world, genVersions);
    if (!newestGen) return null;
    const reaches = !world.gameVersion || compareVersions(world.gameVersion, newestGen) >= 0;
    return reaches && compareVersions(newestGen, world.genVersion) > 0 ? newestGen : null;
  }

  /** ¿Es un mundo de esta PC? null mientras todavía se buscan. */
  function isFromThisPc(world) {
    if (!world.sourceFolder) return false;
    if (!detected) return scanning ? null : false;
    return detected.some((d) => !d.error && sameFolder(d.sourceFolder, world.sourceFolder));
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
        name: d.name || t('Mundo sin nombre'),
        seed: d.seed,
        platform: 'pc',
        gameVersion: d.gameVersion,
        sourceFolder: d.sourceFolder,
        isCustomMap: !!d.isCustomMap,
      });
      await onWorldsChanged?.();
      done(null);
      tell(t('Agregamos {name} a tus mundos.', { name: world.name }), world.id); // el botón de la fila ya dice "Abrir mapa"
      if (d.isCustomMap && !world.realMap) setRealMapOf({ world, path: d.sourceFolder });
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
        ? t('Agregamos {name} con la otra semilla. El anterior sigue en tu lista: si ya no lo quieres, bórralo en «Más».', { name: world.name })
        : t('Agregamos {name} a tus mundos.', { name: world.name }),
      world.id,
    );
    requestAnimationFrame(() => openMapRef.current?.focus({ preventScroll: true }));
  }

  async function onSaved(world) {
    setEditing(null);
    setFine(readFineWorlds()); // desmarcar «hecho a mano» también cuenta como «Está bien así»
    await onWorldsChanged?.();
    tell(t('Guardamos los cambios de {name}.', { name: world.name }));
  }

  async function onRealMapLinked(world) {
    setRealMapOf(null);
    await onWorldsChanged?.();
    if (world.realMap) tell(t('{name} ya usa su mapa real.', { name: world.name }), world.id);
    else tell(t('Quitamos el mapa real de {name}.', { name: world.name }));
  }

  async function onRemoved(world) {
    setRemoving(null);
    await onWorldsChanged?.();
    tell(t('Borramos {name}.', { name: world.name }));
    titleRef.current?.focus({ preventScroll: true }); // su tarjeta ya no está
  }

  async function onGenChanged(world, target) {
    setGenChange(null);
    setChanged((c) => ({ ...c, [world.id]: target }));
    setMessage(t('Listo: {name} ahora usa la generación {target}.', { name: world.name, target }));
    await onWorldsChanged?.();
  }

  const count = worlds.length;
  const firstSteps = !count && !caps.localWorlds;
  const findSeed = () => onNavigate('worlds', FIND_SEED());

  return (
    <div className="screen">
      <div className="page">
        <header className="page-header">
          <div className="page-intro">
            <h1 className="page-title" ref={titleRef} tabIndex={-1}>
              {t('Mis mundos')}
            </h1>
            <p className="page-lead">
              {count
                ? caps.localWorlds
                  ? tn(count, '{n} mundo. Los mapas se calculan en esta PC, sin internet.', '{n} mundos. Los mapas se calculan en esta PC, sin internet.')
                  : platform === 'web'
                    ? tn(count, '{n} mundo. Los mapas se calculan en este dispositivo, sin internet.', '{n} mundos. Los mapas se calculan en este dispositivo, sin internet.')
                    : tn(count, '{n} mundo. Los mapas se calculan en este teléfono, sin internet.', '{n} mundos. Los mapas se calculan en este teléfono, sin internet.')
                : caps.localWorlds
                  ? t('Todavía no tienes mundos. Agrega uno de los de esta PC, aquí abajo, o escribe la semilla de uno de consola o teléfono.')
                  : t('Todavía no tienes mundos. Elige cómo empezar.')}
            </p>
          </div>
          {!firstSteps && (
            <div className="page-actions">
              {caps.localWorlds && (
                <button type="button" className="btn" onClick={() => scan(true)} disabled={scanning}>
                  <Icon name="monitor" size={16} />
                  {scanning ? t('Buscando…') : t('Buscar mundos en esta PC')}
                </button>
              )}
              {caps.worldFiles && (
                <button type="button" className="btn" data-spot="import-world" onClick={importer.importWorld} disabled={importer.opening}>
                  <Icon name="import" size={16} />
                  {importer.opening ? t('Abriendo…') : t('Importar mundo')}
                </button>
              )}
              <button type="button" className="btn" data-spot="find-seed" onClick={findSeed}>
                <Icon name="search" size={16} />
                {t('Buscar una semilla')}
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setAddForm({ from: null })}>
                <Icon name="plus" size={16} />
                {t('Agregar mundo')}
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
            onFindSeed={findSeed}
            onSync={
              caps.sync
                ? () => {
                    onNavigate('settings');
                    showSyncSection();
                  }
                : null
            }
            onImport={caps.worldFiles ? importer.importWorld : null}
          />
        )}

        <div className="page-group worlds-body" style={{ '--worlds': count }}>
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
                  onShare={w.isCustomMap ? null : () => setSharing(w)}
                  exporting={exporter.exportingId === w.id}
                  exportBusy={!!exporter.exportingId}
                  hereFolder={isFromThisPc(w) ? w.sourceFolder : null}
                  offerRealMap={offersRealMap(w, detected, fine)}
                  onRealMap={caps.localWorlds && caps.fileDialogs ? (path = null) => setRealMapOf({ world: w, path }) : null}
                  onFine={() => {
                    setFine(saveFineWorld(w.id));
                    setMessage(t('Listo: {name} se queda con el mapa de su semilla.', { name: w.name }));
                  }}
                  onEdit={() => setEditing(w)}
                  onRemove={() => setRemoving(w)}
                  onCopied={(ok) => setMessage(ok ? t('Copiamos la semilla de {name}.', { name: w.name }) : t('No se pudo copiar la semilla.'))}
                />
              ))}
            </div>
          )}

          {caps.localWorlds && (
            <section aria-labelledby="pc-titulo" className="section">
              <div className="section-head">
                <h2 id="pc-titulo" className="section-title" data-spot="local-worlds" ref={pcHeadingRef} tabIndex={-1}>
                  {t('Encontrados en esta PC')}
                </h2>
                <span className="section-note">{t('Solo se leen, para saber su semilla, su versión y cómo es su terreno. La app nunca modifica la carpeta del juego.')}</span>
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
        </div>

        {notice && (
          <div className="world-notice">
            <Icon name="check" color="var(--accent)" className="notice-icon" />
            <span className="world-notice-text">{notice.text}</span>
            {notice.worldId && worlds.some((w) => w.id === notice.worldId) && (
              <button type="button" className="btn btn-primary" ref={openMapRef} onClick={() => onOpenWorld(notice.worldId)}>
                {t('Abrir mapa')}
              </button>
            )}
            <button type="button" className="btn-icon" aria-label={t('Cerrar el aviso')} onClick={() => setNotice(null)}>
              <Icon name="close" />
            </button>
          </div>
        )}
      </div>

      <EditWorldDialog
        world={editing}
        fromThisPc={editing ? isFromThisPc(editing) : false}
        onClose={() => setEditing(null)}
        onSaved={onSaved}
        onWrongSeed={(world) => {
          setEditing(null);
          setAddForm({ from: world });
        }}
        onRealMap={(world) => {
          setEditing(null);
          setFine(readFineWorlds());
          onWorldsChanged?.();
          setRealMapOf({ world });
        }}
        genVersions={genVersions}
        newestGenVersion={newestGen}
      />
      {/* Después del de editar: al pasar de uno al otro, estos guardan a dónde regresa el foco. */}
      <RealMapDialog world={realMapOf?.world ?? null} path={realMapOf?.path} onClose={() => setRealMapOf(null)} onLinked={onRealMapLinked} />
      <AddWorldDialog
        open={!!addForm}
        from={addForm?.from ?? null}
        onClose={() => setAddForm(null)}
        onAdded={onAdded}
        onFindSeed={findSeed}
        onShowLocal={() => {
          setAddForm(null);
          requestAnimationFrame(showLocalList); // después de que el diálogo devuelve el foco
        }}
        genVersions={genVersions}
        newestGenVersion={newestGen}
      />
      <ShareDialog share={sharing && { world: sharing, place: null }} onClose={() => setSharing(null)} />
      <RemoveWorldDialog world={removing} onClose={() => setRemoving(null)} onRemoved={onRemoved} />
      <GenChangeDialog change={genChange} onClose={() => setGenChange(null)} onChanged={onGenChanged} />
      {exporter.dialog}
      {importer.dialog}
    </div>
  );
}

/** La primera vez en el teléfono o en la web: escribir un mundo, o traer los que ya se tienen. */
function FirstSteps({ onAdd, onFindSeed, onSync, onImport }) {
  return (
    <div className="first-steps">
      <button type="button" className="first-step" onClick={onAdd}>
        <span className="first-step-icon">
          <Icon name="plus" size={22} />
        </span>
        <span className="first-step-text">
          <span className="strong">{t('Agregar mundo con su semilla')}</span>
          <span className="small muted">{t('Juegues donde juegues: PC, Xbox, PlayStation, Nintendo Switch o teléfono.')}</span>
        </span>
      </button>
      <button type="button" className="first-step" data-spot="find-seed" onClick={onFindSeed}>
        <span className="first-step-icon">
          <Icon name="search" size={22} />
        </span>
        <span className="first-step-text">
          <span className="strong">{t('Buscar una semilla')}</span>
          <span className="small muted">{t('Para un mundo nuevo: di qué quieres cerca del spawn, como una aldea junto al mar.')}</span>
        </span>
      </button>
      {onSync && (
        <button type="button" className="first-step" onClick={onSync}>
          <span className="first-step-icon">
            <Icon name="monitor" size={22} />
          </span>
          <span className="first-step-text">
            <span className="strong">{t('Traer mis mundos de la PC')}</span>
            <span className="small muted">{t('Si ya usas Bedrock Atlas en la PC: llegan con sus marcas y marcadores. Se configura en Ajustes, en Sincronización.')}</span>
          </span>
        </button>
      )}
      {onImport && (
        <button type="button" className="first-step" data-spot="import-world" onClick={onImport}>
          <span className="first-step-icon">
            <Icon name="import" size={22} />
          </span>
          <span className="first-step-text">
            <span className="strong">{t('Importar mundo')}</span>
            <span className="small muted">{t('Con el archivo .atlas.json que exportaste en la PC o guardaste como copia. Llega con sus marcas y marcadores.')}</span>
          </span>
        </button>
      )}
    </div>
  );
}

function WorldCard({ world, current, pending, justChanged, photos, hereFolder, offerRealMap, onOpen, onReview, onRealMap, onFine, onExport, onShare, exporting, exportBusy, onEdit, onRemove, onCopied }) {
  const cardMap = useCardMap(world);
  const progress = reviewProgress(world.stats);
  const completed = Number(world.stats?.marks?.completed) || 0;
  const markers = world.stats?.markers ?? 0;
  const opened = world.lastOpenedAt ? t('abierto {when}', { when: formatDaysAgo(world.lastOpenedAt) }) : t('todavía sin abrir');
  const progressLabelId = `progreso-${world.id}`;
  const actions = [
    { id: 'edit', label: t('Editar'), icon: <Icon name="edit" />, onSelect: onEdit },
    onRealMap && { id: 'real-map', label: world.realMap ? t('Actualizar mapa real') : t('Usar el mapa de una copia'), icon: <Icon name="map" />, onSelect: () => onRealMap() },
    onExport && { id: 'export', label: t('Exportar a un archivo'), icon: <Icon name="export" />, onSelect: onExport },
    onShare && { id: 'share', label: t('Compartir con un enlace'), icon: <Icon name="copy" />, onSelect: onShare },
    { id: 'remove', label: t('Borrar'), icon: <Icon name="trash" />, danger: true, onSelect: onRemove },
  ].filter(Boolean);

  return (
    <article className="world-card" data-current={current || undefined} aria-label={world.name}>
      {cardMap?.pixels ? (
        <RealMapImage image={cardMap} label={t('Mapa real de {name}', { name: world.name })} className="thumb world-card-thumb world-card-map" />
      ) : (
        <WorldThumbnail world={world} alt={t('Mapa de {name}', { name: world.name })} className="world-card-thumb" />
      )}
      <div className="world-card-body">
        <div className="world-card-title-row">
          <h2 className="world-card-name">
            {world.name}
            {current && <span className="visually-hidden"> {t('(mundo actual)')}</span>}
          </h2>
          <span className="badge">{PLATFORM_LABELS()[world.platform] ?? world.platform}</span>
        </div>

        <div className="world-card-meta">
          <span>{world.gameVersion ? `Bedrock ${world.gameVersion}` : t('Versión del juego sin anotar')}</span>
          <span data-spot="generation">{t('Mapa fijado a la generación {genVersion}', { genVersion: world.genVersion })}</span>
          <span>
            {markers ? tn(markers, '{n} marcador', '{n} marcadores') : t('Sin marcadores')} · {opened}
          </span>
          <RealMapLine world={world} missing={cardMap === 'missing'} hereFolder={hereFolder} onRealMap={onRealMap} />
        </div>

        <SeedRow world={world} onCopied={onCopied} />

        {progress.revised > 0 && (
          // El total de estructuras de un mundo no tiene fin, así que no hay barra de avance:
          // el avance por zona está en el mapa.
          <p className="progress-row" id={progressLabelId}>
            <span>{t('Estructuras revisadas')}</span>
            <span>
              {progress.revised}
              {completed > 0 && ` · ${tn(completed, '{n} completada', '{n} completadas')}`}
            </span>
          </p>
        )}

        {pending && (
          <div className="gen-notice">
            <strong>{t('Hay una generación más nueva')}</strong>
            <p>
              {photos
                ? t('El juego ya usa {pending} para los terrenos nuevos. Tu mapa no cambia hasta que tú lo decidas; antes de cambiarlo guardamos una foto del mapa actual.', { pending })
                : t('El juego ya usa {pending} para los terrenos nuevos. Tu mapa no cambia hasta que tú lo decidas.', { pending })}
            </p>
            <button type="button" className="btn btn-warn" onClick={() => onReview(pending)}>
              {t('Revisar el cambio')}
            </button>
          </div>
        )}

        {offerRealMap && onRealMap && (
          <div className="gen-notice">
            <strong>{t('Parece un mundo hecho a mano')}</strong>
            <p>{t('El terreno guardado en esta PC no se parece al de su semilla, así que el mapa no lo muestra como es de verdad.')}</p>
            <div className="real-map-offer-actions">
              <button type="button" className="btn btn-warn" onClick={() => onRealMap(hereFolder)}>
                {t('Usar su mapa real')}
              </button>
              <button
                type="button"
                className="btn btn-quiet"
                onClick={(e) => {
                  keepFocus(e, '.world-card', '.world-card-open');
                  onFine();
                }}
              >
                {t('Está bien así')}
              </button>
            </div>
          </div>
        )}

        {justChanged && (
          <div className="notice notice-ok">
            <Icon name="check" color="var(--accent)" className="notice-icon" />
            <span>{photos ? t('Foto guardada · mapa en {justChanged}', { justChanged }) : t('Listo: mapa en {justChanged}', { justChanged })}</span>
          </div>
        )}

        <div className="world-card-actions">
          <button type="button" className="btn world-card-open" onClick={onOpen}>
            {t('Abrir mapa')}
          </button>
          <MenuButton
            spot="world-more"
            className="btn-quiet"
            icon="more"
            text={exporting ? t('Exportando…') : t('Más')}
            label={exporting ? t('Exportando… {name}', { name: world.name }) : t('Más opciones de {name}', { name: world.name })}
            disabled={exportBusy}
            items={actions}
          />
        </div>
      </div>
    </article>
  );
}

/** Si usa un mapa real o le hace falta uno, y qué se puede hacer desde este dispositivo. */
function RealMapLine({ world, missing, hereFolder, onRealMap }) {
  const caps = useCapabilities();
  if (world.realMap) {
    if (!missing) return <span>{t('Mapa real, leído {when}', { when: formatDaysAgo(world.realMap.readAt) })}</span>;
    return (
      <span className="warn-text">
        {onRealMap
          ? t('Tiene mapa real, pero no está en esta PC. Llega con la sincronización, o puedes volver a leer la copia en «Más».')
          : t('Tiene mapa real, pero todavía no llega a este dispositivo. Viene con la sincronización.')}
      </span>
    );
  }
  if (!world.isCustomMap) return null;
  return (
    <>
      <span className="warn-text">{t('Mundo hecho a mano: el mapa de su semilla no se parece al del juego.')}</span>
      {onRealMap ? (
        <button type="button" className="btn-link" onClick={() => onRealMap(hereFolder)}>
          {hereFolder ? t('Usar su mapa real') : t('Usar el mapa de una copia')}
        </button>
      ) : (
        caps.sync && <span>{t('Su mapa real se agrega desde la app en la PC y llega aquí con la sincronización.')}</span>
      )}
    </>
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
        <span className="small muted">{t('Semilla')}</span>
        <span className="input-mono seed-value">{world.seed}</span>
      </span>
      <button type="button" className="btn-icon" data-spot="seed" onClick={copy} aria-label={t('Copiar la semilla de {name}', { name: world.name })} title={copied ? t('Copiada') : t('Copiar la semilla')}>
        {copied ? <Icon name="check" color="var(--accent)" /> : <Icon name="copy" />}
      </button>
    </div>
  );
}

function DetectedTable({ detected, error, scanning, adding, worldOf, onAdd, onOpenWorld }) {
  if (error) {
    return (
      <div className="notice notice-error" role="alert">
        <span>{t('No pudimos revisar la carpeta del juego: {error}', { error })}</span>
      </div>
    );
  }
  if (!detected) return <p className="empty">{scanning ? t('Buscando mundos de Minecraft Bedrock…') : ''}</p>;
  if (!detected.length) {
    return <p className="empty">{t('No encontramos mundos de Minecraft Bedrock en esta PC. Si juegas en consola o en el teléfono, usa «Agregar mundo» y escribe su semilla.')}</p>;
  }
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col" style={{ width: '36%' }}>
              {t('Mundo')}
            </th>
            <th scope="col" style={{ width: '16%' }}>
              {t('Versión')}
            </th>
            <th scope="col" style={{ width: '12%' }}>
              {t('Tamaño')}
            </th>
            <th scope="col" style={{ width: '16%' }}>
              {t('Último uso')}
            </th>
            <th scope="col" style={{ width: '20%' }}>
              <span className="visually-hidden">{t('Acción')}</span>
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
            const name = d.name || t('Mundo sin nombre');
            return (
              <tr key={d.sourceFolder}>
                <th scope="row">
                  <span className="cell-stack">
                    {name}
                    {added && <span className="small muted">{added.name === name ? t('Ya está en tus mundos') : t('Ya está en tus mundos como {name}', { name: added.name })}</span>}
                    {d.isCustomMap && !d.error && !added && (
                      <span className="small warn-text">{t('Mundo hecho a mano: el mapa de su semilla no se parece al del juego. Al agregarlo, la app lee también su mapa real.')}</span>
                    )}
                    {d.isCustomMap && added && <span className="small muted">{added.realMap ? t('Mundo hecho a mano, con su mapa real') : t('Mundo hecho a mano')}</span>}
                    {unreadable && <span className="small danger-text">{d.error ? t('No se pudo leer este mundo: {error}', { error: d.error }) : t('No se pudo leer este mundo')}</span>}
                    {failed && (
                      <span className="small danger-text" role="alert">
                        {t('No se pudo agregar: {failed}', { failed })}
                      </span>
                    )}
                  </span>
                </th>
                <td>{d.gameVersion ?? '—'}</td>
                <td>{d.sizeBytes || !scanning ? formatBytes(d.sizeBytes) : '…'}</td>
                <td>{d.lastPlayedAt ? capitalize(formatDaysAgo(d.lastPlayedAt)) : '—'}</td>
                <td className="cell-action">
                  {/* El mismo botón pasa de "Agregar" a "Abrir mapa": así no pierde el foco. */}
                  <button
                    type="button"
                    className={`btn btn-sm${added ? ' btn-outline' : ''}`}
                    disabled={unreadable && !added}
                    aria-disabled={busy || undefined}
                    onClick={() => (added ? onOpenWorld(added.id) : busy ? null : onAdd(d))}
                    aria-label={added ? t('Abrir mapa de {name}', { name: added.name }) : t('Agregar {name}', { name })}
                  >
                    {added ? t('Abrir mapa') : busy ? t('Agregando…') : t('Agregar')}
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
