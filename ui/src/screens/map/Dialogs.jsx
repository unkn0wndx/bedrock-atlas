// Diálogos del mapa: agregar marcador e ir a coordenadas.
// Los botones se quedan siempre a la vista, abajo, aunque el diálogo no quepa.
// Usan <dialog> nativo: atrapa el foco, Esc (o "atrás" en el teléfono) lo cierra y el fondo queda inerte.

import { useEffect, useId, useRef, useState } from 'react';
import { MARKER_CATEGORIES } from '../../../../core/api/contract.mjs';
import { useBackHandler } from '../../components/back-button.js';
import { Icon } from '../../map/icons.jsx';
import { MarkerPinShape } from '../../map/MarkerBadge.jsx';
import { initialChoice, stylePatch } from '../../map/marker-style.mjs';
import { parseCoord } from '../../map/marks.mjs';
import { MARKER_CATEGORY_LABELS } from '../../map/structure-types.mjs';
import { NAME_MAX, NOTE_MAX, limitHint } from '../../map/text-limits.mjs';
import { ColorPicker, IconPicker } from './MarkerStylePicker.jsx';
import { rescueFocus } from './rescue-focus.js';
import { selectOnFocus } from './select-on-focus.js';

function useModal(onClose) {
  const ref = useRef(null);
  useBackHandler(true, onClose);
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
      onClose();
    };
    d?.addEventListener('cancel', onCancel);
    return () => d?.removeEventListener('cancel', onCancel);
  }, [onClose]);
  return ref;
}

function Field({ label, children, hint, error }) {
  return (
    <label className="map-dialog-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
      {error && <small className="map-field-error">{error}</small>}
    </label>
  );
}

/** Campo de una coordenada: al enfocarlo queda elegido el número, para escribir otro encima. */
function CoordInput({ value, invalid, onChange, ...rest }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={value}
      aria-invalid={invalid || undefined}
      onFocus={selectOnFocus}
      onChange={(e) => onChange(e.target.value)}
      {...rest}
    />
  );
}

/**
 * Agregar o editar un marcador: nombre, categoría, coordenadas, color, ícono, nota y contenido.
 * Si `initial` trae `id`, se edita ese marcador. Al editar, color e ícono solo se mandan si
 * cambiaron (uno de una versión más nueva no se pierde: ver marker-style.mjs).
 * @param {{ initial: {id?: string, x: number, y: number|null, z: number, name?: string, category?: string, color?: string|null, icon?: string|null, note?: string|null, contents?: string|null}, dimLabel: string,
 *   onSubmit: (data: object) => Promise<void>, onClose: () => void }} props
 */
