// Confirmación para restaurar un respaldo (docs/design/canvas/RestaurarRespaldo.dc.html).

import { useState } from 'react';
import { atlas } from '../../api/atlas.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { BACKUP_KIND_LABELS, backupContents, formatBytes, formatDateTime } from '../../components/format.js';

/**
 * @param {{
 *   backup: import('../../../../core/api/contract.mjs').Backup|null,   el diálogo se abre si hay respaldo
 *   onClose: () => void,
 *   onRestored: (backup: object, result: { safetyBackupId: string }) => void,
 * }} props
 */
export default function RestoreBackupDialog({ backup, onClose, onRestored }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={!!backup} onClose={onClose} busy={busy} title="¿Restaurar este respaldo?" initialFocus=".btn-outline">
      {backup && <RestoreBody backup={backup} onClose={onClose} onRestored={onRestored} busy={busy} setBusy={setBusy} />}
    </Modal>
  );
}

function RestoreBody({ backup, onClose, onRestored, busy, setBusy }) {
  const [error, setError] = useState(null);

  async function restore() {
    setBusy(true);
    setError(null);
    try {
      const result = await atlas.backups.restore(backup.id);
      setBusy(false);
      onRestored(backup, result);
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }

  return (
    <>
      <div className="backup-summary">
        <span className="backup-summary-icon">
          <Icon name="backups" size={22} />
        </span>
        <div className="backup-summary-text">
          <span className="strong">
            {formatDateTime(backup.createdAt)} · {BACKUP_KIND_LABELS[backup.kind] ?? backup.kind}
          </span>
          <span className="small muted">
            {backupContents(backup.summary)} · {formatBytes(backup.sizeBytes)}
          </span>
        </div>
      </div>

      <div className="stack-6">
        <span className="strong">Qué va a pasar</span>
        <ul className="bullets">
          <li>Tus marcadores, notas y estados de estructuras vuelven a como estaban ese día.</li>
          <li>Lo que agregaste después se reemplaza.</li>
          <li>Tus mundos del juego no se tocan.</li>
        </ul>
      </div>

      <div className="notice notice-ok">
        <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
        <span>Antes de restaurar guardamos una copia de cómo está todo ahora, así puedes deshacerlo.</span>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>No se pudo restaurar: {error} Tus datos siguen como estaban.</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="button" className="btn btn-primary" onClick={restore} disabled={busy}>
          {busy ? 'Restaurando…' : 'Restaurar respaldo'}
        </button>
      </div>
    </>
  );
}
