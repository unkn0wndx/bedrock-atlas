// Diálogos del mapa: agregar marcador, agregar una estructura que el mapa no trae e ir a coordenadas.
// Los botones se quedan siempre a la vista, abajo, aunque el diálogo no quepa.
// Usan <dialog> nativo: atrapa el foco, Esc (o "atrás" en el teléfono) lo cierra y el fondo queda inerte.
// Si ya escribiste algo, Esc, "atrás", la X y «Cancelar» preguntan antes, igual que en components/Modal.jsx.

import { useEffect, useId, useRef, useState } from 'react';
import { useBackHandler } from '../../components/back-button.js';
import Select from '../../components/Select.jsx';
import { newStatuses } from '../../map/added-structures.mjs';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { StatusBadge } from '../../map/PinImage.jsx';
import { initialChoice, stylePatch } from '../../map/marker-style.mjs';
import { coordinateProblem } from '../../map/tool-text.js';
import { NAME_MAX, NOTE_MAX, limitHint } from '../../map/text-limits.mjs';
import { PhotoField, photoEntries, savePhotoEntries } from './MarkerPhotos.jsx';
import { StyleOptions, StyleToggle } from './MarkerStylePicker.jsx';
import { rescueFocus } from './rescue-focus.js';
import { axis as c, blocksText } from './ItemButton.jsx';
import { categoryOptions, dimOptions, structureOptions } from './select-options.jsx';
import SignedNumberInput from './SignedNumberInput.jsx';
import { useConfirm } from './use-confirm.js';
import { readCoordinate } from '../../../../core/tools/coords.mjs';
import { t } from '../../../../core/i18n/index.mjs';

/** @param {() => void} onDismiss  Esc o "atrás": cierra, o pregunta antes */
function useModal(onDismiss) {
  const ref = useRef(null);
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useBackHandler(true, onDismiss);
  // Al cerrar, el foco vuelve a donde estaba (el diálogo se quita sin pasar por close()).
  useEffect(() => {
    const before = document.activeElement;
    return () => {
      if (document.activeElement && document.activeElement !== document.body) return;
      before?.focus({ preventScroll: true });
      rescueFocus();
    };
  }, []);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) {
      d.showModal?.();
      // showModal enfoca el primer botón; el primer campo es más útil.
      d.querySelector('[data-autofocus]')?.focus();
    }
    const onCancel = (e) => {
      e.preventDefault();
      dismissRef.current();
    };
    // Esc se atiende con la tecla: con dos seguidos, el navegador cierra el diálogo sin avisar.
    const onKeyDown = (e) => {
      if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
      if (e.repeat) e.preventDefault(); // tecla sostenida: cuenta una vez
      else onCancel(e);
    };
    d?.addEventListener('cancel', onCancel);
    d?.addEventListener('keydown', onKeyDown);
    return () => {
      d?.removeEventListener('cancel', onCancel);
      d?.removeEventListener('keydown', onKeyDown);
    };
  }, []);
  return ref;
}

/** Al guardar con algo mal, el foco va al primer campo malo: puede haber quedado fuera de la vista. */
const focusFirstBad = (ref) => requestAnimationFrame(() => ref.current?.querySelector('[aria-invalid="true"]')?.focus());

function Field({ label, children, hint, error }) {
  return (
    <label className="map-dialog-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
      {error && (
        <small className="map-field-error" role="alert">
          {error}
        </small>
      )}
    </label>
  );
}

/**
 * Campo de una coordenada. `axis` nombra el botón que le cambia el signo y `error` dice qué tiene
 * de malo lo escrito.
 */
function CoordField({ axis, label = axis, value, error, onChange, ...rest }) {
  const id = useId();
  const bad = Boolean(error);
  return (
    <div className="map-dialog-field">
      <label htmlFor={id}>{label}</label>
      <SignedNumberInput id={id} axis={axis} aria-label={label} value={value} aria-invalid={bad || undefined} aria-describedby={bad ? `${id}-error` : undefined} onChange={onChange} {...rest} />
      {bad && (
        <small id={`${id}-error`} className="map-field-error" role="alert">
          {error}
        </small>
      )}
    </div>
  );
}

