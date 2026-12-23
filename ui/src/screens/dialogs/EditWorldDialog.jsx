// Editar un mundo: nombre, dónde juegas y versión del juego. En un mundo de esta PC la versión se
// lee del juego, así que solo se cambia el nombre.
// La semilla no se edita: es la identidad del mapa, y las marcas se guardan por las posiciones
// que salen de ella. Si está mal escrita, se agrega el mundo otra vez con la buena.

import { useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import Modal from '../../components/Modal.jsx';
import { PlatformField, TextField, VersionField } from './WorldFields.jsx';
import { readEditForm, versionOptions, versionValue } from './world-form.js';

/**
 * @param {{
 *   editing: { world: import('../../../../core/api/contract.mjs').World, fromThisPc: boolean }|null,   abierto si hay mundo
 *   onClose: () => void,
 *   onSaved: (world: import('../../../../core/api/contract.mjs').World) => void,
 *   onWrongSeed: (world: import('../../../../core/api/contract.mjs').World) => void,   abre "Agregar" con sus datos
 *   genVersions: string[]|null,
 *   newestGenVersion: string|null,
 * }} props
 */
export default function EditWorldDialog({ editing, onClose, onSaved, onWrongSeed, genVersions, newestGenVersion }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={!!editing} onClose={onClose} busy={busy} showClose title={editing ? `Editar ${editing.world.name}` : ''} initialFocus="input">
      {editing && (
        <EditWorldForm {...editing} onClose={onClose} onSaved={onSaved} onWrongSeed={onWrongSeed} genVersions={genVersions} newestGenVersion={newestGenVersion} busy={busy} setBusy={setBusy} />
      )}
    </Modal>
  );
}

function EditWorldForm({ world, fromThisPc, onClose, onSaved, onWrongSeed, genVersions, newestGenVersion, busy, setBusy }) {
  const options = versionOptions(genVersions, newestGenVersion);
  const [name, setName] = useState(world.name);
  const [platform, setPlatform] = useState(world.platform);
  const [version, setVersion] = useState(() => versionValue(options, world.gameVersion));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const nameRef = useRef(null);
  const versionRef = useRef(null);

  const edit = (field, set) => (value) => {
    set(value);
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
    setSubmitError(null);
  };

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { errors: found, patch } = readEditForm(world, fromThisPc ? { name } : { name, platform, version });
    setErrors(found);
    if (!patch) return (found.name ? nameRef : versionRef).current?.focus();
    if (!Object.keys(patch).length) return onClose();
    setBusy(true);
    setSubmitError(null);
    try {
      const saved = await atlas.worlds.update(world.id, patch);
      setBusy(false);
      onSaved(saved);
    } catch (err) {
      setBusy(false);
      setSubmitError(err.message);
    }
  }

  return (
    <form className="modal-form" onSubmit={submit} noValidate>
      <TextField label="Nombre del mundo" value={name} onChange={edit('name', setName)} error={errors.name} inputRef={nameRef} disabled={busy} maxLength={120} />

      {fromThisPc ? (
        <p className="field-help">
          Está en esta PC: la app lee la semilla y la versión ({world.gameVersion ?? 'sin anotar'}) de la carpeta del juego, y la versión se actualiza sola.
        </p>
      ) : (
        <>
          <PlatformField value={platform} onChange={edit('platform', setPlatform)} disabled={busy} />
          <VersionField
            options={options}
            value={version}
            onChange={edit('version', setVersion)}
            error={errors.version}
            inputRef={versionRef}
            disabled={busy}
            help={`Cámbiala cuando actualices el juego. El mapa sigue en la generación ${world.genVersion}: si hay una más nueva, te avisamos en la tarjeta.`}
          />
          <div className="field">
            <span className="field-label">Semilla</span>
            <span className="input-mono seed-value">{world.seed}</span>
            <span className="field-help">
              La semilla no se puede cambiar, porque todo lo que anotaste depende de ella. Si está mal escrita, agrega el mundo otra vez con la correcta y
              luego borra este.
            </span>
            <button type="button" className="btn-link" onClick={() => onWrongSeed(world)} disabled={busy}>
              Agregarlo con otra semilla
            </button>
          </div>
        </>
      )}

      {submitError && (
        <div className="notice notice-error" role="alert">
          <span>No se pudo guardar: {submitError}</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </form>
  );
}
