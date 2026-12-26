// Agregar un mundo escribiendo su semilla, juegues donde juegues: PC, consola o teléfono.
// (El prototipo, docs/design/canvas/AgregarXbox.dc.html, era solo para una consola.)
//
// La semilla puede ser el número que muestra el juego o el texto con que se creó el mundo; el
// texto se convierte en número como lo hace Bedrock (core/worlds/seed.mjs).
//
// También corrige una semilla mal escrita (`from`): la semilla es la identidad del mapa y no se
// edita, así que se agrega otro mundo con los mismos datos y la semilla buena.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import { parseSeedInput } from '../../api/validate.js';
import Icon from '../../components/Icon.jsx';
import Modal, { useRequestClose } from '../../components/Modal.jsx';
import { tRich } from '../../components/rich-text.js';
import { PlatformField, TextField, VersionField } from './WorldFields.jsx';
import { ADD_FIELDS, generationNote, readAddForm, readLastPlatform, saveLastPlatform, startValues, versionOptions } from './world-form.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   open: boolean,
 *   from?: import('../../../../core/api/contract.mjs').World|null,   mundo con la semilla mal escrita: llena los datos
 *   onClose: () => void,
 *   onAdded: (world: import('../../../../core/api/contract.mjs').World) => Promise<void>|void,
 *   onShowLocal: () => void,         ir a la lista "Encontrados en esta PC"
 *   onFindSeed?: () => void,         ir a "Buscar una semilla"
 *   genVersions: string[]|null,      generaciones del motor (null mientras carga)
 *   newestGenVersion: string|null,
 * }} props
 */
export default function AddWorldDialog({ open, from = null, onClose, onAdded, onShowLocal, onFindSeed, genVersions, newestGenVersion }) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      dirty={dirty}
      showClose
      title={from ? t('Agregar con otra semilla') : t('Agregar mundo')}
      lead={
        from
          ? t('Corrige la semilla de {name}. Se agrega como un mundo nuevo: lo que anotaste en el anterior se queda en el anterior.', { name: from.name })
          : t('Copia estos datos desde el juego. Con la semilla, el mapa sale igual en cualquier plataforma.')
      }
      initialFocus={from ? '[data-field="seed"]' : readLastPlatform() ? 'input[type="radio"]:checked' : 'input[type="radio"]'}
    >
      <AddWorldForm from={from} onAdded={onAdded} onShowLocal={onShowLocal} onFindSeed={onFindSeed} genVersions={genVersions} newestGenVersion={newestGenVersion} busy={busy} setBusy={setBusy} onDirty={setDirty} />
    </Modal>
  );
}

/**
 * El formulario, sin el diálogo: también va en la primera pantalla de Inicio, sin «Cancelar» y con
 * otro texto en el botón. `draft` es una caja `{ current }` donde se guarda lo escrito, para que
 * siga ahí al volver de otra pantalla; en el diálogo no hace falta, porque pregunta antes de cerrar.
 */
