// Exportar un mundo a un archivo .atlas.json: elegir dónde guardarlo, escribirlo y decir dónde quedó.
// Si sus marcadores o estructuras tienen fotos, antes se pregunta si van en el archivo: pesan mucho más que lo demás.
// Lo usan Mis mundos (cada tarjeta) y Respaldos (el mundo actual) con `useWorldExport()`.

import { useId, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { formatBytes } from '../../components/format.js';
import { saveCopyNote, worldPrint } from '../home/world-copies.js';
import { WORLD_FILE_FILTERS, exportFileName, photosToExport, splitPath, worldFileContents } from './world-file-text.js';
import { DIMENSIONS } from '../../../../core/api/contract.mjs';
import { t, tn } from '../../../../core/i18n/index.mjs';

/** Lo anotado en un mundo en este momento. */
async function notesOf(worldId) {
  const [markers, ...marks] = await Promise.all([atlas.markers.list(worldId), ...DIMENSIONS.map((dim) => atlas.marks.list(worldId, dim))]);
  return { marks: marks.flat(), markers };
}

/**
 * Todo el flujo de exportar. El diálogo de la app solo aparece al final, si algo falla o si hay fotos que elegir:
 * mientras se elige el lugar está el del sistema, y mientras se escribe el botón dice "Exportando…".
 * En la web no se elige un lugar: el archivo se arma y el diálogo tiene el botón para guardarlo.
 * @param {{ onDelivered?: () => void }} [options]  en la web, cuando ya se entregó el archivo
 * @returns {{
 *   exportWorld: (world: import('../../../../core/api/contract.mjs').World) => Promise<void>,
 *   exportingId: string|null,     id del mundo que se está exportando
 *   dialog: import('react').ReactNode,
 * }}
 */
export function useWorldExport({ onDelivered } = {}) {
  const { fileDialogs } = useCapabilities();
  const [exportingId, setExportingId] = useState(null);
  const [outcome, setOutcome] = useState(null); // { world, result } | { world, error }
  const [asking, setAsking] = useState(null); // { world, count, sizeBytes }: ¿van sus fotos?

  async function exportWorld(world) {
    if (!world || exportingId) return;
    setOutcome(null);
    const { marks, markers } = await notesOf(world.id).catch(() => ({ marks: [], markers: [] })); // si no se pueden leer, lo dice al exportar
    const photos = photosToExport([...markers, ...marks]);
    if (photos.count) setAsking({ world, ...photos });
    else await write(world);
  }

  async function write(world, options) {
    setExportingId(world.id);
    const startedAt = new Date().toISOString();
    try {
      const path = await atlas.dialog.saveFile({
        title: t('Exportar mundo'),
        defaultName: exportFileName(world.name),
        filters: WORLD_FILE_FILTERS(),
      });
      if (!path) return; // canceló el diálogo del sistema
      // Antes de armar el archivo: lo que se anote desde aquí cuenta como cambio. Solo le sirve a la web.
      const copied = fileDialogs ? null : worldPrint(await notesOf(world.id));
      const result = await atlas.worlds.export(world.id, path, options);
      setOutcome({ world, result, startedAt, copied });
    } catch (err) {
      setOutcome({ world, error: err.message });
    } finally {
      setExportingId(null);
    }
  }

  const dialog = asking ? (
    <PhotosDialog
      asking={asking}
      onClose={() => setAsking(null)}
      onExport={(photos) => {
        setAsking(null);
        write(asking.world, { photos });
      }}
    />
  ) : (
    <ExportWorldDialog
      outcome={outcome}
      onDelivered={() => {
        if (outcome.copied) saveCopyNote(outcome.world.id, { copied: outcome.copied });
        onDelivered?.();
      }}
      onClose={() => setOutcome(null)}
      onRetry={() => {
        const world = outcome?.world;
        setOutcome(null);
        exportWorld(world);
      }}
    />
  );
  return { exportWorld, exportingId, dialog };
}

/**
 * @param {{
 *   outcome: { world: { id: string, name: string }, startedAt?: string, result?: import('../../../../core/api/contract.mjs').WorldExport, error?: string }|null,
 *   onClose: () => void,
 *   onRetry: () => void,
 *   onDelivered: () => void,
 * }} props
 */
export default function ExportWorldDialog({ outcome, onClose, onRetry, onDelivered }) {
  const caps = useCapabilities();
  const ok = !!outcome?.result;
  const handOver = !caps.fileDialogs; // la web
  return (
    <Modal
      open={!!outcome}
      onClose={onClose}
      showClose
      title={ok ? (handOver ? t('Tu archivo está listo') : t('Mundo exportado')) : t('No se pudo exportar')}
      lead={outcome ? (ok ? (handOver ? t('Lleva {name} con todo lo que anotaste en él.', { name: outcome.world.name }) : t('Guardamos {name} con todo lo que anotaste en él.', { name: outcome.world.name })) : t('No pudimos guardar el archivo de {name}.', { name: outcome.world.name })) : null}
      initialFocus=".btn-primary"
    >
      {outcome && (ok ? <Exported key={outcome.startedAt} result={outcome.result} handOver={handOver} onDelivered={onDelivered} onClose={onClose} /> : <Failed error={outcome.error} onClose={onClose} onRetry={onRetry} />)}
    </Modal>
  );
}

/** Antes de exportar un mundo con fotos en sus marcadores o estructuras. */
function PhotosDialog({ asking, onExport, onClose }) {
  const [include, setInclude] = useState(true);
  const hintId = useId();
  const size = formatBytes(asking.sizeBytes);
  return (
    <Modal open onClose={onClose} showClose title={t('Exportar mundo')} lead={t('Se guarda {name} con todo lo que anotaste en él.', { name: asking.world.name })} initialFocus=".btn-primary">
      <label className="export-photos">
        <input type="checkbox" checked={include} onChange={(e) => setInclude(e.target.checked)} aria-describedby={hintId} />
        <span className="strong">{t('Incluir las fotos de los marcadores y las estructuras')}</span>
      </label>
      <p id={hintId} className="small muted">
        {include
          ? tn(asking.count, '{n} foto: el archivo pesa unos {size} más.', '{n} fotos: el archivo pesa unos {size} más.', { size })
          : t('El archivo pesa menos, pero quien lo importe no verá las fotos.')}
      </p>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onExport(include)}>
          {t('Exportar')}
        </button>
      </div>
    </Modal>
  );
}

