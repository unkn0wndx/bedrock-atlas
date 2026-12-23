// Agregar un mundo escribiendo su semilla, juegues donde juegues: PC, consola o teléfono.
// (El prototipo, docs/design/canvas/AgregarXbox.dc.html, era solo para una consola.)
//
// La semilla puede ser el número que muestra el juego o el texto con que se creó el mundo; el
// texto se convierte en número como lo hace Bedrock (core/worlds/seed.mjs).
//
// También corrige una semilla mal escrita (`from`): la semilla es la identidad del mapa y no se
// edita, así que se agrega otro mundo con los mismos datos y la semilla buena.

import { useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { parseSeedInput } from '../../api/validate.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { PlatformField, TextField, VersionField } from './WorldFields.jsx';
import { ADD_FIELDS, generationNote, readAddForm, readLastPlatform, saveLastPlatform, versionOptions, versionValue } from './world-form.js';

/**
 * @param {{
 *   open: boolean,
 *   from?: import('../../../../core/api/contract.mjs').World|null,   mundo con la semilla mal escrita: llena los datos
 *   onClose: () => void,
 *   onAdded: (world: import('../../../../core/api/contract.mjs').World) => void,
 *   onShowLocal: () => void,         ir a la lista "Encontrados en esta PC"
 *   genVersions: string[]|null,      generaciones del motor (null mientras carga)
 *   newestGenVersion: string|null,
 * }} props
 */
export default function AddWorldDialog({ open, from = null, onClose, onAdded, onShowLocal, genVersions, newestGenVersion }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      showClose
      title={from ? 'Agregar con otra semilla' : 'Agregar mundo'}
      lead={
        from
          ? `Corrige la semilla de ${from.name}. Se agrega como un mundo nuevo: lo que anotaste en el anterior se queda en el anterior.`
          : 'Copia estos datos desde el juego. Con la semilla, el mapa sale igual en cualquier plataforma.'
      }
      initialFocus={from ? '[data-field="seed"]' : readLastPlatform() ? 'input[type="radio"]:checked' : 'input[type="radio"]'}
    >
      <AddWorldForm from={from} onClose={onClose} onAdded={onAdded} onShowLocal={onShowLocal} genVersions={genVersions} newestGenVersion={newestGenVersion} busy={busy} setBusy={setBusy} />
    </Modal>
  );
}

/**
 * El formulario, sin el diálogo: también va en la primera pantalla de Inicio, sin «Cancelar» y con
 * otro texto en el botón.
 */
export function AddWorldForm({ from = null, onClose, onAdded, onShowLocal, genVersions, newestGenVersion, busy, setBusy, submitLabel = 'Agregar mundo' }) {
  const caps = useCapabilities();
  const options = versionOptions(genVersions, newestGenVersion);
  const [platform, setPlatform] = useState(() => from?.platform ?? readLastPlatform());
  const [name, setName] = useState(from?.name ?? '');
  const [seed, setSeed] = useState(from?.seed ?? '');
  const [version, setVersion] = useState(() => (from ? versionValue(options, from.gameVersion) : { choice: options[0], custom: '' }));
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const refs = { platform: useRef(null), name: useRef(null), seed: useRef(null), version: useRef(null) };

  const note = generationNote(genVersions, version);
  // Se muestra mientras escribe, para que vea qué número se va a usar.
  const typedSeed = seed.trim() ? parseSeedInput(seed) : null;
  const textSeed = typedSeed?.ok && typedSeed.kind === 'text' ? typedSeed : null;

  /** Cambia un campo y quita su error: se vuelve a revisar al agregar. */
  const edit = (field, set) => (value) => {
    set(value);
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
    setSubmitError(null);
  };

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { errors: found, input } = readAddForm({ platform, name, seed, version }, { wrongSeed: from?.seed ?? null });
    setErrors(found);
    if (!input) {
      const field = refs[ADD_FIELDS.find((f) => found[f])].current;
      (field?.tagName === 'FIELDSET' ? field.querySelector('input') : field)?.focus();
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      // Sin genVersion: el servicio la calcula con el motor (la misma que se muestra abajo).
      const world = await atlas.worlds.add(input);
      saveLastPlatform(input.platform);
      setBusy(false);
      onAdded(world);
    } catch (err) {
      setBusy(false);
      setSubmitError(err.message);
    }
  }

  return (
    <form className="modal-form" onSubmit={submit} noValidate>
      <PlatformField value={platform} onChange={edit('platform', setPlatform)} error={errors.platform} groupRef={refs.platform} disabled={busy} />

      {platform === 'pc' && caps.localWorlds && !from && (
        <div className="notice notice-ok">
          <Icon name="monitor" strokeWidth={2} color="var(--accent)" className="notice-icon" />
          <div className="notice-body">
            <span>
              Los mundos de esta PC no hace falta escribirlos: salen en la lista «Encontrados en esta PC» con su semilla y su versión. Escribe aquí los
              que tengas en otra PC.
            </span>
            <button type="button" className="btn-link" onClick={onShowLocal} disabled={busy}>
              Ver la lista
            </button>
          </div>
        </div>
      )}

      <TextField label="Nombre del mundo" value={name} onChange={edit('name', setName)} error={errors.name} inputRef={refs.name} maxLength={120} />

      <TextField
        label="Semilla"
        help="En el juego, en cualquier plataforma: Editar mundo → Juego → Semilla. Puede ser negativa (con el signo -), o el texto que escribiste al crear el mundo."
        value={seed}
        onChange={edit('seed', setSeed)}
        error={errors.seed}
        inputRef={refs.seed}
        className="input-mono"
        data-field="seed"
        spellCheck={false}
        autoCapitalize="none"
      >
        <span className="field-help" role="status" hidden={!textSeed}>
          {textSeed && (
            <>
              La semilla de texto “{textSeed.text}” equivale a <span className="input-mono">{textSeed.seed}</span>. Si el mundo se creó antes de la
              versión 1.18.30, mejor copia el número que muestra el juego.
            </>
          )}
        </span>
      </TextField>

      <VersionField
        options={options}
        value={version}
        onChange={edit('version', setVersion)}
        error={errors.version}
        inputRef={refs.version}
        help="Aparece en la pantalla de inicio del juego, abajo a la derecha."
      />

      {note && (
        <div className="notice notice-ok">
          <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
          <span>{note}</span>
        </div>
      )}

      {submitError && (
        <div className="notice notice-error" role="alert">
          <span>No se pudo agregar el mundo: {submitError}</span>
        </div>
      )}

      <div className="modal-actions">
        {onClose && (
          <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Agregando…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
