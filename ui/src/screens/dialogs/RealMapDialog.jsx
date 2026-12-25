// "Mapa real" (ADR 0031): elegir una copia del mundo que está en esta PC, leerla, ver cómo es y ligarla a un
// mundo de la app, que puede ser uno que se juega en otro lado. También lo actualiza y lo quita.
//
// Lo que se lee queda guardado sin ligar hasta que se toca «Usar este mapa»: si el diálogo se cierra antes, se
// borra. Si se cierra mientras lee, se cancela.

import { useEffect, useId, useRef, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Icon from '../../components/Icon.jsx';
import Modal from '../../components/Modal.jsx';
import { capitalize, formatBytes, formatDaysAgo, formatPercent, formatWhen } from '../../components/format.js';
import { useSyncStatus } from '../../components/sync-status.js';
import RealMapImage from './RealMapImage.jsx';
import { COPY_FILE_FILTERS, createCopyReader, isCopyFile, readingPercent, sameFolder, seedNote, sortCopies, suggestedCopy } from './real-map-copies.mjs';
import { loadPreview } from './real-map-preview.mjs';
import { splitPath } from './world-file-text.js';
import './real-map.css';
import { formatNumber, perLanguage, t } from '../../../../core/i18n/index.mjs';

/**
 * @typedef {import('../../../../core/api/contract.mjs').World} World
 * @typedef {{ path: string, name: string, lastPlayedAt?: string|null }} Copy
 */

const readCopy = createCopyReader(() => atlas.realMaps);

function titleOf(step, { name }) {
  if (step.id === 'reading') return t('Leyendo la copia del mundo');
  if (step.id === 'failed') return t('No se pudo leer la copia del mundo');
  if (step.id === 'preview') return t('¿Usar este mapa en {name}?', { name });
  if (step.id === 'remove') return t('¿Quitar el mapa real de {name}?', { name });
  return t('Mapa real de {name}', { name });
}

function leadOf(step, world) {
  if (step.id === 'choose') {
    return world.realMap
      ? t('Para actualizarlo, elige una copia más nueva del mundo. La app solo la lee: no le cambia nada, y después la puedes borrar.')
      : t('Elige una copia del mundo que esté en esta PC, y el mapa lo muestra como es de verdad. La app solo la lee: no le cambia nada, y después la puedes borrar.');
  }
  return step.id === 'reading' ? t('Tarda unos segundos, o un par de minutos si el mundo es muy grande.') : null;
}

/** Al pasar de un paso a otro, el botón que se tocó ya no está: el foco va a lo primero del paso nuevo. */
function useStepFocus() {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    ref.current?.closest('dialog')?.scrollTo(0, 0);
  }, []);
  return ref;
}

/**
 * Solo se abre donde se pueden leer los mundos de la PC (`localWorlds` y `fileDialogs`).
 * @param {{
 *   world: World|null,             a qué mundo se le pone; abierto si hay uno
 *   path?: string|null,            la copia ya elegida: empieza a leerla sin preguntar
 *   onClose: () => void,
 *   onLinked: (world: World) => void,   ya usa el mapa nuevo o, si `world.realMap` es null, se le quitó
 * }} props
 */
