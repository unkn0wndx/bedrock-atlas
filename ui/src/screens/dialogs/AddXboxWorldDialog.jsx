// Agregar mundo de Xbox (docs/design/canvas/AgregarXbox.dc.html).
// En Xbox no hay acceso a archivos: el usuario copia nombre, semilla y versión desde el juego.
// La semilla puede ser el número que muestra el juego o el texto con que se creó el
// mundo; el texto se convierte en número como lo hace Bedrock (core/worlds/seed.mjs).

import { useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { gameVersionChoices, genForGame } from '../../api/generations.js';
import { parseSeedInput, parseWorldName } from '../../api/validate.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';

/**
 * @param {{
 *   open: boolean,
 *   onClose: () => void,
 *   onAdded: (world: import('../../../../core/api/contract.mjs').World) => void,
 *   genVersions: string[]|null,      generaciones del motor (null mientras carga)
 *   newestGenVersion: string|null,
 * }} props
 */
export default function AddXboxWorldDialog({ open, onClose, onAdded, genVersions, newestGenVersion }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      showClose
      title="Agregar mundo de Xbox"
      lead="En Xbox no podemos leer tus mundos, así que copia estos datos desde el juego."
      initialFocus="input"
    >
      <XboxForm onClose={onClose} onAdded={onAdded} genVersions={genVersions} newestGenVersion={newestGenVersion} busy={busy} setBusy={setBusy} />
    </Modal>
  );
}

function XboxForm({ onClose, onAdded, genVersions, newestGenVersion, busy, setBusy }) {
  const ids = { name: useId(), seed: useId(), version: useId() };
  const choices = genVersions?.length ? gameVersionChoices(genVersions) : [newestGenVersion ?? '26.60', '1.21.132', '1.21.120'];
  const [name, setName] = useState('');
  const [seed, setSeed] = useState('');
  const [version, setVersion] = useState(choices[0]);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const nameRef = useRef(null);
  const seedRef = useRef(null);

  const gen = genVersions?.length ? genForGame(genVersions, version) : null;
  // Se muestra mientras escribe, para que vea qué número se va a usar.
  const textSeed = seed.trim() ? parseSeedInput(seed) : null;
  const showTextSeed = textSeed?.ok && textSeed.kind === 'text';

  function validate() {
    const n = parseWorldName(name);
    const s = parseSeedInput(seed);
    const next = {};
    if (!n.ok) next.name = n.error;
    if (!s.ok) next.seed = s.error;
    setErrors(next);
    return { next, name: n, seed: s };
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const result = validate();
    if (result.next.name) return nameRef.current?.focus();
    if (result.next.seed) return seedRef.current?.focus();
    setBusy(true);
    setSubmitError(null);
    try {
      // Sin genVersion: el servicio la calcula con el motor (la misma que se muestra abajo).
      const world = await atlas.worlds.add({ name: result.name.name, seed: result.seed.seed, platform: 'xbox', gameVersion: version });
      setBusy(false);
      onAdded(world);
    } catch (err) {
      setBusy(false);
      setSubmitError(err.message);
    }
  }

  const fieldError = (key) =>
    errors[key] ? (
      <span id={`${ids[key]}-error`} className="field-error">
        {errors[key]}
      </span>
    ) : null;

  return (
    <form className="modal-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor={ids.name} className="field-label">
          Nombre del mundo
        </label>
        <input
          ref={nameRef}
          id={ids.name}
          className="input"
          type="text"
          value={name}
          autoComplete="off"
          maxLength={120}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${ids.name}-error` : undefined}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => errors.name && validate()}
        />
        {fieldError('name')}
      </div>

      <div className="field">
        <label htmlFor={ids.seed} className="field-label">
          Semilla
        </label>
        <input
          ref={seedRef}
          id={ids.seed}
          className="input input-mono"
          type="text"
          value={seed}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={errors.seed ? true : undefined}
          aria-describedby={`${ids.seed}-help${showTextSeed ? ` ${ids.seed}-text` : ''}${errors.seed ? ` ${ids.seed}-error` : ''}`}
          onChange={(e) => setSeed(e.target.value)}
          onBlur={() => errors.seed && validate()}
        />
        <span id={`${ids.seed}-help`} className="field-help">
          En el juego: Editar mundo → Juego → Semilla. Puede ser negativa, o el texto que escribiste al crear el mundo.
        </span>
        <span id={`${ids.seed}-text`} className="field-help" role="status" hidden={!showTextSeed}>
          {showTextSeed && (
            <>
              La seed de texto “{textSeed.text}” equivale a <span className="input-mono">{textSeed.seed}</span>. Si el mundo se creó antes de la
              versión 1.18.30, mejor copia el número que muestra el juego.
            </>
          )}
        </span>
        {fieldError('seed')}
      </div>

      <div className="field">
        <label htmlFor={ids.version} className="field-label">
          Versión del juego
        </label>
        <select id={ids.version} className="select" value={version} aria-describedby={`${ids.version}-help`} onChange={(e) => setVersion(e.target.value)}>
          {choices.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
        <span id={`${ids.version}-help`} className="field-help">
          Aparece abajo a la derecha en la pantalla de inicio del juego.
        </span>
      </div>

      {gen && (
        <div className="notice notice-ok">
          <Icon name="check" strokeWidth={2.2} color="var(--accent)" className="notice-icon" />
          <span>El mapa se calculará con la generación {gen}.</span>
        </div>
      )}

      {submitError && (
        <div className="notice notice-error" role="alert">
          <span>No se pudo agregar el mundo: {submitError}</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Agregando…' : 'Agregar mundo'}
        </button>
      </div>
    </form>
  );
}
