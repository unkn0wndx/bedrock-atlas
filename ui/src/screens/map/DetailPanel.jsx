// Panel de detalle: la estructura (o el marcador) elegida, sus estados, dónde está de verdad
// (con cualquier estado), notas, fotos, progreso de la zona, lo que hay en la zona
// por tipo (cada tipo despliega sus estructuras y se puede ocultar: ZoneSummary), la lista de
// una por una (alternativa en texto al mapa) y las marcas huérfanas.
// En una ventana chica (compact) el título ya se lee en la manija del panel (sheet-head.jsx): aquí queda solo
// para el lector de pantalla, y lo primero que se ve es lo que se usa.
// El foco no se pierde: al elegir una de la lista, al borrar o al elegir un ícono del mapa con el
// teclado pasa al título del panel, y Esc regresa al ícono.

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { AddedBadge, MovedBadge, StatusBadge } from '../../map/PinImage.jsx';
import { initialChoice } from '../../map/marker-style.mjs';
import { markerKindText, markerPlaceText, structurePlaceText } from '../../map/detail-text.mjs';
import { STATUS_INFO, statusChoices, typeInfo } from '../../map/structure-types.mjs';
import { NOTE_MAX, limitHint } from '../../map/text-limits.mjs';
import { coordinateProblem } from '../../map/tool-text.js';
import { distance } from '../../map/view.mjs';
import ItemButton, { axis as c, blocksText } from './ItemButton.jsx';
import { canCount } from '../../map/zone-text.mjs';
import ZoneSummary from './ZoneSummary.jsx';
import { MarkerPhotoStrip, StructurePhotos } from './MarkerPhotos.jsx';
import { ColorPicker } from './MarkerStylePicker.jsx';
import SignedNumberInput from './SignedNumberInput.jsx';
import { useConfirm } from './use-confirm.js';
import { readCoordinate } from '../../../../core/tools/coords.mjs';
import { t } from '../../../../core/i18n/index.mjs';

const ZONE_LIST_LIMIT = 80;
const SAVE_DELAY_MS = 600;

/** Junta cambios seguidos (notas, coordenadas) y los guarda tras una pausa. */
function useDebouncedSave(onSave) {
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;
  const pending = useRef(null);
  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    onSaveRef.current(p.item, p.patch);
  }, []);
  const schedule = useCallback(
    (item, patch) => {
      if (pending.current && pending.current.item.key !== item.key) flush();
      const prev = pending.current;
      if (prev) clearTimeout(prev.timer);
      pending.current = { item, patch: { ...(prev?.patch ?? {}), ...patch }, timer: setTimeout(flush, SAVE_DELAY_MS) };
    },
    [flush],
  );
  useEffect(() => flush, [flush]);
  return { schedule, flush };
}

function CoordField({ axis, value, onChange, invalid, disabled }) {
  const id = useId();
  return (
    <div className="map-moved-field">
      <label htmlFor={id}>{axis}</label>
      <SignedNumberInput id={id} axis={axis} value={value} aria-invalid={invalid || undefined} disabled={disabled} onChange={onChange} />
    </div>
  );
}

/**
 * Dónde está de verdad la estructura. Empieza en lo corregido o, si no hay, en la predicción; se
 * guarda al escribir. Una que agregaste no tiene predicción a la que volver.
 */
