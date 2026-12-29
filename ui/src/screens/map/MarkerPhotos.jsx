// Las fotos de un marcador (ADR 0036): elegirlas en el diálogo, verlas en su panel y abrirlas en grande. Las de una
// estructura (ADR 0042) se ponen y se quitan en su panel, que guarda cada cambio al momento.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { MARKER_PHOTOS_MAX } from '../../../../core/api/contract.mjs';
import { photoMime } from '../../../../core/photos/format.mjs';
import { atlas } from '../../api/atlas.js';
import { useCapabilities } from '../../api/capabilities.js';
import Modal from '../../components/Modal.jsx';
import { Icon } from '../../map/icons.jsx';
import { CAMERA_DONE, preparePhoto } from '../../map/photo-file.mjs';
import { t } from '../../../../core/i18n/index.mjs';
import './marker-photos.css';

/** @typedef {import('../../../../core/api/contract.mjs').MarkerPhoto} MarkerPhoto */

/**
 * La imagen de una foto guardada. Cada uno se usa con una sola foto (`key`). Si todavía no está en este
 * dispositivo, se busca otra vez cuando la sincronización vuelve a traer los marcadores (`photo` cambia).
 * @param {MarkerPhoto} photo
 * @returns {{ url: string|null, missing: boolean }}
 */
function usePhotoUrl(photo) {
  const [state, setState] = useState({ url: /** @type {string|null} */ (null), missing: false });
  const urlRef = useRef(/** @type {string|null} */ (null));
  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    },
    [],
  );
  useEffect(() => {
    if (urlRef.current) return undefined;
    let alive = true;
    const show = (bytes) => {
      if (!alive) return;
      if (bytes) urlRef.current = URL.createObjectURL(new Blob([bytes], { type: photoMime(bytes) }));
      setState({ url: urlRef.current, missing: !bytes });
    };
    atlas.photos.read(photo.id).then(show, () => show(null));
    return () => {
      alive = false;
    };
  }, [photo]);
  return state;
}

/** @param {{ photo: MarkerPhoto, alt: string, className?: string }} props */
function PhotoImage({ photo, alt, className = '' }) {
  const { url, missing } = usePhotoUrl(photo);
  if (url) return <img className={className} src={url} alt={alt} width={photo.width} height={photo.height} />;
  return (
    <span className={`marker-photo-empty ${className}`} role={missing ? undefined : 'img'} aria-label={missing ? undefined : alt}>
      {missing && t('Todavía no llega a este dispositivo')}
    </span>
  );
}

const photoAlt = (name, i, total) => (total > 1 ? t('Foto {n} de {total} de {name}', { n: i + 1, total, name }) : t('Foto de {name}', { name }));

// ---------------------------------------------------------------- en el panel del marcador

