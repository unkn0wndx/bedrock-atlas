// Confirmación para restaurar un respaldo (docs/design/canvas/RestaurarRespaldo.dc.html).

import { useState } from 'react';
import { atlas } from '../../api/atlas.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { BACKUP_KIND_LABELS, backupContents, backupOwner, formatBytes, formatDateTime } from '../../components/format.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   backup: import('../../../../core/api/contract.mjs').Backup|null,   el diálogo se abre si hay respaldo
 *   syncOn?: boolean,   la sincronización está encendida: lo de los otros dispositivos regresa después
 *   onClose: () => void,
 *   onRestored: (backup: object, result: { safetyBackupId: string }) => void,
 * }} props
 */
export default function RestoreBackupDialog({ backup, syncOn = false, onClose, onRestored }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={!!backup} onClose={onClose} busy={busy} title={backup?.problem ? t('Este respaldo no se puede restaurar') : t('¿Restaurar este respaldo?')} initialFocus=".btn-outline">
      {backup && <RestoreBody backup={backup} syncOn={syncOn} onClose={onClose} onRestored={onRestored} busy={busy} setBusy={setBusy} />}
    </Modal>
  );
}

function RestoreBody({ backup, syncOn, onClose, onRestored, busy, setBusy }) {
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

  const other = backup.device && !backup.device.own ? backup.device.name : null;
  const summary = (
    <div className="backup-summary">
      <span className="backup-summary-icon">
        <Icon name="backups" size={22} />
      </span>
      <div className="backup-summary-text">
        <span className="strong">
          {formatDateTime(backup.createdAt)} · {BACKUP_KIND_LABELS()[backup.kind] ?? backup.kind}
        </span>
        <span className="small muted">
          {[backupContents(backup.summary), formatBytes(backup.sizeBytes), backup.device && backupOwner(backup)].filter(Boolean).join(' · ')}
        </span>
      </div>
    </div>
  );

  // Se podía leer al abrir el diálogo y ya no: la lista se revisa sola.
  if (backup.problem) {
    return (
      <>
        {summary}
        <div className="notice notice-error" role="alert">
          <span>{backup.problem}</span>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-outline" onClick={onClose}>
            {t('Cerrar')}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      {summary}

      {(other || !backup.device) && (
        <div className="notice notice-warn">
          <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
          <span>
            {other
              ? t('Este respaldo es de otra PC: «{other}». Lo que tienes en esta se cambia por lo que había en esa.', { other })
              : t('Este respaldo no dice de qué PC es: lo hizo una versión anterior de la app. Si usas la misma carpeta en varias PC, puede ser de otra.')}
          </span>
        </div>
      )}

      <div className="stack-6">
        <span className="strong">{t('Qué va a pasar')}</span>
        <ul className="bullets">
          <li>{t('Tus marcadores, notas y estados de estructuras vuelven a como estaban ese día.')}</li>
          <li>{syncOn ? t('Lo que agregaste o cambiaste después se quita de esta PC, pero puede regresar (mira abajo).') : t('Lo que agregaste después se reemplaza.')}</li>
          <li>{t('Tus mundos del juego no se tocan.')}</li>
        </ul>
      </div>

      {syncOn && (
        <div className="notice notice-warn">
          <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
          <div className="notice-body">
            <span>
              <strong>{t('Tienes la sincronización encendida.')}</strong> {t('Lo que se agregó o cambió después de ese día y ya llegó a tus otros dispositivos regresa aquí en la siguiente sincronización.')}
            </span>
            <span>{t('También vuelve, en todos, lo que habías borrado y está en este respaldo. Si quieres quedarte tal como ese día, apaga antes la sincronización en Ajustes.')}</span>
          </div>
        </div>
      )}

      <div className="notice notice-ok">
        <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
        <span>{t('Antes de restaurar guardamos una copia de cómo está todo ahora, así puedes deshacerlo.')}</span>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={restore} disabled={busy}>
          {busy ? t('Restaurando…') : t('Restaurar respaldo')}
        </button>
      </div>
    </>
  );
}