function RealPosition({ item, written, ready, onWrite, onRemove }) {
  const [text, setText] = useState(() => ({
    x: String(written.realX ?? item.predX),
    y: written.realY == null ? '' : String(written.realY),
    z: String(written.realZ ?? item.predZ),
  }));
  const problemsOf = (next) => {
    const { x, y, z } = { x: readCoordinate(next.x), y: readCoordinate(next.y), z: readCoordinate(next.z) };
    return { x, z, y: y.problem === 'empty' ? { value: null, problem: null } : y };
  };
  const read = problemsOf(text);
  const problems = [read.x.problem, read.y.problem, read.z.problem].filter(Boolean);
  const field = (axis) => ({
    axis: axis.toUpperCase(),
    value: text[axis],
    invalid: Boolean(read[axis].problem),
    disabled: !ready,
    onChange: (v) => {
      const next = { ...text, [axis]: v };
      setText(next);
      const { x, y, z } = problemsOf(next);
      if (!x.problem && !y.problem && !z.problem) onWrite({ realX: x.value, realY: y.value, realZ: z.value });
    },
  });
  return (
    <div className="map-moved-box">
      <span className="map-moved-title">{t('Coordenadas reales')}</span>
      <div className="map-moved-fields">
        <CoordField {...field('x')} />
        <CoordField {...field('y')} />
        <CoordField {...field('z')} />
      </div>
      {problems.length > 0 && (
        <span className="map-field-error" role="alert">
          {problems.includes('range') ? coordinateProblem('range') : t('Escribe números enteros. Y puede quedar vacía.')}
        </span>
      )}
      <span className="map-moved-help">
        {item.added ? t('El mapa la dibuja aquí.') : t('El mapa la dibuja aquí, con cualquier estado. La predicción se conserva: {x} · {z}.', { x: c('X', item.predX), z: c('Z', item.predZ) })}
      </span>
      {onRemove && (
        <button type="button" className="map-btn-ghost" disabled={!ready} onClick={onRemove}>
          {t('Volver a la predicha')}
        </button>
      )}
    </div>
  );
}

/**
 * Lo que se edita de una estructura: estado, coordenadas reales, notas y fotos. Se vuelve a montar cuando
 * llegan tus marcas (`ready`): antes no se sabe qué había, y guardar encima lo borraría.
 * `children` va después del estado, que es lo primero que se busca al llegar a una.
 */
function StructureFields({ item, unsaved, ready, onSave, onSavePhotos, onOpenPhoto, onRetry, onUncorrect, children }) {
  const lastNoteRef = useRef(null);
  /** De la nota: 'saving' desde que se escribe, 'saved' ya guardada; null si no ha cambiado. */
  const [noteState, setNoteState] = useState(null);
  const { schedule, flush } = useDebouncedSave(async (target, patch) => {
    const ok = await onSave(target, patch);
    // Si ya se escribió algo más, lo que se guardó es lo de antes.
    if ('note' in patch && patch.note === lastNoteRef.current) setNoteState(ok ? 'saved' : null);
  });
  // Los campos empiezan con lo que se escribió, aunque no se haya podido guardar.
  const written = { ...(item.mark ?? {}), ...(unsaved ?? {}) };
  const [note, setNote] = useState(written.note ?? '');
  /** Se pidió corregir la posición; ya corregida, sus campos se ven siempre. */
  const [correcting, setCorrecting] = useState(item.moved || Boolean(unsaved && 'realX' in unsaved));
  const corrected = item.moved;
  const correctRef = useRef(null);
  const focusCorrectRef = useRef(false);
  const noteId = useId();
  const noteUnsaved = Boolean(unsaved && 'note' in unsaved);
  const noteHint = noteUnsaved
    ? t('Esta nota todavía no se guarda.')
    : limitHint(note.length) ?? (noteState === 'saving' ? t('Guardando…') : noteState === 'saved' ? t('Guardada||nota') : null);

  function pickStatus(status) {
    flush();
    onSave(item, { status }); // que esté movida es aparte: se queda como estaba
  }

  function uncorrect() {
    flush();
    setCorrecting(false);
    focusCorrectRef.current = true;
    onUncorrect(item);
  }
  // El botón que se tocó ya no existe: el foco pasa a "Corregir la posición", que toma su lugar.
  useEffect(() => {
    if (corrected || !focusCorrectRef.current) return;
    focusCorrectRef.current = false;
    correctRef.current?.focus();
  }, [corrected]);

  return (
    <>
      <div className="map-field">
        <span className="map-label" id={`${noteId}-st`}>
          {t('Estado')}
        </span>
        <div role="group" aria-labelledby={`${noteId}-st`} className="map-status-group">
          {statusChoices(item).map((s) => (
            <button key={s.key} type="button" className="map-status-btn" aria-pressed={ready && item.status === s.key} data-status={s.key} disabled={!ready} onClick={() => pickStatus(s.key)}>
              <StatusBadge status={s.key} size={12} />
              {s.label}
            </button>
          ))}
        </div>
        {item.status === 'hidden' && <span className="map-note-hint">{t('No se ve en el mapa, salvo que prendas «Oculto» en Filtros. Para mostrarla, elige otro estado.')}</span>}
      </div>

      {children}

      {corrected || correcting ? (
        <RealPosition item={item} written={written} ready={ready} onWrite={(real) => schedule(item, real)} onRemove={item.moved ? uncorrect : null} />
      ) : (
        <button type="button" ref={correctRef} className="map-btn-secondary" disabled={!ready} onClick={() => setCorrecting(true)}>
          {t('Corregir la posición')}
        </button>
      )}

      <label className="map-field map-label" htmlFor={noteId}>
        {t('Notas')}
        <textarea
          id={noteId}
          rows={3}
          value={note}
          maxLength={NOTE_MAX}
          disabled={!ready}
          aria-label={t('Notas')}
          aria-describedby={noteHint ? `${noteId}-hint` : undefined}
          placeholder={t('Qué encontraste, qué falta, qué te llevaste…')}
          onChange={(e) => {
            const next = e.target.value === '' ? null : e.target.value;
            setNote(e.target.value);
            lastNoteRef.current = next;
            setNoteState('saving');
            schedule(item, { note: next });
          }}
          onBlur={flush}
        />
        {noteHint && (
          <span id={`${noteId}-hint`} className={noteUnsaved ? 'map-note-hint map-field-error' : 'map-note-hint'}>
            {noteHint}
          </span>
        )}
      </label>
      {noteUnsaved && (
        <button type="button" className="map-btn-secondary" onClick={onRetry}>
          {t('Reintentar')}
        </button>
      )}

      <StructurePhotos photos={written.photos} disabled={!ready} onSave={(photos, before) => onSavePhotos(item, photos, before)} onOpen={(i) => onOpenPhoto(item, i)} />
    </>
  );
}