export default function RealMapDialog({ world, path = null, onClose, onLinked }) {
  const caps = useCapabilities();
  const open = Boolean(world) && caps.localWorlds && caps.fileDialogs;
  const [busy, setBusy] = useState(false);
  const [chosen, setStep] = useState(null); // null: el primer paso
  const reading = useRef(null);
  const unused = useRef(null); // id de lo que se leyó y todavía no usa ningún mundo

  const given = path && world ? { path, name: sameFolder(path, world.sourceFolder) ? world.name : splitPath(path).name } : null;
  const step = chosen ?? (given ? { id: 'reading', copy: given } : { id: 'choose' });

  /** Suelta lo que haya a medias: la lectura en curso o un mapa leído que no se usó. */
  function drop() {
    reading.current?.cancel();
    reading.current = null;
    if (unused.current) atlas.realMaps.discard(unused.current).catch(() => {});
    unused.current = null;
  }

  /** @param {Copy} copy */
  async function read(copy) {
    drop();
    const mine = readCopy(copy.path);
    reading.current = mine;
    setStep({ id: 'reading', copy });
    try {
      const info = await mine.done;
      if (reading.current !== mine || !info) return;
      reading.current = null;
      unused.current = info.id;
      setStep({ id: 'preview', copy, info });
    } catch (err) {
      if (reading.current !== mine) return;
      reading.current = null;
      setStep({ id: 'failed', copy, error: err.message });
    }
  }

  function chooseAgain() {
    drop();
    setStep({ id: 'choose' });
  }

  async function link(mapId) {
    setBusy(true);
    try {
      const updated = await atlas.realMaps.link(world.id, mapId);
      unused.current = null;
      setBusy(false);
      onLinked(updated);
    } catch (err) {
      setBusy(false);
      throw err;
    }
  }

  useEffect(() => {
    if (!open) return undefined;
    if (given) read(given);
    return () => {
      drop();
      setStep(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, world?.id, path]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={busy}
      showClose
      wide={step.id === 'preview'}
      title={open ? titleOf(step, world) : ''}
      lead={open ? leadOf(step, world) : null}
      initialFocus="[data-first]"
    >
      {step.id === 'choose' && <ChooseCopy world={world} onRead={read} onRemove={() => setStep({ id: 'remove' })} onClose={onClose} />}
      {step.id === 'reading' && <Reading key={step.copy.path} copy={step.copy} onCancel={step.copy.path === path ? onClose : chooseAgain} />}
      {step.id === 'failed' && <Failed copy={step.copy} error={step.error} onRetry={() => read(step.copy)} onAnother={chooseAgain} onClose={onClose} />}
      {step.id === 'preview' && <Preview key={step.info.id} world={world} copy={step.copy} info={step.info} busy={busy} onUse={() => link(step.info.id)} onAnother={chooseAgain} onClose={onClose} />}
      {step.id === 'remove' && <Remove world={world} busy={busy} onRemove={() => link(null)} onBack={chooseAgain} />}
    </Modal>
  );
}

function ErrorNotice({ children }) {
  return (
    <div className="notice notice-error" role="alert">
      <span>{children}</span>
    </div>
  );
}

const SIGN_TEXTS = perLanguage(() => ({
  own: t('Es la carpeta de este mundo'),
  again: t('Se llama como la copia que usaste la otra vez'),
  seed: t('Tiene la misma semilla'),
  name: t('Se llama parecido'),
}));

function ChooseCopy({ world, onRead, onRemove, onClose }) {
  const groupName = useId();
  const listId = useId();
  const first = useStepFocus();
  const alive = useRef(true);
  const [copies, setCopies] = useState(null);
  const [searching, setSearching] = useState(true);
  const [listError, setListError] = useState(null);
  const [pickError, setPickError] = useState(null);
  const [choice, setChoice] = useState(null);
  const selected = copies?.find((c) => c.sourceFolder === choice && !c.error) ?? null;
  const suggested = copies && suggestedCopy(copies);

  async function show(detecting) {
    const found = sortCopies(await detecting, world);
    if (!alive.current) return;
    setCopies(found);
    setChoice((now) => now ?? suggestedCopy(found)?.sourceFolder ?? null);
    setListError(null);
  }

  async function search() {
    setSearching(true);
    try {
      // Enseguida, la lista; medirlos y ver cuáles están hechos a mano tarda unos segundos más.
      if (!copies) await show(atlas.worlds.detectLocal({ sizes: false }));
      await show(atlas.worlds.detectLocal());
    } catch (err) {
      if (alive.current) setListError(err.message);
    } finally {
      if (alive.current) setSearching(false);
    }
  }

  useEffect(() => {
    alive.current = true;
    search();
    return () => {
      alive.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function pick(open) {
    setPickError(null);
    try {
      const path = await open();
      if (path && alive.current) onRead({ path, name: splitPath(path).name });
    } catch (err) {
      setPickError(err.message);
    }
  }

  return (
    <>
      {world.realMap && (
        <div className="backup-summary real-map-now">
          <span className="backup-summary-icon">
            <Icon name="map" size={22} art={32} />
          </span>
          <div className="backup-summary-text">
            <span className="strong">{t('El mapa real de ahora salió de «{name}»', { name: world.realMap.name })}</span>
            <span className="small muted">
              {t('Leído {when}', { when: formatWhen(world.realMap.readAt) })} · {formatBytes(world.realMap.sizeBytes)}
            </span>
          </div>
          <button type="button" className="btn btn-danger" onClick={onRemove}>
            {t('Quitar mapa real')}
          </button>
        </div>
      )}

      <section aria-labelledby={listId} className="stack-6">
        <div className="real-map-head">
          <h2 id={listId} ref={first} tabIndex={-1} data-first>
            {t('Mundos del juego en esta PC')}
          </h2>
          <button type="button" className="btn-link" onClick={() => !searching && search()} aria-disabled={searching || undefined}>
            {searching ? t('Buscando…') : t('Buscar otra vez')}
          </button>
        </div>
        {listError && <ErrorNotice>{t('No pudimos revisar la carpeta del juego: {error}', { error: listError })}</ErrorNotice>}
        {!copies && !listError && (
          <p className="muted" role="status">
            {t('Buscando mundos de Minecraft Bedrock…')}
          </p>
        )}
        {copies?.length === 0 && <p className="muted">{t('No encontramos mundos del juego en esta PC. Si la copia está en otro lugar, elígela aquí abajo.')}</p>}
        {copies?.length > 0 && (
          <div role="radiogroup" aria-labelledby={listId} className="choice-group real-map-copies">
            {copies.map((copy) => (
              <CopyChoice key={copy.sourceFolder} copy={copy} suggested={copy === suggested} name={groupName} checked={copy === selected} onChange={() => setChoice(copy.sourceFolder)} />
            ))}
          </div>
        )}
      </section>

      <div className="real-map-elsewhere">
        <span className="strong">{t('¿La copia está en otro lugar?')}</span>
        <div className="real-map-buttons">
          <button type="button" className="btn" onClick={() => pick(() => atlas.dialog.pickFolder())}>
            <Icon name="monitor" size={16} />
            {t('Elegir otra carpeta…')}
          </button>
          <button type="button" className="btn" onClick={() => pick(() => atlas.dialog.openFile({ title: t('Elegir una copia del mundo'), filters: COPY_FILE_FILTERS() }))}>
            <Icon name="file" size={16} />
            {t('Elegir un archivo .mcworld…')}
          </button>
        </div>
        {pickError && <ErrorNotice>{pickError}</ErrorNotice>}
        <p className="small muted">
          {t('¿No tienes una copia? Si el mundo está en tu Realm, abre Minecraft en esta PC, entra a los ajustes del Realm y descarga el mundo. Después toca «Buscar otra vez».')}
        </p>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cancelar')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!selected}
          onClick={() => onRead({ path: selected.sourceFolder, name: selected.name || t('Mundo sin nombre'), lastPlayedAt: selected.lastPlayedAt })}
        >
          {t('Leer esta copia')}
        </button>
      </div>
    </>
  );
}

function CopyChoice({ copy, suggested, name, checked, onChange }) {
  const helpId = useId();
  const facts = [copy.gameVersion && `Bedrock ${copy.gameVersion}`, copy.sizeBytes > 0 && formatBytes(copy.sizeBytes), copy.lastPlayedAt && t('usado {when}', { when: formatDaysAgo(copy.lastPlayedAt) })];
  return (
    <label className="choice">
      <input type="radio" name={name} checked={checked} disabled={Boolean(copy.error)} onChange={onChange} aria-describedby={helpId} />
      <span className="choice-text">
        <span className="real-map-copy-name">
          <span className="strong">{copy.name || t('Mundo sin nombre')}</span>
          {suggested && <span className="badge real-map-suggested">{t('Sugerida')}</span>}
          {copy.isCustomMap && <span className="badge">{t('Hecho a mano')}</span>}
        </span>
        <span id={helpId} className="choice-text">
          <span className="small muted">{facts.filter(Boolean).join(' · ')}</span>
          {copy.sign && <span className="small muted">{SIGN_TEXTS()[copy.sign]}</span>}
          {copy.error && <span className="small danger-text">{t('No se pudo leer este mundo: {error}', { error: copy.error })}</span>}
        </span>
      </span>
    </label>
  );
}

const STEP_TEXTS = perLanguage(() => ({ unpacking: t('Abriendo el archivo…'), reading: t('Leyendo el terreno…'), saving: t('Guardando el mapa…') }));

function Reading({ copy, onCancel }) {
  const first = useStepFocus();
  const labelId = useId();
  const file = isCopyFile(copy.path);
  const [now, setNow] = useState({ step: file ? 'unpacking' : 'reading', percent: 0 });

  useEffect(() => {
    let alive = true;
    const timer = setInterval(async () => {
      const progress = await atlas.realMaps.progress().catch(() => null);
      if (alive && progress) setNow((before) => ({ step: progress.step, percent: Math.max(before.percent, readingPercent(progress, file)) }));
    }, 300);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [file]);

  return (
    <>
      <div className="real-map-reading">
        <span className="strong world-file-name">{copy.name}</span>
        <div className="progress" role="progressbar" aria-labelledby={labelId} aria-valuemin={0} aria-valuemax={100} aria-valuenow={now.percent}>
          <span style={{ width: `${now.percent}%` }} />
        </div>
        <span className="small muted real-map-step">
          <span id={labelId} role="status">
            {STEP_TEXTS()[now.step]}
          </span>
          <span aria-hidden="true">{formatPercent(now.percent)}</span>
        </span>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" ref={first} data-first onClick={onCancel}>
          {t('Cancelar')}
        </button>
      </div>
    </>
  );
}

function Failed({ copy, error, onRetry, onAnother, onClose }) {
  const first = useStepFocus();
  return (
    <>
      <p className="strong world-file-name">{copy.name}</p>
      <ErrorNotice>{error}</ErrorNotice>
      <p className="muted">{t('No cambió nada: ni la copia ni tu mundo.')}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn" onClick={onAnother}>
          {t('Elegir otra copia')}
        </button>
        <button type="button" className="btn btn-primary" ref={first} data-first onClick={onRetry}>
          {t('Reintentar')}
        </button>
      </div>
    </>
  );
}

function Preview({ world, copy, info, busy, onUse, onAnother, onClose }) {
  const first = useStepFocus();
  const { status } = useSyncStatus();
  const [image, setImage] = useState(null);
  const [imageError, setImageError] = useState(null);
  const [error, setError] = useState(null);
  const synced = status != null && status.state !== 'off';
  const note = seedNote(info, world);
  const { x0, z0, x1, z1 } = info.bounds;

  async function draw() {
    setImageError(null);
    try {
      const drawn = await loadPreview(atlas.realMaps, info.id);
      if (!drawn) throw new Error(t('Faltan datos del mapa.'));
      setImage(drawn);
    } catch (err) {
      setImageError(err.message);
    }
  }
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function use() {
    setError(null);
    try {
      await onUse();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <div className="real-map-preview">
        <div className="real-map-frame">
          {image && <RealMapImage image={image} label={t('Mapa real de «{name}», visto desde arriba', { name: info.name })} className="real-map-image" />}
          {!image && !imageError && (
            <span className="muted" role="status">
              {t('Dibujando el mapa…')}
            </span>
          )}
          {imageError && (
            <div className="stack-6">
              <span role="alert">{t('No se pudo dibujar la vista previa: {error}', { error: imageError })}</span>
              <button type="button" className="btn btn-sm" onClick={draw}>
                {t('Reintentar')}
              </button>
            </div>
          )}
        </div>
        <div className="real-map-side">
          <dl className="real-map-facts">
            <Fact label={t('Copia del mundo')} value={info.name} />
            <Fact label={t('Tamaño')} value={t('{width} × {height} bloques', { width: formatNumber(x1 - x0), height: formatNumber(z1 - z0) })} />
            <Fact label={t('Versión')} value={info.gameVersion ? `Bedrock ${info.gameVersion}` : t('Sin anotar')} />
            {copy.lastPlayedAt ? <Fact label={t('Último uso')} value={capitalize(formatDaysAgo(copy.lastPlayedAt))} /> : <Fact label={t('Leída')} value={capitalize(formatWhen(info.readAt))} />}
          </dl>
          {note === 'normal' && (
            <p className="small muted">{t('La semilla de la copia no es la de {name}. Es normal en un mundo hecho a mano, y no pasa nada: el mapa real no depende de ella.', { name: world.name })}</p>
          )}
          {note === 'other-world' && (
            <div className="notice notice-warn">
              <Icon name="warning" color="var(--warn)" className="notice-icon" />
              <span>{t('La semilla de la copia no es la de {name}, así que puede ser de otro mundo. Revisa que la imagen se parezca al tuyo.', { name: world.name })}</span>
            </div>
          )}
          <p className="small muted">
            {synced
              ? t('El mapa se guarda en la app y llega a tus otros dispositivos con la sincronización. Tus marcas y marcadores no cambian.')
              : t('El mapa se guarda en la app. Tus marcas y marcadores no cambian.')}
          </p>
        </div>
      </div>

      {error && <ErrorNotice>{t('No se pudo guardar: {error}', { error })}</ErrorNotice>}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" onClick={onClose} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn" onClick={onAnother} disabled={busy}>
          {t('Elegir otra copia')}
        </button>
        <button type="button" className="btn btn-primary" ref={first} data-first onClick={use} disabled={busy}>
          {busy ? t('Guardando…') : t('Usar este mapa')}
        </button>
      </div>
    </>
  );
}

function Fact({ label, value }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

function Remove({ world, busy, onRemove, onBack }) {
  const first = useStepFocus();
  const { status } = useSyncStatus();
  const [error, setError] = useState(null);
  const synced = status != null && status.state !== 'off';

  async function remove() {
    setError(null);
    try {
      await onRemove();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <ul className="bullets">
        <li>
          {world.isCustomMap
            ? t('El mapa vuelve a dibujarse con la semilla. Como es un mundo hecho a mano, no se va a parecer al del juego.')
            : t('El mapa vuelve a dibujarse con la semilla.')}
        </li>
        <li>{t('Tus marcas y marcadores no se tocan.')}</li>
        {synced && <li>{t('Tienes la sincronización encendida: también se quita en tus otros dispositivos.')}</li>}
        <li>{t('Para usarlo otra vez hay que volver a leer una copia del mundo.')}</li>
      </ul>

      {error && <ErrorNotice>{t('No se pudo quitar: {error}', { error })}</ErrorNotice>}

      <div className="modal-actions">
        <button type="button" className="btn btn-outline" ref={first} data-first onClick={onBack} disabled={busy}>
          {t('Cancelar')}
        </button>
        <button type="button" className="btn btn-danger" onClick={remove} disabled={busy}>
          {busy ? t('Quitando…') : t('Quitar mapa real')}
        </button>
      </div>
    </>
  );
}
