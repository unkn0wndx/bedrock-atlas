// Panel de detalle: la estructura (o el marcador) elegida, sus cinco estados,
// coordenadas reales si está movida, notas, progreso de la zona, lo que hay en la zona
// por tipo (cada tipo despliega sus estructuras y se puede ocultar: ZoneSummary), la lista de
// una por una (alternativa en texto al mapa) y las marcas huérfanas.
// El foco no se pierde: al elegir una de la lista o al borrar pasa al título del panel.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useCapabilities } from '../../api/capabilities.js';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { initialChoice } from '../../map/marker-style.mjs';
import { parseCoord } from '../../map/marks.mjs';
import { MARKER_CATEGORY_LABELS, STATUS_INFO, typeInfo } from '../../map/structure-types.mjs';
import { NOTE_MAX, limitHint } from '../../map/text-limits.mjs';
import { distance } from '../../map/view.mjs';
import ItemButton, { axis as c, blocksText } from './ItemButton.jsx';
import ZoneSummary from './ZoneSummary.jsx';
import { ColorPicker } from './MarkerStylePicker.jsx';
import { selectOnFocus } from './select-on-focus.js';
import { useConfirm } from './use-confirm.js';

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

function CoordField({ label, value, onChange, invalid }) {
  const id = useId();
  return (
    <label className="map-moved-field" htmlFor={id}>
      {label}
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={value}
        aria-invalid={invalid || undefined}
        onFocus={selectOnFocus}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

/** `unsaved`: lo que se escribió aquí y no se pudo guardar (MarkPatch de mark-saver.mjs), o null. */
function StructureDetail({ item, unsaved, genVersion, spawn, titleRef, onSave, onRetry, onClearMark, onCopy, onMarkerHere, onClose }) {
  const info = typeInfo(item.type);
  const mark = item.mark;
  const { schedule, flush } = useDebouncedSave(onSave);
  // Los campos empiezan con lo que se escribió, aunque no se haya podido guardar.
  const written = { ...(mark ?? {}), ...(unsaved ?? {}) };
  const [note, setNote] = useState(written.note ?? '');
  const [rx, setRx] = useState(String(written.realX ?? item.predX));
  const [ry, setRy] = useState(written.realY == null ? '' : String(written.realY));
  const [rz, setRz] = useState(String(written.realZ ?? item.predZ));
  const confirm = useConfirm();
  const noteId = useId();
  const noteUnsaved = Boolean(unsaved && 'note' in unsaved);
  const noteHint = limitHint(note.length);

  const px = parseCoord(rx);
  const py = parseCoord(ry);
  const pz = parseCoord(rz);
  const badX = !Number.isFinite(px);
  const badZ = !Number.isFinite(pz);
  const badY = py !== null && !Number.isFinite(py);

  function setReal(next) {
    const x = parseCoord(next.rx ?? rx);
    const y = parseCoord(next.ry ?? ry);
    const z = parseCoord(next.rz ?? rz);
    if (Number.isFinite(x) && Number.isFinite(z) && (y === null || Number.isFinite(y))) {
      schedule(item, { realX: x, realY: y, realZ: z });
    }
  }

  function pickStatus(status) {
    flush();
    if (status === 'moved' && item.status !== 'moved') {
      const x = Number.isFinite(px) ? px : item.predX;
      const z = Number.isFinite(pz) ? pz : item.predZ;
      onSave(item, { status, realX: x, realZ: z, realY: Number.isFinite(py) ? py : null });
    } else {
      onSave(item, { status });
    }
  }

  const dist = spawn ? distance(item.predX, item.predZ, spawn.x, spawn.z) : null;
  const copyX = item.moved ? item.x : item.predX;
  const copyZ = item.moved ? item.z : item.predZ;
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
            Predicha en {c('X', item.predX)} · {c('Z', item.predZ)}
            {dist !== null && ` · ${blocksText(dist)} ${spawn.label}`}
          </p>
        </div>
        <button type="button" className="map-icon-btn" aria-label="Quitar selección" title="Quitar selección" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>

      {item.orphan && (
        <div className="map-warn-box" role="note">
          <span className="map-warn-title">
            <Icon name="warning" size={16} />
            Marca huérfana
          </span>
          <span>
            Con la generación {genVersion} el mapa ya no predice esta estructura aquí
            {mark?.genVersion && mark.genVersion !== genVersion ? ` (la guardaste con la ${mark.genVersion})` : ''}. Tu marca
            no se borra sola: decide si la conservas.
          </span>
          {!confirm.open ? (
            <button type="button" ref={confirm.askRef} className="map-btn-secondary" onClick={confirm.ask}>
              Borrar marca
            </button>
          ) : (
            <div className="map-confirm" role="group" aria-labelledby={`${noteId}-clear`}>
              <span id={`${noteId}-clear`}>¿Borrar esta marca y su nota? No se puede deshacer.</span>
              <div className="map-btn-row">
                <button type="button" className="map-btn-danger" onClick={() => onClearMark(item)}>
                  Sí, borrar
                </button>
                <button type="button" ref={confirm.cancelRef} className="map-btn-secondary" onClick={confirm.cancel}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="map-field">
        <span className="map-label" id={`${noteId}-st`}>
          Estado
        </span>
        <div role="group" aria-labelledby={`${noteId}-st`} className="map-status-group">
          {STATUS_INFO.map((s) => (
            <button key={s.key} type="button" className="map-status-btn" aria-pressed={item.status === s.key} data-status={s.key} onClick={() => pickStatus(s.key)}>
              <span className="map-swatch map-swatch-lg" data-status={s.key} aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {item.status === 'moved' && (
        <div className="map-moved-box">
          <span className="map-moved-title">Coordenadas reales</span>
          <div className="map-moved-fields">
            <CoordField label="X" value={rx} invalid={badX} onChange={(v) => { setRx(v); setReal({ rx: v }); }} />
            <CoordField label="Y" value={ry} invalid={badY} onChange={(v) => { setRy(v); setReal({ ry: v }); }} />
            <CoordField label="Z" value={rz} invalid={badZ} onChange={(v) => { setRz(v); setReal({ rz: v }); }} />
          </div>
          {(badX || badZ || badY) && <span className="map-field-error">Escribe números enteros. Y puede quedar vacía.</span>}
          <span className="map-moved-help">La predicción se conserva. El mapa dibuja la estructura donde realmente está.</span>
        </div>
      )}

      <label className="map-field map-label" htmlFor={noteId}>
        Notas
        <textarea
          id={noteId}
          rows={3}
          value={note}
          maxLength={NOTE_MAX}
          aria-describedby={noteHint || noteUnsaved ? `${noteId}-hint` : undefined}
          placeholder="Qué encontraste, qué falta, qué te llevaste…"
          onChange={(e) => {
            setNote(e.target.value);
            schedule(item, { note: e.target.value === '' ? null : e.target.value });
          }}
          onBlur={flush}
        />
        {(noteHint || noteUnsaved) && (
          <span id={`${noteId}-hint`} className={noteUnsaved ? 'map-note-hint map-field-error' : 'map-note-hint'}>
            {noteUnsaved ? 'Esta nota todavía no se guarda.' : noteHint}
          </span>
        )}
      </label>
      {noteUnsaved && (
        <button type="button" className="map-btn-secondary" onClick={onRetry}>
          Reintentar
        </button>
      )}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onCopy(copyX, copyY, copyZ)}>
          Copiar coordenadas
        </button>
        <button type="button" className="map-btn-ghost" onClick={() => onMarkerHere({ x: copyX, y: copyY, z: copyZ, name: info.label })}>
          Marcador aquí
        </button>
      </div>
    </>
  );
}

function MarkerDetail({ marker, spawn, titleRef, onCopy, onEdit, onRemove, onRestyle, onClose }) {
  const dist = spawn ? distance(marker.x, marker.z, spawn.x, spawn.z) : null;
  const { backups } = useCapabilities();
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
          <p>
            Mi marcador · {MARKER_CATEGORY_LABELS[marker.category] ?? marker.category} · {c('X', marker.x)}
            {marker.y != null ? ` · ${c('Y', marker.y)}` : ''} · {c('Z', marker.z)}
            {dist !== null && ` · ${blocksText(dist)} ${spawn.label}`}
          </p>
        </div>
        <button type="button" className="map-icon-btn" aria-label="Quitar selección" title="Quitar selección" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {marker.note && (
        <div className="map-field">
          <span className="map-label">Nota</span>
          <p className="map-text-block">{marker.note}</p>
        </div>
      )}
      {marker.contents && (
        <div className="map-field">
          <span className="map-label">Qué guardas aquí</span>
          <p className="map-text-block">{marker.contents}</p>
        </div>
      )}
      {onRestyle && (
        <ColorPicker legend="Color del marcador" value={initialChoice(marker).color} category={marker.category} onChange={(color) => onRestyle(marker, { color })} />
      )}
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onCopy(marker.x, marker.y, marker.z)}>
          Copiar coordenadas
        </button>
      </div>
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onEdit(marker)}>
          Editar
        </button>
        {!confirm.open && (
          <button type="button" ref={confirm.askRef} className="map-btn-secondary" onClick={confirm.ask}>
            Borrar
          </button>
        )}
      </div>
      {confirm.open && (
        <div className="map-confirm" role="group" aria-labelledby={askId}>
          <span id={askId}>
            ¿Borrar “{marker.name}” con su nota y lo que anotaste que guardas ahí? No se puede deshacer{backups ? ', salvo restaurando un respaldo' : ''}.
          </span>
          <div className="map-btn-row">
            <button type="button" className="map-btn-danger" onClick={() => onRemove(marker)}>
              Sí, borrar
            </button>
            <button type="button" ref={confirm.cancelRef} className="map-btn-secondary" onClick={confirm.cancel}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default function DetailPanel({
  item,
  marker,
  unsaved = null,
  genVersion,
  spawn,
  center,
  progress,
  zoneItems,
  zoneMarkers,
  orphans,
  hiddenByZoom,
  statusFiltered,
  typeFilter = null,
  selection,
  onSave,
  onRetrySave,
  onClearMark,
  onCopy,
  onMarkerHere,
  onEditMarker,
  onRemoveMarker,
  onRestyleMarker,
  onSelect,
  onFocusItem,
  before = null,
}) {
  const titleRef = useRef(null);
  /** El título recibe el foco cuando cambie lo elegido: lo que se tocó va a desaparecer o queda lejos. */
  const focusTitleRef = useRef(false);
  const selectedKey = item?.key ?? marker?.id ?? null;
  useEffect(() => {
    if (!focusTitleRef.current) return;
    focusTitleRef.current = false;
    titleRef.current?.focus();
  }, [selectedKey]);
  /** Hace algo que cambia lo elegido desde el panel, y el foco va al título de lo que quede. */
  const thenFocusTitle = (fn) => async (arg) => {
    focusTitleRef.current = true;
    if ((await fn(arg)) === false) focusTitleRef.current = false; // no se pudo: lo elegido sigue ahí
  };
  const close = thenFocusTitle(() => onSelect(null));
  const pickItem = thenFocusTitle(onFocusItem);
  const pickMarker = thenFocusTitle((m) => onSelect({ kind: 'marker', id: m.id }));
  const sorted = center
    ? [...zoneItems].sort((a, b) => Math.hypot(a.x - center.x, a.z - center.z) - Math.hypot(b.x - center.x, b.z - center.z))
    : zoneItems;
  const shown = sorted.slice(0, ZONE_LIST_LIMIT);

  return (
    <aside className="map-panel" aria-label="Detalle de la estructura">
      {before}
      {item ? (
        <StructureDetail
          key={item.key}
          item={item}
          unsaved={unsaved}
          genVersion={genVersion}
          spawn={spawn}
          titleRef={titleRef}
          onSave={onSave}
          onRetry={onRetrySave}
          onClearMark={thenFocusTitle(onClearMark)}
          onCopy={onCopy}
          onMarkerHere={onMarkerHere}
          onClose={close}
        />
      ) : marker ? (
        <MarkerDetail
          key={marker.id}
          marker={marker}
          spawn={spawn}
          titleRef={titleRef}
          onCopy={onCopy}
          onEdit={onEditMarker}
          onRemove={thenFocusTitle(onRemoveMarker)}
          onRestyle={onRestyleMarker}
          onClose={close}
        />
      ) : (
        <div className="map-empty-detail">
          <h2 ref={titleRef} tabIndex={-1}>
            Elige una estructura
          </h2>
          <p>Toca un ícono del mapa, o abre un tipo de la lista de abajo y elige una. Verás su estado y podrás cambiarlo y escribir tus notas.</p>
        </div>
      )}

      {orphans.length > 0 && (
        <section className="map-warn-box" aria-labelledby="map-orphans-title">
          <h3 id="map-orphans-title" className="map-warn-title">
            <Icon name="warning" size={16} />
            Marcas huérfanas ({orphans.length})
          </h3>
          <span>
            Ya no coinciden con ninguna estructura que predice la generación {genVersion}. No se borran solas: revísalas y
            decide qué hacer con cada una.
          </span>
          <ul className="map-zone-list">
            {orphans.map((it) => (
              <li key={it.key}>
                <ItemButton item={it} selected={selection?.kind === 'structure' && selection.key === it.key} onPick={pickItem} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <ZoneSummary
        items={zoneItems}
        markers={zoneMarkers}
        typeFilter={typeFilter}
        statusFiltered={statusFiltered}
        center={center}
        selectedKey={item?.key ?? null}
        onPick={pickItem}
      >
        {zoneMarkers.length > 0 && (
          <ul className="map-zone-list">
            {zoneMarkers.map((m) => (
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
                    <span className="map-zone-meta">
                      Mi marcador · {c('X', m.x)} · {c('Z', m.z)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <ul className="map-zone-list">
          {shown.map((it) => (
            <li key={it.key}>
              <ItemButton item={it} selected={selection?.kind === 'structure' && selection.key === it.key} onPick={pickItem} center={center} />
            </li>
          ))}
        </ul>
        {sorted.length > shown.length && (
          <p className="map-zone-hint">
            Se muestran las {shown.length} más cercanas al centro. Acércate para ver el resto.
          </p>
        )}
      </ZoneSummary>

      <div className="map-progress">
        <div className="map-progress-head">
          <span className="map-progress-title">Progreso en esta zona</span>
          <span className="map-progress-count">
            {progress.checked} de {progress.total} revisadas
          </span>
        </div>
        <div
          className="map-progress-bar"
          role="progressbar"
          aria-label="Estructuras revisadas en esta zona"
          aria-valuemin={0}
          aria-valuemax={progress.total}
          aria-valuenow={progress.checked}
        >
          <div style={{ width: `${progress.pct}%` }} />
        </div>
        {hiddenByZoom && <p className="map-zone-hint">Acércate para contar todas las estructuras de la zona.</p>}
        <div className="map-progress-counts">
          {STATUS_INFO.map((s) => (
            <span key={s.key}>
              {s.label} <strong>{progress.counts[s.key] ?? 0}</strong>
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}