/**
 * `unsaved`: lo que se escribió aquí y no se pudo guardar (MarkPatch de mark-saver.mjs), o null.
 * `ready`: tus marcas ya llegaron; mientras no, `wait` dice por qué no se puede editar.
 */
function StructureDetail({ item, inside, unsaved, ready, wait, genVersion, spawn, titleRef, onSave, onSavePhotos, onOpenPhoto, onRetry, onUncorrect, onClearMark, onRemove, onCopy, onGo, onShare, onMarkerHere, onClose }) {
  const info = typeInfo(item.type);
  const mark = item.mark;
  const confirm = useConfirm();
  const askId = useId();
  const copyY = mark?.realY ?? null;

  return (
    <>
      <div className="map-detail-head">
        <span className="map-detail-icon">
          <StructureIcon type={item.type} size={32} />
        </span>
        <div className="map-detail-title">
          <h2 ref={titleRef} tabIndex={-1}>
            {info.label}
          </h2>
          <p>
            {item.added && <AddedBadge />}
            {item.moved && <MovedBadge />}
            {structurePlaceText(item, spawn)}
          </p>
        </div>
        <button type="button" className="map-icon-btn" aria-label={t('Quitar selección')} title={t('Quitar selección')} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      {item.orphan && (
        <div className="map-warn-box" role="note">
          <span className="map-warn-title">
            <Icon name="warning" size={16} />
            {t('Marca huérfana')}
          </span>
          <span>
            {mark?.genVersion && mark.genVersion !== genVersion
              ? t('Con la generación {genVersion} el mapa ya no predice esta estructura aquí (la guardaste con la {savedVersion}). Tu marca no se borra sola: decide si la conservas.', { genVersion, savedVersion: mark.genVersion })
              : t('Con la generación {genVersion} el mapa ya no predice esta estructura aquí. Tu marca no se borra sola: decide si la conservas.', { genVersion })}
          </span>
          {!confirm.open ? (
            <button type="button" ref={confirm.askRef} className="map-btn-secondary" onClick={confirm.ask}>
              {t('Borrar marca')}
            </button>
          ) : (
            <div className="map-confirm" role="group" aria-labelledby={askId}>
              <span id={askId}>{item.hasPhotos ? t('¿Borrar esta marca, su nota y sus fotos? No se puede deshacer.') : t('¿Borrar esta marca y su nota? No se puede deshacer.')}</span>
              <div className="map-btn-row">
                <button type="button" ref={confirm.cancelRef} className="map-btn-secondary" onClick={confirm.cancel}>
                  {t('Cancelar')}
                </button>
                <button type="button" className="map-btn-danger" onClick={() => onClearMark(item)}>
                  {t('Sí, borrar')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {wait && (
        <p className="map-zone-hint" role="status">
          {wait}
        </p>
      )}
      <StructureFields key={String(ready)} item={item} unsaved={unsaved} ready={ready} onSave={onSave} onSavePhotos={onSavePhotos} onOpenPhoto={onOpenPhoto} onRetry={onRetry} onUncorrect={onUncorrect}>
        <GoButton onClick={() => onGo({ x: item.x, z: item.z }, { type: item.type })} />
        {inside}
      </StructureFields>

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onCopy(item.x, copyY, item.z)}>
          {t('Copiar coordenadas')}
        </button>
        <button type="button" className="map-btn-ghost" onClick={() => onMarkerHere({ x: item.x, y: copyY, z: item.z, name: info.label })}>
          {t('Marcador aquí')}
        </button>
      </div>
      {onShare && <ShareButton onClick={() => onShare(item)} />}
      {item.added && ready && (
        <ConfirmDelete
          label={t('Quitar estructura')}
          ask={item.hasPhotos ? t('¿Quitar esta estructura con su nota y sus fotos? Al quitarla, por unos segundos lo puedes deshacer.') : t('¿Quitar esta estructura con su nota? Al quitarla, por unos segundos lo puedes deshacer.')}
          yes={t('Sí, quitar')}
          onConfirm={() => onRemove(item)}
        />
      )}
    </>
  );
}

/** Un botón que pregunta antes de quitar algo. */
function ConfirmDelete({ label, ask, yes, onConfirm }) {
  const confirm = useConfirm();
  const askId = useId();
  if (!confirm.open) {
    return (
      <button type="button" ref={confirm.askRef} className="map-btn-ghost" onClick={confirm.ask}>
        <Icon name="trash" size={18} />
        {label}
      </button>
    );
  }
  return (
    <div className="map-confirm" role="group" aria-labelledby={askId}>
      <span id={askId}>{ask}</span>
      <div className="map-btn-row">
        <button type="button" ref={confirm.cancelRef} className="map-btn-secondary" onClick={confirm.cancel}>
          {t('Cancelar')}
        </button>
        <button type="button" className="map-btn-danger" onClick={onConfirm}>
          {yes}
        </button>
      </div>
    </div>
  );
}

/** El único estado que tiene un marcador: si se ve en el mapa o no. */
function MarkerVisibility({ marker, onHide }) {
  const id = useId();
  const choices = [
    { hidden: false, label: t('Visible'), icon: <Icon name="eye" size={16} /> },
    { hidden: true, label: t('Oculto'), icon: <StatusBadge status="hidden" size={12} /> },
  ];
  return (
    <div className="map-field">
      <span className="map-label" id={id}>
        {t('Estado')}
      </span>
      <div role="group" aria-labelledby={id} className="map-status-group">
        {choices.map((o) => (
          <button key={o.label} type="button" className="map-status-btn" data-status={o.hidden ? 'hidden' : 'unchecked'} aria-pressed={marker.hidden === o.hidden} onClick={() => marker.hidden !== o.hidden && onHide(marker, o.hidden)}>
            {o.icon}
            {o.label}
          </button>
        ))}
      </div>
      {marker.hidden && <span className="map-note-hint">{t('No se ve en el mapa, salvo que prendas «Oculto» en Filtros.')}</span>}
    </div>
  );
}

/** "Estoy aquí" con esto como destino: cuánto falta, hacia dónde y el atajo por el Nether. */
function GoButton({ onClick }) {
  return (
    <button type="button" className="map-btn-secondary" onClick={onClick}>
      <Icon name="here" size={18} />
      {t('Cómo llegar')}
    </button>
  );
}

/** Un enlace a este lugar (dialogs/ShareDialog.jsx). */
function ShareButton({ onClick }) {
  return (
    <button type="button" className="map-btn-ghost" onClick={onClick}>
      <Icon name="export" size={18} />
      {t('Compartir este lugar')}
    </button>
  );
}

function MarkerDetail({ marker, zone, spawn, titleRef, onCopy, onGo, onShare, onEdit, onRemove, onRestyle, onHide, onOpenPhoto, onClose }) {
  const confirm = useConfirm();
  const askId = useId();
  return (
    <>
      <div className="map-detail-head">
        <MarkerChip marker={marker} size={44} />
        <div className="map-detail-title">
          <h2 ref={titleRef} tabIndex={-1}>
            {marker.name}
          </h2>
          <p>{markerPlaceText(marker, spawn)}</p>
        </div>
        <button type="button" className="map-icon-btn" aria-label={t('Quitar selección')} title={t('Quitar selección')} onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {zone}
      {marker.note && (
        <div className="map-field">
          <span className="map-label">{t('Nota')}</span>
          <p className="map-text-block">{marker.note}</p>
        </div>
      )}
      {marker.contents && (
        <div className="map-field">
          <span className="map-label">{t('Qué guardas aquí')}</span>
          <p className="map-text-block">{marker.contents}</p>
        </div>
      )}
      <MarkerPhotoStrip marker={marker} onOpen={(i) => onOpenPhoto(marker, i)} />
      <MarkerVisibility marker={marker} onHide={onHide} />
      {onRestyle && (
        <ColorPicker legend={t('Color del marcador')} value={initialChoice(marker).color} category={marker.category} onChange={(color) => onRestyle(marker, { color })} />
      )}
      <div className="map-btn-row">
        <GoButton onClick={() => onGo({ x: marker.x, z: marker.z }, { markerId: marker.id })} />
        <button type="button" className="map-btn-secondary" onClick={() => onCopy(marker.x, marker.y, marker.z)}>
          {t('Copiar coordenadas')}
        </button>
      </div>
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onEdit(marker)}>
          {t('Editar')}
        </button>
        {!confirm.open && (
          <button type="button" ref={confirm.askRef} className="map-btn-secondary" onClick={confirm.ask}>
            {t('Borrar')}
          </button>
        )}
      </div>
      {onShare && <ShareButton onClick={() => onShare(marker)} />}
      {confirm.open && (
        <div className="map-confirm" role="group" aria-labelledby={askId}>
          <span id={askId}>
            {marker.photos?.length
              ? t('¿Borrar “{name}” con su nota, sus fotos y lo que anotaste que guardas ahí? Al borrarlo, por unos segundos lo puedes deshacer.', { name: marker.name })
              : t('¿Borrar “{name}” con su nota y lo que anotaste que guardas ahí? Al borrarlo, por unos segundos lo puedes deshacer.', { name: marker.name })}
          </span>
          <div className="map-btn-row">
            <button type="button" ref={confirm.cancelRef} className="map-btn-secondary" onClick={confirm.cancel}>
              {t('Cancelar')}
            </button>
            <button type="button" className="map-btn-danger" onClick={() => onRemove(marker)}>
              {t('Sí, borrar')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Al elegir con el teclado, el panel puede tardar en abrirse: se intenta hasta que el título acepte el foco. */
const FOCUS_TRIES = 12;
const FOCUS_RETRY_MS = 40;

/**
 * compact: el panel va en una ventana chica, con lo elegido o la zona en su manija. from: desde dónde se miden las
 * distancias (measureFrom en zone-text.mjs). takeFocus: lo elegido se eligió con el teclado en el mapa; el foco pasa al título y se avisa con
 * onFocusTaken. inside: qué hay adentro de la estructura (InsideSection.jsx). zonePart: lo de la zona del marcador
 * (ZoneDetail.jsx). onGo(point, info): el camino
 * hasta ahí ("Estoy aquí"). onShare: un enlace a ese lugar; sin él no se ofrece. onOpenPhoto(what, i): ver en grande una foto del marcador o de la estructura. onSavePhotos(item, photos, before): las de una estructura se guardan al momento. onAllMarkers: abre "Mis marcadores", si hay alguno. onPickMany: abre "Marcar varias". onAddStructure: agregar una que el mapa no trae. onBackToMap: Esc en el panel regresa al ícono (sin esto, Esc no se atiende aquí).
 */
export default function DetailPanel({
  item,
  marker,
  unsaved = null,
  ready = true,
  wait = null,
  takeFocus = false,
  onFocusTaken,
  onBackToMap,
  genVersion,
  spawn,
  from,
  compact = false,
  progress,
  zoneItems,
  zoneMarkers,
  onAllMarkers,
  onPickMany,
  orphans,
  hiddenByZoom,
  statusFiltered,
  typeFilter = null,
  selection,
  onSave,
  onSavePhotos,
  onRetrySave,
  onUncorrect,
  onClearMark,
  onAddStructure,
  onRemoveStructure,
  onHideMarker,
  onCopy,
  onGo,
  onShare,
  onMarkerHere,
  onEditMarker,
  onRemoveMarker,
  onRestyleMarker,
  onOpenPhoto,
  onSelect,
  onFocusItem,
  before = null,
  inside = null,
  zonePart = null,
}) {
  const panelRef = useRef(null);
  const titleRef = useRef(null);
  /** El título recibe el foco cuando cambie lo elegido: lo que se tocó va a desaparecer o queda lejos. */
  const focusTitleRef = useRef(false);
  const selectedKey = item?.key ?? marker?.id ?? null;
  useEffect(() => {
    if (!focusTitleRef.current) return;
    focusTitleRef.current = false;
    titleRef.current?.focus();
  }, [selectedKey]);
  // Otra cosa elegida se lee desde arriba, aunque el panel estuviera deslizado.
  useLayoutEffect(() => {
    panelRef.current.scrollTop = 0;
  }, [selectedKey]);
  useEffect(() => {
    if (!takeFocus) return undefined;
    let tries = 0;
    let timer = 0;
    const focusTitle = () => {
      titleRef.current?.focus({ preventScroll: true });
      if (document.activeElement === titleRef.current || ++tries >= FOCUS_TRIES) onFocusTaken?.();
      else timer = setTimeout(focusTitle, FOCUS_RETRY_MS);
    };
    focusTitle();
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeFocus, selectedKey]);
  const onKeyDown = (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !onBackToMap || !selectedKey) return;
    e.preventDefault();
    onBackToMap();
  };
  /** Hace algo que cambia lo elegido desde el panel, y el foco va al título de lo que quede. */
  const thenFocusTitle = (fn) => async (arg) => {
    focusTitleRef.current = true;
    if ((await fn(arg)) === false) focusTitleRef.current = false; // no se pudo: lo elegido sigue ahí
  };
  const close = thenFocusTitle(() => onSelect(null));
  const pickItem = thenFocusTitle(onFocusItem);
  const pickMarker = thenFocusTitle((m) => onSelect({ kind: 'marker', id: m.id }));
  const away = (p) => distance(p.x, p.z, from.x, from.z);
  const byDistance = (list) => (from ? [...list].sort((a, b) => away(a) - away(b)) : list);
  const shown = byDistance(zoneItems).slice(0, ZONE_LIST_LIMIT);
  const empty = !item && !marker;
  /** Sin nada elegido, en una ventana chica la lista va primero y esto al final. */
  const help = empty && (
    <div key="help" className="map-empty-detail">
      {!compact && (
        <h2 ref={titleRef} tabIndex={-1}>
          {t('Elige una estructura')}
        </h2>
      )}
      <p>{t('Toca un ícono del mapa, o abre un tipo de la lista y elige una. Verás su estado y podrás cambiarlo y escribir tus notas.')}</p>
      {onAddStructure && (
        <button type="button" className="map-btn-ghost" onClick={onAddStructure}>
          <Icon name="plus" size={18} />
          {t('Agregar una que falta')}
        </button>
      )}
    </div>
  );
  const orphanBox = orphans.length > 0 && (
    <section key="orphans" className="map-warn-box" aria-labelledby="map-orphans-title">
      <h3 id="map-orphans-title" className="map-warn-title">
        <Icon name="warning" size={16} />
        {t('Marcas huérfanas ({count})', { count: orphans.length })}
      </h3>
      <span>
        {t('Ya no coinciden con ninguna estructura que predice la generación {genVersion}. No se borran solas: revísalas y decide qué hacer con cada una.', { genVersion })}
      </span>
      <ul className="map-zone-list">
        {orphans.map((it) => (
          <li key={it.key}>
            <ItemButton item={it} selected={selection?.kind === 'structure' && selection.key === it.key} onPick={pickItem} />
          </li>
        ))}
      </ul>
    </section>
  );
  const zone = (
    <ZoneSummary
      key="zone"
      items={zoneItems}
      markers={zoneMarkers}
      typeFilter={typeFilter}
      statusFiltered={statusFiltered}
      from={from}
      titled={!compact || !empty}
      selectedKey={item?.key ?? null}
      onPick={pickItem}
      onAllMarkers={onAllMarkers}
      onPickMany={onPickMany}
    >
      {zoneMarkers.length > 0 && (
        <ul className="map-zone-list">
          {byDistance(zoneMarkers).map((m) => (
            <li key={m.id}>
              <button
                type="button"
                className="map-zone-item"
                aria-pressed={selection?.kind === 'marker' && selection.id === m.id}
                onClick={() => pickMarker(m)}
              >
                <span className="map-zone-marker" aria-hidden="true">
                  <MarkerChip marker={m} />
                </span>
                <span className="map-zone-text">
                  <span className="map-zone-name">{m.name}</span>
                  <span className="map-zone-meta">{[markerKindText(m), c('X', m.x), c('Z', m.z), from && blocksText(away(m))].filter(Boolean).join(' · ')}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <ul className="map-zone-list">
        {shown.map((it) => (
          <li key={it.key}>
            <ItemButton item={it} selected={selection?.kind === 'structure' && selection.key === it.key} onPick={pickItem} from={from} />
          </li>
        ))}
      </ul>
      {zoneItems.length > shown.length && <p className="map-zone-hint">{t('Se muestran las {count} más cercanas. Acércate para ver el resto.', { count: shown.length })}</p>}
    </ZoneSummary>
  );

  return (
    <aside ref={panelRef} className="map-panel" aria-label={t('Detalle de la estructura')} onKeyDown={onKeyDown}>
      {before}
      {item ? (
        <StructureDetail
          key={item.key}
          item={item}
          inside={inside}
          unsaved={unsaved}
          ready={ready}
          wait={wait}
          genVersion={genVersion}
          spawn={spawn}
          titleRef={titleRef}
          onSave={onSave}
          onSavePhotos={onSavePhotos}
          onOpenPhoto={onOpenPhoto}
          onRetry={onRetrySave}
          onUncorrect={onUncorrect}
          onClearMark={thenFocusTitle(onClearMark)}
          onRemove={thenFocusTitle(onRemoveStructure)}
          onCopy={onCopy}
          onGo={onGo}
          onShare={onShare}
          onMarkerHere={onMarkerHere}
          onClose={close}
        />
      ) : marker ? (
        <MarkerDetail
          key={marker.id}
          marker={marker}
          zone={zonePart}
          spawn={spawn}
          titleRef={titleRef}
          onCopy={onCopy}
          onGo={onGo}
          onShare={onShare}
          onEdit={onEditMarker}
          onRemove={thenFocusTitle(onRemoveMarker)}
          onRestyle={onRestyleMarker}
          onHide={onHideMarker}
          onOpenPhoto={onOpenPhoto}
          onClose={close}
        />
      ) : compact ? (
        <h2 ref={titleRef} tabIndex={-1} className="map-sr-only">
          {t('Elige una estructura')}
        </h2>
      ) : (
        help
      )}

      {/* Con su llave, la zona conserva lo que tenías desplegado aunque cambie de lugar. */}
      {compact && empty ? [zone, orphanBox, help] : [orphanBox, zone]}

      {canCount(progress, typeFilter?.farTypes, typeFilter?.onlyMarked) && (
        <div className="map-progress">
          <div className="map-progress-head">
            <span className="map-progress-title">{t('Progreso en esta zona')}</span>
            {(!compact || !empty) && <span className="map-progress-count">{t('{checked} de {total} revisadas', { checked: progress.checked, total: progress.total })}</span>}
          </div>
          <div
            className="map-progress-bar"
            role="progressbar"
            aria-label={t('Estructuras revisadas en esta zona')}
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.checked}
          >
            <div style={{ width: `${progress.pct}%` }} />
          </div>
          {hiddenByZoom && <p className="map-zone-hint">{t('Acércate para contar todas las estructuras de la zona.')}</p>}
          <div className="map-progress-counts">
            {STATUS_INFO().filter((s) => s.key !== 'hidden').map((s) => (
              <span key={s.key}>
                {s.label} <strong>{progress.counts[s.key] ?? 0}</strong>
              </span>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