/** @param {{ marker: import('../../../../core/api/contract.mjs').Marker, onOpen: (index: number) => void }} props */
export function MarkerPhotoStrip({ marker, onOpen }) {
  const photos = marker.photos ?? [];
  if (!photos.length) return null;
  return (
    <div className="map-field">
      <span className="map-label">{t('Fotos')}</span>
      <div className="marker-photos" data-count={photos.length}>
        {photos.map((photo, i) => (
          <button key={photo.id} type="button" className="marker-photo-open" title={t('Ver en grande')} onClick={() => onOpen(i)}>
            <PhotoImage photo={photo} alt={photoAlt(marker.name, i, photos.length)} />
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Una foto en toda la ventana, con las demás del mismo lugar a los lados.
 * @param {{ name: string, photos: MarkerPhoto[], index: number, onIndex: (index: number) => void, onClose: () => void }} props
 */
export function PhotoViewer({ name, photos, index, onIndex, onClose }) {
  const photo = photos[index];
  const [real, setReal] = useState(false); // tamaño real: se recorre deslizando
  const go = (step) => {
    setReal(false);
    onIndex((index + step + photos.length) % photos.length);
  };
  const several = photos.length > 1;
  const stageRef = useRef(null);
  // En tamaño real se empieza por el centro de la foto.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (real) stage.scrollTo((stage.scrollWidth - stage.clientWidth) / 2, (stage.scrollHeight - stage.clientHeight) / 2);
  }, [real]);

  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    if (!several) return undefined;
    const onKey = (event) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (step && !event.defaultPrevented && !event.target.closest?.('.photo-stage-real')) goRef.current(step);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [several]);

  return (
    <Modal open onClose={onClose} showClose full title={name} lead={several ? t('Foto {n} de {total}', { n: index + 1, total: photos.length }) : null} initialFocus=".photo-size">
      <div ref={stageRef} className={real ? 'photo-stage photo-stage-real' : 'photo-stage'} tabIndex={real ? 0 : undefined}>
        <PhotoImage key={photo.id} photo={photo} alt={photoAlt(name, index, photos.length)} />
      </div>
      <div className="photo-stage-actions">
        {several && (
          <button type="button" className="btn btn-outline" onClick={() => go(-1)}>
            {t('Anterior')}
          </button>
        )}
        <button type="button" className="btn btn-outline photo-size" aria-pressed={real} onClick={() => setReal(!real)}>
          {t('Tamaño real')}
        </button>
        {several && (
          <button type="button" className="btn btn-outline" onClick={() => go(1)}>
            {t('Siguiente')}
          </button>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- elegirlas

/**
 * Una foto en el diálogo: guardada (`photo`), o recién elegida y todavía sin guardar (`draft`).
 * @typedef {{ key: string, photo: MarkerPhoto|null, draft?: { url: string, bytes: Uint8Array, width: number, height: number } }} PhotoEntry
 */

/** @param {MarkerPhoto[]|null|undefined} photos @returns {PhotoEntry[]} */
export const photoEntries = (photos) => (photos ?? []).map((photo) => ({ key: photo.id, photo }));

/**
 * Guarda las recién elegidas y da la lista completa. Repetir después de un error no las guarda dos veces.
 * @param {PhotoEntry[]} entries @returns {Promise<MarkerPhoto[]>}
 */
export async function savePhotoEntries(entries) {
  const out = [];
  for (const { photo, draft } of entries) out.push(photo ?? (await atlas.photos.save({ bytes: draft.bytes, width: draft.width, height: draft.height })));
  return out;
}

let nextKey = 0;

/**
 * @param {{ entries: PhotoEntry[], onChange: (update: (entries: PhotoEntry[]) => PhotoEntry[]) => void|Promise<void>, onPreparing?: (preparing: boolean) => void,
 *   direct?: boolean, disabled?: boolean, onOpen?: (index: number) => void }} props
 *   direct: cada cambio se guarda al momento, aunque mientras tanto se cierre esto; onChange termina cuando ya quedó.
 *   onOpen: tocar una la abre en grande.
 */
export function PhotoField({ entries, onChange, onPreparing, direct = false, disabled = false, onOpen }) {
  const { camera } = useCapabilities();
  const hintId = useId();
  const pickRef = useRef(null);
  const cameraRef = useRef(null);
  const addRef = useRef(null);
  /** La que se va a cambiar, o null si se agrega. */
  const replacing = useRef(/** @type {string|null} */ (null));
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState(/** @type {string|null} */ (null));

  // Las direcciones de las recién elegidas se sueltan al cerrar el diálogo.
  const urls = useRef(/** @type {string[]} */ ([]));
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      for (const url of urls.current.splice(0)) URL.revokeObjectURL(url);
    };
  }, []);

  const room = MARKER_PHOTOS_MAX - entries.length;
  const off = preparing || disabled;

  function ask(input, key = null) {
    replacing.current = key;
    input.multiple = key === null && input === pickRef.current && room > 1;
    input.click();
  }

  async function onFiles(event) {
    const files = [...event.target.files];
    event.target.value = ''; // para poder elegir la misma otra vez
    const key = replacing.current;
    const fromCamera = event.target === cameraRef.current;
    const fits = files.slice(0, key ? 1 : room);
    if (!fits.length) return;
    setError(files.length > fits.length && !key ? t('Caben hasta {max} fotos: solo se agregaron las primeras.', { max: MARKER_PHOTOS_MAX }) : null);
    setPreparing(true);
    onPreparing?.(true);
    try {
      for (const file of fits) {
        const { blob, bytes, width, height } = await preparePhoto(file);
        if (!alive.current && !direct) return;
        const url = direct ? '' : URL.createObjectURL(blob); // al guardarse ya se ve la guardada
        if (url) urls.current.push(url);
        const entry = { key: `nueva-${++nextKey}`, photo: null, draft: { url, bytes, width, height } };
        await onChange((list) => (key ? list.map((e) => (e.key === key ? entry : e)) : [...list, entry]));
      }
    } catch (err) {
      if (alive.current) setError(String(err?.message ?? err));
    } finally {
      if (fromCamera) window.dispatchEvent(new Event(CAMERA_DONE));
      if (alive.current) {
        setPreparing(false);
        onPreparing?.(false);
      }
    }
  }

  function remove(key) {
    setError(null);
    onChange((list) => list.filter((e) => e.key !== key));
    requestAnimationFrame(() => addRef.current?.focus()); // el botón que tenía el foco ya no está
  }

  return (
    <fieldset className="marker-photos-field" aria-describedby={hintId}>
      <legend className={direct ? 'map-label' : undefined}>{t('Fotos (opcional)')}</legend>
      {entries.length > 0 && (
        <ul className="marker-photos" data-count={direct ? entries.length : undefined}>
          {entries.map((entry, i) => {
            const n = i + 1;
            const alt = t('Foto {n}', { n });
            const image = entry.draft ? <img src={entry.draft.url} alt={alt} /> : <PhotoImage photo={entry.photo} alt={alt} />;
            return (
              <li key={entry.key} className="marker-photo-tile">
                {onOpen ? (
                  <button type="button" className="marker-photo-open" title={t('Ver en grande')} onClick={() => onOpen(i)}>
                    {image}
                  </button>
                ) : (
                  image
                )}
                <div className="marker-photo-actions">
                  <button type="button" className="map-icon-btn" aria-label={t('Cambiar la foto {n}', { n })} title={t('Cambiar')} disabled={off} onClick={() => ask(pickRef.current, entry.key)}>
                    <Icon name="edit" size={18} />
                  </button>
                  <button type="button" className="map-icon-btn" aria-label={t('Quitar la foto {n}', { n })} title={t('Quitar')} disabled={off} onClick={() => remove(entry.key)}>
                    <Icon name="trash" size={18} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {room > 0 && (
        <div className="marker-photos-add">
          <button ref={addRef} type="button" className="map-btn-secondary" disabled={off} onClick={() => ask(pickRef.current)}>
            <Icon name="plus" size={18} />
            {t('Agregar foto')}
          </button>
          {camera && (
            <button type="button" className="map-btn-secondary" disabled={off} onClick={() => ask(cameraRef.current)}>
              <Icon name="camera" size={18} />
              {t('Tomar foto')}
            </button>
          )}
        </div>
      )}
      <input ref={pickRef} type="file" accept="image/*" hidden onChange={onFiles} />
      {camera && <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFiles} />}
      <small id={hintId} role="status">
        {preparing ? t('Preparando la foto…') : t('Hasta {max}. Se guarda una copia más ligera, sin la ubicación ni otros datos de la foto.', { max: MARKER_PHOTOS_MAX })}
      </small>
      {error && (
        <small className="map-field-error" role="alert">
          {error}
        </small>
      )}
    </fieldset>
  );
}

// ---------------------------------------------------------------- en el panel de una estructura

/**
 * Las fotos de una estructura. No hay diálogo que guardar: cada cambio se guarda al momento.
 * @param {{ photos: MarkerPhoto[]|null|undefined, disabled: boolean, onSave: (photos: MarkerPhoto[], before: MarkerPhoto[]) => Promise<boolean>,
 *   onOpen: (index: number) => void }} props
 */
export function StructurePhotos({ photos, disabled, onSave, onOpen }) {
  const saved = photos ?? [];
  // Varias elegidas juntas se guardan una por una, y cada una parte de la anterior.
  const now = useRef(saved);
  now.current = saved;
  async function change(update) {
    const before = now.current;
    const next = await savePhotoEntries(update(photoEntries(before)));
    now.current = next;
    await onSave(next, before); // si no se pudo, lo dice el aviso del mapa, que deja reintentar
  }
  return <PhotoField entries={photoEntries(saved)} onChange={change} direct disabled={disabled} onOpen={onOpen} />;
}
