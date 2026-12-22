// Panel de detalle: la estructura (o el marcador) elegida, sus cinco estados,
// coordenadas reales si está movida, notas, progreso de la zona, la lista de lo
// que hay en la zona (alternativa en texto al mapa) y las marcas huérfanas.

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Icon, MarkerShape, StructureIcon } from '../../map/icons.jsx';
import { coordsText, parseCoord } from '../../map/marks.mjs';
import { MARKER_CATEGORY_LABELS, STATUS_INFO, statusLabel, typeInfo } from '../../map/structure-types.mjs';
import { distance } from '../../map/view.mjs';

const nf = new Intl.NumberFormat('es-MX');
const ZONE_LIST_LIMIT = 80;
/** "X 136" sin que el número quede solo en otra línea. */
const c = (axis, v) => `${axis}\u00a0${v}`;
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
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function StructureDetail({ item, genVersion, spawn, onSave, onClearMark, onCopy, onMarkerHere, onClose }) {
  const info = typeInfo(item.type);
  const mark = item.mark;
  const { schedule, flush } = useDebouncedSave(onSave);
  const [note, setNote] = useState(mark?.note ?? '');
  const [rx, setRx] = useState(String(mark?.realX ?? item.predX));
  const [ry, setRy] = useState(mark?.realY == null ? '' : String(mark.realY));
  const [rz, setRz] = useState(String(mark?.realZ ?? item.predZ));
  const [confirmClear, setConfirmClear] = useState(false);
  const noteId = useId();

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
          <h2>{info.label}</h2>
          <p>
            Predicha en {c('X', item.predX)} · {c('Z', item.predZ)}
            {dist !== null && ` · a ${nf.format(dist)}\u00a0bloques ${spawn.label}`}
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
          {!confirmClear ? (
            <button type="button" className="map-btn-secondary" onClick={() => setConfirmClear(true)}>
              Borrar marca
            </button>
          ) : (
            <div className="map-confirm">
              <span>¿Borrar esta marca y su nota? No se puede deshacer.</span>
              <div className="map-btn-row">
                <button type="button" className="map-btn-danger" onClick={() => onClearMark(item)}>
                  Sí, borrar
                </button>
                <button type="button" className="map-btn-secondary" onClick={() => setConfirmClear(false)}>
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
          placeholder="Qué encontraste, qué falta, qué te llevaste…"
          onChange={(e) => {
            setNote(e.target.value);
            schedule(item, { note: e.target.value === '' ? null : e.target.value });
          }}
          onBlur={flush}
        />
      </label>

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

function MarkerDetail({ marker, spawn, onCopy, onEdit, onRemove, onClose }) {
  const dist = spawn ? distance(marker.x, marker.z, spawn.x, spawn.z) : null;
  const [confirmRemove, setConfirmRemove] = useState(false);
  return (
    <>
      <div className="map-detail-head">
        <span className="map-detail-icon map-detail-icon-marker">
          <MarkerShape width={22} height={26} />
        </span>
        <div className="map-detail-title">
          <h2>{marker.name}</h2>
          <p>
            Mi marcador · {MARKER_CATEGORY_LABELS[marker.category] ?? marker.category} · {c('X', marker.x)}
            {marker.y != null ? ` · ${c('Y', marker.y)}` : ''} · {c('Z', marker.z)}
            {dist !== null && ` · a ${nf.format(dist)}\u00a0bloques ${spawn.label}`}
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
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onCopy(marker.x, marker.y, marker.z)}>
          Copiar coordenadas
        </button>
      </div>
      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={() => onEdit(marker)}>
          Editar
        </button>
        {!confirmRemove && (
          <button type="button" className="map-btn-secondary" onClick={() => setConfirmRemove(true)}>
            Borrar
          </button>
        )}
      </div>
      {confirmRemove && (
        <div className="map-confirm" role="alert">
          <span>¿Borrar “{marker.name}” con su nota y lo que anotaste que guardas ahí? No se puede deshacer, salvo restaurando un respaldo.</span>
          <div className="map-btn-row">
            <button type="button" className="map-btn-danger" onClick={() => onRemove(marker)}>
              Sí, borrar
            </button>
            <button type="button" className="map-btn-secondary" onClick={() => setConfirmRemove(false)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function ItemButton({ item, selected, onPick, center }) {
  const info = typeInfo(item.type);
  const d = center ? distance(item.x, item.z, center.x, center.z) : null;
  return (
    <button type="button" className="map-zone-item" aria-pressed={selected} onClick={() => onPick(item)}>
      <span className="map-pin-face map-pin-face-sm" data-status={item.status} aria-hidden="true">
        <StructureIcon type={item.type} size={16} />
      </span>
      <span className="map-zone-text">
        <span className="map-zone-name">{info.label}</span>
        <span className="map-zone-meta">
          {item.orphan ? 'Huérfana' : statusLabel(item.status)} · {c('X', item.x)} · {c('Z', item.z)}
          {d !== null ? ` · a ${nf.format(d)}\u00a0bloques` : ''}
        </span>
      </span>
    </button>
  );
}

export default function DetailPanel({
  item,
  marker,
  genVersion,
  spawn,
  center,
  progress,
  zoneItems,
  zoneMarkers,
  orphans,
  hiddenByZoom,
  statusFiltered,
  selection,
  onSave,
  onClearMark,
  onCopy,
  onMarkerHere,
  onEditMarker,
  onRemoveMarker,
  onSelect,
  onFocusItem,
}) {
  const close = () => onSelect(null);
  const sorted = center
    ? [...zoneItems].sort((a, b) => Math.hypot(a.x - center.x, a.z - center.z) - Math.hypot(b.x - center.x, b.z - center.z))
    : zoneItems;
  const shown = sorted.slice(0, ZONE_LIST_LIMIT);

  return (
    <aside className="map-panel" aria-label="Detalle de la estructura">
      {item ? (
        <StructureDetail
          key={item.key}
          item={item}
          genVersion={genVersion}
          spawn={spawn}
          onSave={onSave}
          onClearMark={onClearMark}
          onCopy={onCopy}
          onMarkerHere={onMarkerHere}
          onClose={close}
        />
      ) : marker ? (
        <MarkerDetail key={marker.id} marker={marker} spawn={spawn} onCopy={onCopy} onEdit={onEditMarker} onRemove={onRemoveMarker} onClose={close} />
      ) : (
        <div className="map-empty-detail">
          <h2>Elige una estructura</h2>
          <p>Toca un ícono del mapa o uno de la lista de abajo para ver su estado, cambiarlo y escribir tus notas.</p>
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
                <ItemButton item={it} selected={selection?.kind === 'structure' && selection.key === it.key} onPick={onFocusItem} center={null} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <details className="map-zone">
        <summary>
          En esta zona: {zoneItems.length} {zoneItems.length === 1 ? 'estructura' : 'estructuras'}
          {zoneMarkers.length > 0 && ` y ${zoneMarkers.length} ${zoneMarkers.length === 1 ? 'marcador' : 'marcadores'}`}
          {statusFiltered && ' (con filtro)'}
        </summary>
        {statusFiltered && <p className="map-zone-hint">Algunos estados están ocultos. Cámbialo en la leyenda, abajo del mapa.</p>}
        {hiddenByZoom && <p className="map-zone-hint">Hay capas ocultas por estar muy lejos. Acércate para verlas.</p>}
        {zoneMarkers.length > 0 && (
          <ul className="map-zone-list">
            {zoneMarkers.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  className="map-zone-item"
                  aria-pressed={selection?.kind === 'marker' && selection.id === m.id}
                  onClick={() => onSelect({ kind: 'marker', id: m.id })}
                >
                  <span className="map-zone-marker" aria-hidden="true">
                    <MarkerShape width={16} height={19} />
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
              <ItemButton item={it} selected={selection?.kind === 'structure' && selection.key === it.key} onPick={onFocusItem} center={center} />
            </li>
          ))}
        </ul>
        {sorted.length > shown.length && (
          <p className="map-zone-hint">
            Se muestran las {shown.length} más cercanas al centro. Acércate para ver el resto.
          </p>
        )}
      </details>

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
