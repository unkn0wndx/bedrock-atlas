// "Revisar el cambio": pasar un mundo a una generación más nueva, siempre por decisión del usuario.
// Antes de cambiar se guarda una foto del mapa actual y el servicio hace un respaldo pre-gen-change.

import { useState } from 'react';
import { atlas } from '../../api/atlas.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { captureMapPhoto } from '../../components/map-image.js';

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
      title={change ? `¿Cambiar la generación de ${change.world.name}?` : ''}
      lead={change ? `Hoy su mapa se calcula con la generación ${change.world.genVersion}. El juego ya usa ${change.target} para los terrenos nuevos.` : null}
      initialFocus=".btn-outline"
    >
      {change && <GenChangeBody change={change} onClose={onClose} onChanged={onChanged} busy={busy} setBusy={setBusy} />}
    </Modal>
  );
}

function GenChangeBody({ change, onClose, onChanged, busy, setBusy }) {
  const { world, target } = change;
  const from = world.genVersion;
  const [step, setStep] = useState('idle'); // idle → photo → switch
  const [error, setError] = useState(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      setStep('photo');
      const photo = await captureMapPhoto(world);
      await atlas.snapshots.save(world.id, photo);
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

  const label = step === 'photo' ? 'Guardando la foto…' : step === 'switch' ? 'Respaldando y cambiando…' : `Cambiar a ${target}`;

  return (
    <>
      <div className="stack-6">
        <span className="strong">Qué va a pasar</span>
        <ul className="bullets">
          <li>Guardamos una foto del mapa como se ve ahora, con la generación {from}.</li>
          <li>Hacemos un respaldo de todo antes del cambio, por si quieres volver.</li>
          <li>El mapa pasa a calcularse con {target}. Algunas estructuras pueden cambiar de lugar.</li>
          <li>Tus marcas no se borran: las que ya no coincidan quedan aparte para que decidas qué hacer con ellas.</li>
        </ul>
      </div>

      <div className="notice notice-warn">
        <Icon name="warning" strokeWidth={2} color="var(--warn)" className="notice-icon" />
        <span>Lo que ya exploraste en el juego no cambia: esos terrenos se quedan como se generaron. El mapa nuevo acierta en las zonas que todavía no visitas.</span>
      </div>

      {error && (
        <div className="notice notice-error" role="alert">
          <span>No se pudo cambiar la generación: {error} Tu mapa sigue en {from}.</span>
        </div>
      )}

      <p className="visually-hidden" aria-live="polite">
        {step === 'photo' ? 'Guardando la foto del mapa.' : step === 'switch' ? 'Respaldando y cambiando la generación.' : ''}
      </p>

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy}>
          {label}
        </button>
      </div>
    </>
  );
}
