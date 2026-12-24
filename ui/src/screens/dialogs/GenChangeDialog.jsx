// "Revisar el cambio": pasar un mundo a una generación más nueva, siempre por decisión del usuario.
// Antes de cambiar se guarda una foto del mapa actual y el servicio hace un respaldo pre-gen-change.
// En el teléfono esa foto y ese respaldo quedan dentro de la app y todavía no se pueden abrir desde
// ahí: el texto lo dice en lugar de prometer que se puede volver.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities, usePlatform } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { captureMapPhoto } from '../../components/map-image.js';
import { withImageEngine } from '../../map/shared-engines.js';
import { countOrphans, orphansText } from './gen-change.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   change: { world: import('../../../../core/api/contract.mjs').World, target: string }|null,   abierto si hay cambio
 *   onClose: () => void,
 *   onChanged: (world: object, target: string) => void,
 * }} props
 */
export default function GenChangeDialog({ change, onClose, onChanged }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={!!change}
      onClose={onClose}
      busy={busy}
      showClose
      title={change ? t('¿Cambiar la generación de {name}?', { name: change.world.name }) : ''}
      lead={change ? t('Hoy su mapa se calcula con la generación {genVersion}. El juego ya usa {target} para los terrenos nuevos.', { genVersion: change.world.genVersion, target: change.target }) : null}
      initialFocus=".btn-outline"
    >
      {change && <GenChangeBody change={change} onClose={onClose} onChanged={onChanged} busy={busy} setBusy={setBusy} />}
    </Modal>
  );
}

/**
 * Cuántas marcas se quedarían sin estructura. Se calcula en un worker, para no trabar el diálogo.
 * @returns {{ total: number, orphans: number, already: number }|'error'|null}  null mientras calcula
 */
function useOrphanCount(world, target) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let alive = true;
    setResult(null);
    countOrphans({
      listMarks: (dim) => atlas.marks.list(world.id, dim),
      check: (dim, genVersion, marks) => withImageEngine((client) => client.call('checkMarks', { world: { seed: world.seed, genVersion }, dim, marks })),
      from: world.genVersion,
      to: target,
    })
      .then((r) => alive && setResult(r))
      .catch(() => alive && setResult('error'));
    return () => {
      alive = false;
    };
  }, [world.id, world.seed, world.genVersion, target]);
  return result;
}

function GenChangeBody({ change, onClose, onChanged, busy, setBusy }) {
  const { world, target } = change;
  const from = world.genVersion;
  const caps = useCapabilities();
  const platform = usePlatform();
  const orphans = useOrphanCount(world, target);
  const [step, setStep] = useState('idle'); // idle → photo → switch
  const [error, setError] = useState(null);
  const photoSaved = useRef(false); // si el cambio falla, reintentar no guarda la misma foto otra vez

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      if (!photoSaved.current) {
        setStep('photo');
        const photo = await captureMapPhoto(world);
        await atlas.snapshots.save(world.id, photo);
        photoSaved.current = true;
      }
      setStep('switch');
      // El servicio respalda todo (pre-gen-change) antes de cambiar la generación.
      const updated = await atlas.worlds.update(world.id, { genVersion: target });
      setBusy(false);
      onChanged(updated, target);
    } catch (err) {
      setBusy(false);
      setStep('idle');
      setError(err.message);
    }
  }

  const label = step === 'photo' ? t('Guardando la foto…') : step === 'switch' ? t('Respaldando y cambiando…') : t('Cambiar a {target}', { target });
  const orphansLine = orphans === null ? t('Revisando tus marcas…') : orphans === 'error' ? t('No pudimos revisar cuántas de tus marcas cambiarían.') : orphansText(orphans);

  return (
    <>
      <div className="stack-6">
        <span className="strong">{t('Qué va a pasar')}</span>
        <ul className="bullets">
          {caps.backups && (
            <>
              <li>{t('Guardamos una foto del mapa como se ve ahora, con la generación {from}.', { from })}</li>
              <li>{t('Hacemos un respaldo de todo antes del cambio, por si quieres volver.')}</li>
            </>
          )}
          <li>{t('El mapa pasa a calcularse con {target}. Algunas estructuras pueden cambiar de lugar.', { target })}</li>
          <li>{t('Tus marcas no se borran: las que ya no coincidan quedan aparte para que decidas qué hacer con ellas.')}</li>
          {!caps.backups && (
            <li>
              {platform === 'web'
                ? t('No hay forma de volver a la generación {from}. Si no estás seguro, antes guarda una copia con «Exportar a un archivo».', { from })
                : t('En el teléfono todavía no hay forma de volver a la generación {from}.', { from })}
            </li>
          )}
        </ul>
      </div>

      <p className="strong" role="status">
        {orphansLine}
      </p>

      <div className="notice notice-warn">
        <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
        <span>{t('Lo que ya exploraste en el juego no cambia: esos terrenos se quedan como se generaron. El mapa nuevo acierta en las zonas que todavía no visitas.')}</span>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>{t('No se pudo cambiar la generación: {error} Tu mapa sigue en {from}.', { error, from })}</span>
        </div>
      )}

      <p className="visually-hidden" aria-live="polite">
        {step === 'photo' ? t('Guardando la foto del mapa.') : step === 'switch' ? t('Respaldando y cambiando la generación.') : ''}
      </p>

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
          {label}
        </button>
      </div>
    </>
  );
}