/** De dónde salieron X y Z cuando el diálogo no se abrió desde un punto. */
const centerHint = () => t('X y Z son el centro del mapa: cámbialas si es en otro lado.');

/**
 * Agregar o editar un marcador: nombre, categoría, coordenadas, nota, contenido, fotos y, plegados, color e ícono.
 * Si `initial` trae `id`, se edita ese marcador. Al editar, color e ícono solo se mandan si
 * cambiaron (uno de una versión más nueva no se pierde: ver marker-style.mjs).
 * Con `death` es el de "Morí aquí" (deathDraft): pide en qué dimensión, empieza en X y onSubmit
 * recibe también `dim`. Con `atCenter`, X y Z son el centro del mapa y el diálogo lo dice.
 * @param {{ initial: {id?: string, x: number|null, y: number|null, z: number|null, atCenter?: boolean, death?: boolean, dim?: string, hint?: string, name?: string, category?: string, color?: string|null, icon?: string|null, note?: string|null, contents?: string|null, photos?: import('../../../../core/api/contract.mjs').MarkerPhoto[]}, dimLabel: string,
 *   onSubmit: (data: object) => Promise<void>, onPasteList: () => void, onClose: () => void }} props
 */
export function MarkerDialog({ initial, dimLabel, onSubmit, onPasteList, onClose }) {
  const titleId = useId();
  const [name, setName] = useState(initial.name ?? '');
  const [category, setCategory] = useState(initial.category ?? 'other');
  const [dim, setDim] = useState(initial.dim);
  const [x, setX] = useState(String(initial.x ?? ''));
  const [y, setY] = useState(initial.y == null ? '' : String(initial.y));
  const [z, setZ] = useState(String(initial.z ?? ''));
  const [note, setNote] = useState(initial.note ?? '');
  const [contents, setContents] = useState(initial.contents ?? '');
  const [style, setStyle] = useState(() => initialChoice(initial));
  const [styling, setStyling] = useState(false);
  const [photos, setPhotos] = useState(() => photoEntries(initial.photos));
  const [preparing, setPreparing] = useState(false);
  const editing = Boolean(initial.id);
  const death = Boolean(initial.death);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [tried, setTried] = useState(false);

  const photoKeys = photos.map((p) => p.key).join();
  const [firstPhotos] = useState(photoKeys);
  const written = JSON.stringify([name, category, dim, x, y, z, note, contents, style, photoKeys]);
  const [untouched] = useState(written);
  const discard = useConfirm();
  const cancelRef = useRef(null);
  function dismiss() {
    if (busy) return;
    if (discard.open) discard.cancel();
    else if (written === untouched) onClose();
    else {
      // A donde vuelve el foco si sigue escribiendo. «Cancelar» se dibuja de nuevo: se busca al volver.
      const at = document.activeElement;
      discard.askRef.current = at === cancelRef.current ? { focus: () => cancelRef.current?.focus() } : at;
      discard.ask();
    }
  }
  const ref = useModal(dismiss);
  /** Si sigue escribiendo sin contestar, la pregunta sobra. */
  function onWrite(e) {
    if (!discard.open) return;
    discard.askRef.current = e.target;
    discard.cancel();
  }

  const px = readCoordinate(x);
  const py = readCoordinate(y);
  const pz = readCoordinate(z);
  const badName = name.trim() === '';
  const errorX = coordinateProblem(px.problem);
  const errorY = py.problem === 'empty' ? null : coordinateProblem(py.problem);
  const errorZ = coordinateProblem(pz.problem);

  async function submit(e) {
    e.preventDefault();
    setTried(true);
    if (badName || errorX || errorY || errorZ) {
      focusFirstBad(ref);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        category,
        x: px.value,
        y: py.value,
        z: pz.value,
        note: note.trim() || null,
        contents: contents.trim() || null,
        ...(death ? { dim } : {}),
        ...stylePatch(initial, style, !editing),
        ...(photoKeys !== firstPhotos ? { photos: await savePhotoEntries(photos) } : {}),
      });
    } catch (err) {
      setError(String(err?.message ?? err));
      setBusy(false);
    }
  }

  const hint = death ? initial.hint : initial.atCenter ? centerHint() : null;
  const place = (
    <>
      {death && (
        <Field label={t('Dimensión')}>
          <Select options={dimOptions()} value={dim} onChange={setDim} />
        </Field>
      )}
      <div className="map-dialog-row">
        <CoordField axis="X" value={x} error={tried && errorX} onChange={setX} data-autofocus={death ? '' : undefined} />
        <CoordField axis="Y" label={t('Y (opcional)')} value={y} error={tried && errorY} onChange={setY} />
        <CoordField axis="Z" value={z} error={tried && errorZ} onChange={setZ} />
      </div>
      {hint && <p className="map-dialog-sub">{hint}</p>}
    </>
  );

  return (
    <dialog ref={ref} className="map-dialog" aria-labelledby={titleId}>
      <form onSubmit={submit} onChange={onWrite} noValidate>
        <div className="map-dialog-head">
          <h2 id={titleId}>{death ? t('Morí aquí') : editing ? t('Editar marcador') : t('Agregar marcador')}</h2>
          <button type="button" className="map-icon-btn" aria-label={t('Cerrar')} onClick={dismiss}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div className="marker-dialog-intro">
          <p className="map-dialog-sub">
            {death ? t('Escribe dónde fue. Al guardarlo queda como destino, para volver por tus cosas.') : t('En {dimLabel}. Solo se guarda en esta app, no en tu mundo.', { dimLabel })}
          </p>
          {!editing && !death && written === untouched && (
            <button type="button" className="map-btn-secondary paste-list-open" onClick={onPasteList}>
              <Icon name="copy" size={18} />
              {t('Pegar una lista')}
            </button>
          )}
        </div>
        <div className="marker-dialog-cols" data-styling={styling || undefined}>
          <div className="marker-dialog-main">
            {death && place}
            <div className="map-dialog-row marker-dialog-name">
              <Field label={t('Nombre')} error={tried && badName ? t('Ponle un nombre.') : null}>
                <input type="text" value={name} maxLength={NAME_MAX} data-autofocus={death ? undefined : ''} aria-invalid={(tried && badName) || undefined} onChange={(e) => setName(e.target.value)} placeholder={t('Base principal')} />
              </Field>
              <Field label={t('Categoría')}>
                <Select options={categoryOptions()} value={category} onChange={setCategory} />
              </Field>
            </div>
            {!death && place}
            <Field label={t('Nota')} hint={limitHint(note.length)}>
              <textarea rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder={t('Cómo llegar, qué falta…')} />
            </Field>
            <Field label={t('Qué guardas aquí')} hint={limitHint(contents.length) ?? t('Entra en la búsqueda: escribe lo que hay en los cofres.')}>
              <textarea rows={2} value={contents} maxLength={NOTE_MAX} onChange={(e) => setContents(e.target.value)} placeholder={t('Diamantes, libros encantados, cobre…')} />
            </Field>
            <PhotoField entries={photos} onChange={setPhotos} onPreparing={setPreparing} />
            <StyleToggle value={style} category={category} open={styling} controls={`${titleId}-style`} onToggle={() => setStyling(!styling)} />
          </div>
          {styling && <StyleOptions id={`${titleId}-style`} value={style} category={category} onChange={setStyle} />}
        </div>
        <div className="map-dialog-actions">
          {error && (
            <p className="map-field-error" role="alert">
              {t('No se pudo guardar: {error}', { error })}
            </p>
          )}
          {discard.open ? (
            <>
              <p id={`${titleId}-discard`} className="map-dialog-ask">
                {t('¿Descartar lo que escribiste?')}
              </p>
              <button ref={discard.cancelRef} type="button" className="map-btn-secondary" aria-describedby={`${titleId}-discard`} onClick={discard.cancel}>
                {t('Seguir escribiendo')}
              </button>
              <button type="button" className="map-btn-danger" onClick={onClose}>
                {t('Descartar')}
              </button>
            </>
          ) : (
            <>
              <button ref={cancelRef} type="button" className="map-btn-secondary" onClick={dismiss}>
                {t('Cancelar')}
              </button>
              <button type="submit" className="map-btn-primary" disabled={busy || preparing}>
                {busy ? t('Guardando…') : editing ? t('Guardar cambios') : t('Guardar marcador')}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}

/** Cuánto se espera después de escribir para buscar si ya hay una igual ahí. */
const NEARBY_DELAY_MS = 250;

/**
 * Agregar una estructura que el mapa no trae (added-structures.mjs): tipo, coordenadas, estado y nota.
 * Si el mapa ya marca una del mismo tipo cerca, pregunta si es esa antes de poner otra.
 * @param {{ initial: { x: number|null, y: number|null, z: number|null, atCenter?: boolean }, dim: 'overworld'|'nether'|'end', dimLabel: string,
 *   findSame: (place: { type: string, x: number, z: number }) => Promise<ReturnType<typeof import('../../map/added-structures.mjs').sameNearby>>,
 *   onSubmit: (values: { type: string, x: number, y: number|null, z: number, status: string, note: string|null }) => Promise<void>,
 *   onUseSame: (item: import('../../map/marks.mjs').StructureItem, values: object) => Promise<void>, onClose: () => void }} props
 *   onUseSame: es la que ya estaba; lo escrito pasa a esa.
 */
export function StructureDialog({ initial, dim, dimLabel, findSame, onSubmit, onUseSame, onClose }) {
  const titleId = useId();
  const [type, setType] = useState('');
  const [x, setX] = useState(String(initial.x ?? ''));
  const [y, setY] = useState(initial.y == null ? '' : String(initial.y));
  const [z, setZ] = useState(String(initial.z ?? ''));
  const [status, setStatus] = useState('found');
  const [note, setNote] = useState('');
  const [same, setSame] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);

  const discard = useConfirm();
  const cancelRef = useRef(null);
  function dismiss() {
    if (busy) return;
    if (discard.open) discard.cancel();
    else if (!note.trim()) onClose(); // lo demás se vuelve a elegir con dos toques
    else {
      const at = document.activeElement;
      discard.askRef.current = at === cancelRef.current ? { focus: () => cancelRef.current?.focus() } : at;
      discard.ask();
    }
  }
  const ref = useModal(dismiss);

  const px = readCoordinate(x);
  const py = readCoordinate(y);
  const pz = readCoordinate(z);
  const errorX = coordinateProblem(px.problem);
  const errorY = py.problem === 'empty' ? null : coordinateProblem(py.problem);
  const errorZ = coordinateProblem(pz.problem);
  const values = { type, x: px.value, y: py.value ?? null, z: pz.value, status, note: note.trim() || null };

  const findRef = useRef(findSame);
  findRef.current = findSame;
  const placeKey = type && !errorX && !errorZ ? `${type}|${px.value}|${pz.value}` : null;
  useEffect(() => {
    setSame(null);
    if (!placeKey) return undefined;
    let alive = true;
    const [askType, askX, askZ] = placeKey.split('|');
    const timer = setTimeout(() => {
      findRef.current({ type: askType, x: Number(askX), z: Number(askZ) }).then((found) => alive && setSame(found), () => {});
    }, NEARBY_DELAY_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [placeKey]);

  /** Lo que no se guarda queda en el aviso del mapa, que deja reintentar: el diálogo ya no hace falta. */
  async function run(action) {
    setTried(true);
    if (!type || errorX || errorY || errorZ) {
      focusFirstBad(ref);
      return;
    }
    setBusy(true);
    await action();
  }

  return (
    <dialog ref={ref} className="map-dialog" aria-labelledby={titleId}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(() => onSubmit(values));
        }}
        onChange={() => discard.open && discard.cancel()}
        noValidate
      >
        <div className="map-dialog-head">
          {type && (
            <span className="marker-dialog-preview" aria-hidden="true">
              <StructureIcon type={type} size={32} />
            </span>
          )}
          <h2 id={titleId}>{t('Agregar estructura')}</h2>
          <button type="button" className="map-icon-btn" aria-label={t('Cerrar')} onClick={dismiss}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <p className="map-dialog-sub">{t('Para una que está en tu mundo y el mapa no muestra. En {dimLabel}.', { dimLabel })}</p>
        <Field label={t('Tipo de estructura')} error={tried && !type ? t('Elige qué estructura es.') : null}>
          <Select options={structureOptions(dim)} value={type} placeholder={t('Elegir…')} data-autofocus="" aria-invalid={(tried && !type) || undefined} onChange={setType} />
        </Field>
        <div className="map-dialog-row">
          <CoordField axis="X" value={x} error={tried && errorX} onChange={setX} />
          <CoordField axis="Y" label={t('Y (opcional)')} value={y} error={tried && errorY} onChange={setY} />
          <CoordField axis="Z" value={z} error={tried && errorZ} onChange={setZ} />
        </div>
        {initial.atCenter && <p className="map-dialog-sub">{centerHint()}</p>}
        {same && (
          <div className="map-warn-box" role="status">
            <span>
              {same.distance
                ? t('El mapa ya tiene una de este tipo {away}, en {x} · {z}. ¿Es la misma?', { away: blocksText(same.distance), x: c('X', same.item.x), z: c('Z', same.item.z) })
                : t('El mapa ya tiene una de este tipo justo aquí.')}
            </span>
            <button type="button" className="map-btn-secondary" disabled={busy} onClick={() => run(() => onUseSame(same.item, values))}>
              {t('Sí, usar esa')}
            </button>
          </div>
        )}
        <div className="map-dialog-field">
          <span id={`${titleId}-st`}>{t('Estado')}</span>
          <div role="group" aria-labelledby={`${titleId}-st`} className="map-status-group">
            {newStatuses().map((s) => (
              <button key={s.key} type="button" className="map-status-btn" aria-pressed={status === s.key} data-status={s.key} onClick={() => setStatus(s.key)}>
                <StatusBadge status={s.key} size={12} />
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <Field label={t('Nota')} hint={limitHint(note.length)}>
          <textarea rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder={t('Qué encontraste, qué falta, qué te llevaste…')} />
        </Field>
        <div className="map-dialog-actions">
          {discard.open ? (
            <>
              <p id={`${titleId}-discard`} className="map-dialog-ask">
                {t('¿Descartar lo que escribiste?')}
              </p>
              <button ref={discard.cancelRef} type="button" className="map-btn-secondary" aria-describedby={`${titleId}-discard`} onClick={discard.cancel}>
                {t('Seguir escribiendo')}
              </button>
              <button type="button" className="map-btn-danger" onClick={onClose}>
                {t('Descartar')}
              </button>
            </>
          ) : (
            <>
              <button ref={cancelRef} type="button" className="map-btn-secondary" onClick={dismiss}>
                {t('Cancelar')}
              </button>
              <button type="submit" className="map-btn-primary" disabled={busy || same?.distance === 0}>
                {busy ? t('Guardando…') : t('Guardar estructura')}
              </button>
            </>
          )}
        </div>
      </form>
    </dialog>
  );
}

/** Ir a coordenadas: centra el mapa en X, Z de la dimensión actual. */
export function GoToDialog({ initial, dimLabel, onGo, onClose }) {
  const ref = useModal(onClose);
  const titleId = useId();
  const [x, setX] = useState(String(initial.x));
  const [z, setZ] = useState(String(initial.z));
  const [tried, setTried] = useState(false);
  const px = readCoordinate(x);
  const pz = readCoordinate(z);
  const errorX = coordinateProblem(px.problem);
  const errorZ = coordinateProblem(pz.problem);

  function submit(e) {
    e.preventDefault();
    setTried(true);
    if (errorX || errorZ) {
      focusFirstBad(ref);
      return;
    }
    onGo(px.value, pz.value);
  }

  return (
    <dialog ref={ref} className="map-dialog map-dialog-sm" aria-labelledby={titleId}>
      <form onSubmit={submit} noValidate>
        <div className="map-dialog-head">
          <h2 id={titleId}>{t('Ir a coordenadas')}</h2>
          <button type="button" className="map-icon-btn" aria-label={t('Cerrar')} onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <p className="map-dialog-sub">{t('En {dimLabel}.', { dimLabel })}</p>
        <div className="map-dialog-row">
          <CoordField axis="X" value={x} error={tried && errorX} onChange={setX} data-autofocus="" />
          <CoordField axis="Z" value={z} error={tried && errorZ} onChange={setZ} />
        </div>
        <div className="map-dialog-actions">
          <button type="button" className="map-btn-secondary" onClick={onClose}>
            {t('Cancelar')}
          </button>
          <button type="submit" className="map-btn-primary">
            {t('Ir')}
          </button>
        </div>
      </form>
    </dialog>
  );
}