export function MarkerDialog({ initial, dimLabel, onSubmit, onClose }) {
  const ref = useModal(onClose);
  const titleId = useId();
  const [name, setName] = useState(initial.name ?? '');
  const [category, setCategory] = useState(initial.category ?? 'other');
  const [x, setX] = useState(String(initial.x));
  const [y, setY] = useState(initial.y == null ? '' : String(initial.y));
  const [z, setZ] = useState(String(initial.z));
  const [note, setNote] = useState(initial.note ?? '');
  const [contents, setContents] = useState(initial.contents ?? '');
  const [style, setStyle] = useState(() => initialChoice(initial));
  const editing = Boolean(initial.id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [tried, setTried] = useState(false);

  const px = parseCoord(x);
  const py = parseCoord(y);
  const pz = parseCoord(z);
  const badName = name.trim() === '';
  const badX = !Number.isFinite(px);
  const badZ = !Number.isFinite(pz);
  const badY = py !== null && !Number.isFinite(py);

  async function submit(e) {
    e.preventDefault();
    setTried(true);
    if (badName || badX || badZ || badY) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        category,
        x: px,
        y: py,
        z: pz,
        note: note.trim() || null,
        contents: contents.trim() || null,
        ...stylePatch(initial, style, !editing),
      });
    } catch (err) {
      setError(String(err?.message ?? err));
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} className="map-dialog" aria-labelledby={titleId}>
      <form onSubmit={submit} noValidate>
        <div className="map-dialog-head">
          <span className="marker-dialog-preview" aria-hidden="true">
            <MarkerPinShape marker={{ category, color: style.color, icon: style.icon }} />
          </span>
          <h2 id={titleId}>{editing ? 'Editar marcador' : 'Agregar marcador'}</h2>
          <button type="button" className="map-icon-btn" aria-label="Cerrar" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <p className="map-dialog-sub">En {dimLabel}. Solo se guarda en esta app, no en tu mundo.</p>
        <Field label="Nombre" error={tried && badName ? 'Ponle un nombre.' : null}>
          <input type="text" value={name} maxLength={NAME_MAX} data-autofocus aria-invalid={(tried && badName) || undefined} onChange={(e) => setName(e.target.value)} placeholder="Base principal" />
        </Field>
        <Field label="Categoría">
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {MARKER_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {MARKER_CATEGORY_LABELS[c] ?? c}
              </option>
            ))}
          </select>
        </Field>
        <div className="map-dialog-row">
          <Field label="X" error={tried && badX ? 'Número entero' : null}>
            <CoordInput value={x} invalid={tried && badX} onChange={setX} />
          </Field>
          <Field label="Y (opcional)" error={tried && badY ? 'Número entero' : null}>
            <CoordInput value={y} invalid={tried && badY} onChange={setY} />
          </Field>
          <Field label="Z" error={tried && badZ ? 'Número entero' : null}>
            <CoordInput value={z} invalid={tried && badZ} onChange={setZ} />
          </Field>
        </div>
        <ColorPicker value={style.color} category={category} onChange={(color) => setStyle((s) => ({ ...s, color }))} />
        <IconPicker value={style.icon} category={category} onChange={(icon) => setStyle((s) => ({ ...s, icon }))} />
        <Field label="Nota" hint={limitHint(note.length)}>
          <textarea rows={2} value={note} maxLength={NOTE_MAX} onChange={(e) => setNote(e.target.value)} placeholder="Cómo llegar, qué falta…" />
        </Field>
        <Field label="Qué guardas aquí" hint={limitHint(contents.length) ?? 'Entra en la búsqueda: escribe lo que hay en los cofres.'}>
          <textarea rows={2} value={contents} maxLength={NOTE_MAX} onChange={(e) => setContents(e.target.value)} placeholder="Diamantes, libros encantados, cobre…" />
        </Field>
        <div className="map-dialog-actions">
          {error && (
            <p className="map-field-error" role="alert">
              No se pudo guardar: {error}
            </p>
          )}
          <button type="button" className="map-btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="map-btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Guardar marcador'}
          </button>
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
  const px = parseCoord(x);
  const pz = parseCoord(z);
  const badX = !Number.isFinite(px);
  const badZ = !Number.isFinite(pz);

  function submit(e) {
    e.preventDefault();
    setTried(true);
    if (badX || badZ) return;
    onGo(px, pz);
  }

  return (
    <dialog ref={ref} className="map-dialog map-dialog-sm" aria-labelledby={titleId}>
      <form onSubmit={submit} noValidate>
        <div className="map-dialog-head">
          <h2 id={titleId}>Ir a coordenadas</h2>
          <button type="button" className="map-icon-btn" aria-label="Cerrar" onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <p className="map-dialog-sub">En {dimLabel}.</p>
        <div className="map-dialog-row">
          <Field label="X" error={tried && badX ? 'Número entero' : null}>
            <CoordInput value={x} invalid={tried && badX} onChange={setX} data-autofocus />
          </Field>
          <Field label="Z" error={tried && badZ ? 'Número entero' : null}>
            <CoordInput value={z} invalid={tried && badZ} onChange={setZ} />
          </Field>
        </div>
        <div className="map-dialog-actions">
          <button type="button" className="map-btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="map-btn-primary">
            Ir
          </button>
        </div>
      </form>
    </dialog>
  );
}