export function AddWorldForm({ from = null, draft = null, onAdded, onShowLocal, onFindSeed, genVersions, newestGenVersion, busy, setBusy, onDirty, submitLabel = t('Agregar mundo') }) {
  const caps = useCapabilities();
  const options = versionOptions(genVersions, newestGenVersion);
  const requestClose = useRequestClose();
  const [start] = useState(() => startValues(options, { from, draft: draft?.current, lastPlatform: readLastPlatform() }));
  const [platform, setPlatform] = useState(start.platform);
  const [name, setName] = useState(start.name);
  const [seed, setSeed] = useState(start.seed);
  const [version, setVersion] = useState(start.version);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const refs = { platform: useRef(null), name: useRef(null), seed: useRef(null), version: useRef(null) };

  // Lo escrito, no lo que se eligió de una lista: es lo que cuesta volver a poner.
  const dirty = name !== (from?.name ?? '') || seed !== (from?.seed ?? '');
  useEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);

  useEffect(() => {
    if (draft) draft.current = { platform, name, seed, version };
  }, [draft, platform, name, seed, version]);

  const note = generationNote(genVersions, version);
  // Se muestra mientras escribe, para que vea qué número se va a usar.
  const typedSeed = seed.trim() ? parseSeedInput(seed) : null;
  const textSeed = typedSeed?.ok && typedSeed.kind === 'text' ? typedSeed : null;
  const groupedSeed = typedSeed?.ok && typedSeed.grouped ? typedSeed : null;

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
    let world;
    try {
      // Sin genVersion: el servicio la calcula con el motor (la misma que se muestra abajo).
      world = await atlas.worlds.add(input);
    } catch (err) {
      setBusy(false);
      setSubmitError(err.message);
      return;
    }
    saveLastPlatform(input.platform);
    // Sigue ocupado hasta que la lista lo tenga: así un segundo clic no lo agrega otra vez.
    try {
      await onAdded(world);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="modal-form" onSubmit={submit} noValidate>
      <PlatformField value={platform} onChange={edit('platform', setPlatform)} error={errors.platform} groupRef={refs.platform} disabled={busy} />

      {platform === 'pc' && caps.localWorlds && !from && (
        <div className="notice notice-ok">
          <Icon name="monitor" color="var(--accent)" className="notice-icon" />
          <div className="notice-body">
            <span>
              {t('Los mundos de esta PC no hace falta escribirlos: salen en la lista «Encontrados en esta PC» con su semilla y su versión. Escribe aquí los que tengas en otra PC.')}
            </span>
            <button type="button" className="btn-link" onClick={onShowLocal} disabled={busy}>
              {t('Ver la lista')}
            </button>
          </div>
        </div>
      )}

      <TextField label={t('Nombre del mundo')} value={name} onChange={edit('name', setName)} error={errors.name} inputRef={refs.name} maxLength={120} />

      <TextField
        label={t('Semilla')}
        help={t('En el juego, en cualquier plataforma: Editar mundo → Juego → Semilla. Puede ser negativa (con el signo -), o el texto que escribiste al crear el mundo.')}
        value={seed}
        onChange={edit('seed', setSeed)}
        error={errors.seed}
        inputRef={refs.seed}
        className="input-mono"
        data-field="seed"
        spellCheck={false}
        autoCapitalize="none"
      >
        <span className="field-help" role="status" hidden={!textSeed && !groupedSeed}>
          {textSeed &&
            tRich('La semilla de texto «{text}» equivale a {seed}. Si el mundo se creó antes de la versión 1.18.30, mejor copia el número que muestra el juego.', {
              text: textSeed.text,
              seed: <span className="input-mono">{textSeed.seed}</span>,
            })}
          {groupedSeed && tRich('Se usa el número {seed}, sin los separadores de miles.', { seed: <span className="input-mono">{groupedSeed.seed}</span> })}
        </span>
      </TextField>
      {onFindSeed && !from && (
        <p className="field-help">
          {t('¿Todavía no creas el mundo?')}{' '}
          <button type="button" className="btn-link" onClick={onFindSeed} disabled={busy}>
            {t('Buscar una semilla')}
          </button>
        </p>
      )}

      <VersionField
        options={options}
        value={version}
        onChange={edit('version', setVersion)}
        error={errors.version}
        inputRef={refs.version}
        help={t('Aparece en la pantalla de inicio del juego, abajo a la derecha.')}
      />

      {note && (
        <div className="notice notice-ok">
          <Icon name="check" color="var(--accent)" className="notice-icon" />
          <span>{note}</span>
        </div>
      )}

      {submitError && (
        <div className="notice notice-error" role="alert">
          <span>{t('No se pudo agregar el mundo: {error}', { error: submitError })}</span>
        </div>
      )}

      <div className="modal-actions">
        {requestClose && (
          <button type="button" className="btn btn-outline" onClick={requestClose} disabled={busy}>
            {t('Cancelar')}
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? t('Agregando…') : submitLabel}
        </button>
      </div>
    </form>
  );
}