function FileCard({ name, result }) {
  return (
    <div className="backup-summary">
      <span className="backup-summary-icon">
        <Icon name="file" size={22} />
      </span>
      <div className="backup-summary-text">
        <span className="strong world-file-name">{name}</span>
        <span className="small muted">
          {worldFileContents(result.counts)} · {formatBytes(result.sizeBytes)}
        </span>
      </div>
    </div>
  );
}

/** La web: el archivo está en la memoria del navegador hasta que se toca «Guardar archivo». */
function HandOver({ result, onDelivered, onClose }) {
  const [busy, setBusy] = useState(false);
  const [delivered, setDelivered] = useState(null); // 'shared' | 'downloaded'
  const [error, setError] = useState(null);

  async function deliver() {
    setBusy(true);
    setError(null);
    try {
      const how = await atlas.dialog.deliverFile(result.file);
      if (!how) return; // cerró el menú sin elegir
      setDelivered(how);
      onDelivered();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <FileCard name={result.file} result={result} />
      <p className="muted" role="status">
        {delivered === 'downloaded'
          ? t('Se descargó: lo encuentras en las descargas de tu navegador.')
          : delivered === 'shared'
            ? t('Listo. Está en la app o la carpeta que elegiste.')
            : t('Todavía no está guardado. Toca «Guardar archivo» y elige dónde: en Archivos, en tu nube o en un mensaje para ti.')}
      </p>
      <p className="small muted">{t('Para traerlo de vuelta, o abrirlo en la PC, usa «Importar mundo» en Mis mundos.')}</p>
      {error && (
        <div className="notice notice-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      <div className="modal-actions">
        <button type="button" className={delivered ? 'btn btn-outline' : 'btn btn-primary'} onClick={deliver} disabled={busy}>
          {delivered ? t('Guardar otra vez') : t('Guardar archivo')}
        </button>
        <button type="button" className={delivered ? 'btn btn-primary' : 'btn btn-outline'} onClick={onClose} disabled={busy}>
          {delivered ? t('Listo') : t('Cerrar')}
        </button>
      </div>
    </>
  );
}

function Exported({ result, handOver, onDelivered, onClose }) {
  const [error, setError] = useState(null);
  const { folder, name } = splitPath(result.file);
  if (handOver) return <HandOver result={result} onDelivered={onDelivered} onClose={onClose} />;

  async function showInFolder() {
    setError(null);
    try {
      await atlas.app.showInFolder(result.file);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <FileCard name={name} result={result} />

      <div className="stack-6">
        <span className="strong">{t('Dónde quedó')}</span>
        <span className="world-file-path">{folder || result.file}</span>
      </div>

      <p className="small muted">
        {t('Para pasarlo a otra PC, copia el archivo allá y usa «Importar mundo» en Mis mundos. Lo puedes agregar como mundo nuevo o unirlo con el mismo mundo sin borrar nada.')}
      </p>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>{t('No se pudo abrir la carpeta: {error}', { error })}</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={showInFolder}>
          {t('Mostrar en la carpeta')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          {t('Listo')}
        </button>
      </div>
    </>
  );
}

function Failed({ error, onClose, onRetry }) {
  const caps = useCapabilities();
  return (
    <>
      <div className="notice notice-error" role="alert">
        <span>{error}</span>
      </div>
      <p className="muted">
        {caps.fileDialogs ? t('Tus datos no cambiaron. Prueba en otra carpeta, por ejemplo Documentos o una memoria USB.') : t('Tus datos no cambiaron.')}
      </p>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cerrar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          {caps.fileDialogs ? t('Elegir otro lugar') : t('Reintentar')}
        </button>
      </div>
    </>
  );
}
