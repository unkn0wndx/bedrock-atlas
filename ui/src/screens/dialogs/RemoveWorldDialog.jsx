// Borrar un mundo de la app: dice qué se pierde antes de confirmar. El mundo del juego no se toca.
// El respaldo de antes lo hace el servicio (worlds.remove). En el teléfono es una copia interna que
// todavía no se puede restaurar desde ahí, así que el texto no promete volver atrás.

import { useEffect, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { reviewProgress } from '../../components/format.js';
import { useSyncStatus } from '../../components/sync-status.js';
import { countContents } from './remove-world.js';
import { countsInWords } from './world-file-text.js';

/**
 * @param {{
 *   world: import('../../../../core/api/contract.mjs').World|null,   abierto si hay mundo
 *   onClose: () => void,
 *   onRemoved: (world: import('../../../../core/api/contract.mjs').World) => void,
 * }} props
 */
export default function RemoveWorldDialog({ world, onClose, onRemoved }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={!!world}
      onClose={onClose}
      busy={busy}
      showClose
      title={world ? `¿Borrar ${world.name}?` : ''}
      lead="Se quita de Bedrock Atlas con todo lo que anotaste en él. Tu mundo de Minecraft no se toca."
      initialFocus=".btn-outline"
    >
      {world && <RemoveWorldBody world={world} onClose={onClose} onRemoved={onRemoved} busy={busy} setBusy={setBusy} />}
    </Modal>
  );
}

function RemoveWorldBody({ world, onClose, onRemoved, busy, setBusy }) {
  const caps = useCapabilities();
  const { status } = useSyncStatus();
  const [counts, setCounts] = useState(null); // null mientras cuenta
  const [error, setError] = useState(null);
  const synced = status != null && status.state !== 'off';
  const lost = countsInWords(counts);

  useEffect(() => {
    let alive = true;
    countContents(atlas, world)
      .then((c) => alive && setCounts(c))
      .catch(() => alive && setCounts({ marks: reviewProgress(world.stats).revised, markers: world.stats?.markers ?? 0 }));
    return () => {
      alive = false;
    };
  }, [world]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await atlas.worlds.remove(world.id);
      setBusy(false);
      onRemoved(world);
    } catch (err) {
      setBusy(false);
      setError(err.message);
    }
  }

  return (
    <>
      <p role="status">
        {!counts ? (
          'Contando lo que anotaste…'
        ) : lost ? (
          <>
            Se pierde: <strong>{lost}</strong>.
          </>
        ) : (
          'No anotaste nada en este mundo todavía.'
        )}
      </p>

      {synced && (
        <div className="notice notice-warn">
          <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
          <span>Tienes la sincronización encendida: también se borra en tus otros dispositivos.</span>
        </div>
      )}

      <p className="muted">
        {caps.backups
          ? 'Antes de borrarlo guardamos un respaldo de todo. Si te arrepientes, lo encuentras en Respaldos.'
          : 'En el teléfono todavía no hay forma de deshacerlo.'}
      </p>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>No se pudo borrar: {error}</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="button" className="btn btn-danger" onClick={confirm} disabled={busy}>
          {busy ? 'Borrando…' : 'Borrar mundo'}
        </button>
      </div>
    </>
  );
}
