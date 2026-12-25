// Editar un mundo: nombre, dónde juegas, versión del juego y si está hecho a mano, con su mapa real
// (ADR 0031). En un mundo de esta PC la versión se lee del juego, así que esa no se cambia.
// La semilla no se edita: es la identidad del mapa, y las marcas se guardan por las posiciones
// que salen de ella. Si está mal escrita, se agrega el mundo otra vez con la buena.

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import Modal, { useRequestClose } from '../../components/Modal.jsx';
import Switch from '../../components/Switch.jsx';
import { formatWhen } from '../../components/format.js';
import { PlatformField, TextField, VersionField } from './WorldFields.jsx';
import { saveFineWorld } from './real-map-offer.mjs';
import { readEditForm, versionOptions, versionValue } from './world-form.js';
import './real-map.css';
import { t } from '../../../../core/i18n/index.mjs';

/**
 * @param {{
 *   world: import('../../../../core/api/contract.mjs').World|null,   abierto si hay mundo
 *   fromThisPc: boolean|null,        null mientras todavía se buscan los mundos de esta PC
 *   onClose: () => void,
 *   onSaved: (world: import('../../../../core/api/contract.mjs').World) => void,
 *   onWrongSeed: (world: import('../../../../core/api/contract.mjs').World) => void,   abre "Agregar" con sus datos
 *   onRealMap: (world: import('../../../../core/api/contract.mjs').World) => void,     abre el diálogo del mapa real, con los cambios ya guardados
 *   genVersions: string[]|null,
 *   newestGenVersion: string|null,
 * }} props
 */
export default function EditWorldDialog({ world, fromThisPc, onClose, onSaved, onWrongSeed, onRealMap, genVersions, newestGenVersion }) {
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
          onRealMap={onRealMap}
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

function EditWorldForm({ world, fromThisPc, onClose, onSaved, onWrongSeed, onRealMap, genVersions, newestGenVersion, busy, setBusy, onDirty }) {
  const requestClose = useRequestClose();
  const options = versionOptions(genVersions, newestGenVersion);
  const [saved] = useState(() => versionValue(options, world.gameVersion));
  const [name, setName] = useState(world.name);
  const [platform, setPlatform] = useState(world.platform);
  const [isCustomMap, setIsCustomMap] = useState(Boolean(world.isCustomMap));
  const [version, setVersion] = useState(saved);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const nameRef = useRef(null);
  const versionRef = useRef(null);

  const dirty = name !== world.name || isCustomMap !== Boolean(world.isCustomMap) || platform !== world.platform || version.choice !== saved.choice || version.custom !== saved.custom;
  useEffect(() => {
    onDirty(dirty);
    return () => onDirty(false);
  }, [dirty, onDirty]);

  const edit = (field, set) => (value) => {
    set(value);
    setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
    setSubmitError(null);
  };

  /** Guarda lo que cambió, si cambió algo, y sigue con `next`. */
  async function save(next, unchanged = next) {
    if (busy) return;
    const { errors: found, patch } = readEditForm(world, fromThisPc === false ? { name, isCustomMap, platform, version } : { name, isCustomMap });
    setErrors(found);
    if (!patch) return (found.name ? nameRef : versionRef).current?.focus();
    if (!Object.keys(patch).length) return unchanged(world);
    setBusy(true);
    setSubmitError(null);
    try {
      const updated = await atlas.worlds.update(world.id, patch);
      if (patch.isCustomMap === false) saveFineWorld(world.id); // manda lo que se dijo aquí, no lo que se detecte
      setBusy(false);
      next(updated);
    } catch (err) {
      setBusy(false);
      setSubmitError(err.message);
    }
  }

  return (
    <form
      className="modal-form"
      onSubmit={(event) => {
        event.preventDefault();
        save(onSaved, onClose);
      }}
      noValidate
    >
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

      <CustomMapField checked={isCustomMap} onChange={edit('isCustomMap', setIsCustomMap)} disabled={busy} />
      <RealMapField world={world} onOpen={() => save(onRealMap)} disabled={busy} />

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

function CustomMapField({ checked, onChange, disabled }) {
  const id = useId();
  return (
    <div className="switch-field">
      <div className="field">
        <span id={id} className="field-label">
          {t('Es un mundo hecho a mano')}
        </span>
        <span id={`${id}-help`} className="field-help">
          {t('Con WorldPainter u otro programa, o descargado. La semilla no dice cómo es su terreno, así que el mapa no muestra las estructuras calculadas en la superficie, salvo las que ya revisaste.')}
        </span>
      </div>
      <Switch checked={checked} onChange={onChange} labelledBy={id} describedBy={`${id}-help`} disabled={disabled} />
    </div>
  );
}

/** Si tiene mapa real y de qué copia salió. En la PC se pone o se actualiza; al teléfono llega con la sincronización. */
function RealMapField({ world, onOpen, disabled }) {
  const caps = useCapabilities();
  const id = useId();
  const { realMap } = world;
  const canRead = caps.localWorlds && caps.fileDialogs;
  if (!realMap && !canRead && !caps.sync) return null; // la web: no hay forma de que le llegue uno
  return (
    <div className="field">
      <span id={id} className="field-label">
        {t('Mapa real')}
      </span>
      <span className="field-help">
        {realMap
          ? t('El mapa se dibuja como es de verdad, con lo que se leyó de «{name}» {when}.', { name: realMap.name, when: formatWhen(realMap.readAt) })
          : canRead
            ? t('No tiene. Si guardas una copia del mundo en esta PC, el mapa puede mostrarlo como es de verdad, aunque lo juegues en otro lado.')
            : t('No tiene. Se agrega desde la app en la PC, con una copia del mundo, y llega aquí con la sincronización.')}
      </span>
      {canRead && (
        <button type="button" className="btn real-map-open" onClick={onOpen} aria-describedby={id} disabled={disabled}>
          <Icon name="map" size={16} />
          {realMap ? t('Actualizar mapa real') : t('Usar el mapa de una copia')}
        </button>
      )}
    </div>
  );
}
