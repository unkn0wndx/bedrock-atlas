// Editar un mundo: nombre, dónde juegas y versión del juego. En un mundo de esta PC la versión se
// lee del juego, así que solo se cambia el nombre.
// La semilla no se edita: es la identidad del mapa, y las marcas se guardan por las posiciones
// que salen de ella. Si está mal escrita, se agrega el mundo otra vez con la buena.

import { useEffect, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import Modal, { useRequestClose } from '../../components/Modal.jsx';
import { PlatformField, TextField, VersionField } from './WorldFields.jsx';
import { readEditForm, versionOptions, versionValue } from './world-form.js';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   world: import('../../../../core/api/contract.mjs').World|null,   abierto si hay mundo
 *   fromThisPc: boolean|null,        null mientras todavía se buscan los mundos de esta PC
 *   onClose: () => void,
 *   onSaved: (world: import('../../../../core/api/contract.mjs').World) => void,
 *   onWrongSeed: (world: import('../../../../core/api/contract.mjs').World) => void,   abre "Agregar" con sus datos
 *   genVersions: string[]|null,
 *   newestGenVersion: string|null,
 * }} props
 */
export default function EditWorldDialog({ world, fromThisPc, onClose, onSaved, onWrongSeed, genVersions, newestGenVersion }) {
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <Modal open={!!world} onClose={onClose} busy={busy} dirty={dirty} showClose title={world ? t('Editar {name}', { name: world.name }) : ''} initialFocus="input">
      {world && (
        <EditWorldForm
          world={world}
          fromThisPc={fromThisPc}
          onClose={onClose}
          onSaved={onSaved}
          onWrongSeed={onWrongSeed}
          genVersions={genVersions}
          newestGenVersion={newestGenVersion}
          busy={busy}
          setBusy={setBusy}
          onDirty={setDirty}
        />
      )}
    </Modal>
  );
}

function EditWorldForm({ world, fromThisPc, onClose, onSaved, onWrongSeed, genVersions, newestGenVersion, busy, setBusy, onDirty }) {
  const requestClose = useRequestClose();
  const options = versionOptions(genVersions, newestGenVersion);
  const [saved] = useState(() => versionValue(options, world.gameVersion));
  const [name, setName] = useState(world.name);
  const [platform, setPlatform] = useState(world.platform);
  const [version, setVersion] = useState(saved);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const nameRef = useRef(null);
  const versionRef = useRef(null);

  const dirty = name !== world.name || platform !== world.platform || version.choice !== saved.choice || version.custom !== saved.custom;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const edit = (field, set) => (value) => {
    set(value);
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
    setSubmitError(null);
  };

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { errors: found, patch } = readEditForm(world, fromThisPc === false ? { name, platform, version } : { name });
    setErrors(found);
    if (!patch) return (found.name ? nameRef : versionRef).current?.focus();
    if (!Object.keys(patch).length) return onClose();
    setBusy(true);
    setSubmitError(null);
    try {
      const updated = await atlas.worlds.update(world.id, patch);
      setBusy(false);
      onSaved(updated);
    } catch (err) {
      setBusy(false);
      setSubmitError(err.message);
    }
  }

  return (
    <form className="modal-form" onSubmit={submit} noValidate>
      <TextField label={t('Nombre del mundo')} value={name} onChange={edit('name', setName)} error={errors.name} inputRef={nameRef} disabled={busy} maxLength={120} />

      {fromThisPc === null ? (
        <p className="field-help" role="status">
          {t('Buscando este mundo en la carpeta del juego…')}
        </p>
      ) : fromThisPc ? (
        <p className="field-help">
          {t('Está en esta PC: la app lee la semilla y la versión ({gameVersion}) de la carpeta del juego, y la versión se actualiza sola.', { gameVersion: world.gameVersion ?? t('sin anotar') })}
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
            help={t('Cámbiala cuando actualices el juego. El mapa sigue en la generación {genVersion}: si hay una más nueva, te avisamos en la tarjeta.', { genVersion: world.genVersion })}
          />
          <div className="field">
            <span className="field-label">{t('Semilla')}</span>
            <span className="input-mono seed-value">{world.seed}</span>
            <span className="field-help">
              {t('La semilla no se puede cambiar, porque todo lo que anotaste depende de ella. Si está mal escrita, agrega el mundo otra vez con la correcta y luego borra este.')}
            </span>
            <button type="button" className="btn-link" onClick={() => onWrongSeed(world)} disabled={busy}>
              {t('Agregarlo con otra semilla')}
            </button>
          </div>
        </>
      )}

      {submitError && (
        <div className="notice notice-error" role="alert">
          <span>{t('No se pudo guardar: {error}', { error: submitError })}</span>
        </div>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={requestClose} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? t('Guardando…') : t('Guardar')}
        </button>
      </div>
    </form>
  );
}
