// Exportar un mundo a un archivo .atlas.json: elegir dónde guardarlo, escribirlo y decir dónde quedó.
// Lo usan Mis mundos (cada tarjeta) y Respaldos (el mundo actual) con `useWorldExport()`.

import { useState } from 'react';
import { atlas } from '../../api/atlas.js';
import Modal from '../../components/Modal.jsx';
import { formatBytes } from '../../components/format.js';
import WorldFileIcon from './WorldFileIcon.jsx';
import { WORLD_FILE_FILTERS, exportFileName, splitPath, worldFileContents } from './world-file-text.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * Todo el flujo de exportar. El diálogo de la app solo aparece al final (o si algo falla):
 * mientras se elige el lugar está el del sistema, y mientras se escribe el botón dice "Exportando…".
 * @returns {{
 *   exportWorld: (world: import('../../../../core/api/contract.mjs').World) => Promise<void>,
 *   exportingId: string|null,     id del mundo que se está exportando
 *   dialog: import('react').ReactNode,
 * }}
 */
export function useWorldExport() {
  const [exportingId, setExportingId] = useState(null);
  const [outcome, setOutcome] = useState(null); // { world, result } | { world, error }

  async function exportWorld(world) {
    if (!world || exportingId) return;
    setOutcome(null);
    setExportingId(world.id);
    try {
      const path = await atlas.dialog.saveFile({
        title: t('Exportar mundo'),
        defaultName: exportFileName(world.name),
        filters: WORLD_FILE_FILTERS(),
      });
      if (!path) return; // canceló el diálogo del sistema
      const result = await atlas.worlds.export(world.id, path);
      setOutcome({ world, result });
    } catch (err) {
      setOutcome({ world, error: err.message });
    } finally {
      setExportingId(null);
    }
  }

  const dialog = (
    <ExportWorldDialog
      outcome={outcome}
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
 *   outcome: { world: { name: string }, result?: import('../../../../core/api/contract.mjs').WorldExport, error?: string }|null,
 *   onClose: () => void,
 *   onRetry: () => void,
 * }} props
 */
export default function ExportWorldDialog({ outcome, onClose, onRetry }) {
  const ok = !!outcome?.result;
  return (
    <Modal
      open={!!outcome}
      onClose={onClose}
      showClose
      title={ok ? t('Mundo exportado') : t('No se pudo exportar')}
      lead={outcome ? (ok ? t('Guardamos {name} con todo lo que anotaste en él.', { name: outcome.world.name }) : t('No pudimos guardar el archivo de {name}.', { name: outcome.world.name })) : null}
      initialFocus=".btn-primary"
    >
      {outcome && (ok ? <Exported result={outcome.result} onClose={onClose} /> : <Failed error={outcome.error} onClose={onClose} onRetry={onRetry} />)}
    </Modal>
  );
}

function Exported({ result, onClose }) {
  const [error, setError] = useState(null);
  const { folder, name } = splitPath(result.file);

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
      <div className="backup-summary">
        <span className="backup-summary-icon">
          <WorldFileIcon name="file" size={22} />
        </span>
        <div className="backup-summary-text">
          <span className="strong world-file-name">{name}</span>
          <span className="small muted">
            {worldFileContents(result.counts)} · {formatBytes(result.sizeBytes)}
          </span>
        </div>
      </div>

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
  return (
    <>
      <div className="notice notice-error" role="alert">
        <span>{error}</span>
      </div>
      <p className="muted">{t('Tus datos no cambiaron. Prueba en otra carpeta, por ejemplo Documentos o una memoria USB.')}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cerrar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          {t('Elegir otro lugar')}
        </button>
      </div>
    </>
  );
}
