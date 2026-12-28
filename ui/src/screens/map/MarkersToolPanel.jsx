// Panel de "Mis marcadores": todos los del mundo, por dimensión, con filtro por categoría y orden.
// Tocar uno lo muestra en el mapa. "Elegir varios" cambia la categoría o el color de los elegidos, los
// oculta o los borra, de una vez. Qué sale y en qué orden lo dice ui/src/map/marker-list.mjs.

import { useId, useMemo, useState } from 'react';
import Select from '../../components/Select.jsx';
import { MarkerChip } from '../../map/MarkerBadge.jsx';
import { Icon } from '../../map/icons.jsx';
import { markerSorts } from '../../map/marker-list.mjs';
import { MARKER_COLORS } from '../../map/marker-style.mjs';
import { formatNumber, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';
import { markerKindText } from '../../map/detail-text.mjs';
import { markerName } from '../../map/tool-text.js';
import { axis, blocksText } from './ItemButton.jsx';
import { rescueFocus } from './rescue-focus.js';
import { categoryOptions } from './select-options.jsx';
import ToolPanelHead from './ToolPanelHead.jsx';
import { useConfirm } from './use-confirm.js';

/** Cuántos se dibujan de una vez; los demás, con "Ver más". */
const PAGE = 100;
/** En la lista de colores, el de la categoría (en el marcador, null). */
const AUTO = 'auto';

const swatch = (hex) => <span className="map-biome-swatch map-biome-swatch-sm" style={{ background: hex }} />;
const colorOptions = perLanguage(() => [{ value: AUTO, label: t('Automático: el de la categoría') }, ...MARKER_COLORS().map((c) => ({ value: c.id, label: c.label, icon: swatch(c.hex) }))]);

function RowText({ marker, distance }) {
  const coords = `${axis('X', marker.x)} · ${axis('Z', marker.z)}`;
  return (
    <span className="map-zone-text">
      <span className="map-zone-name">{markerName(marker)}</span>
      <span className="map-zone-meta">{[marker.hidden && t('Oculto'), marker.area && markerKindText(marker), coords, distance !== null && blocksText(distance)].filter(Boolean).join(' · ')}</span>
    </span>
  );
}

/** Lo que se les hace a los elegidos. */
function PickedActions({ picked, onChange, onRemove }) {
  const confirm = useConfirm();
  const askId = useId();
  const n = picked.length;
  const allHidden = n > 0 && picked.every((m) => m.hidden);
  if (confirm.open && n) {
    return (
      <div className="map-confirm" role="group" aria-labelledby={askId}>
        <span id={askId}>{tn(n, '¿Borrar {n} marcador?', '¿Borrar {n} marcadores?', { n: formatNumber(n) })}</span>
        <div className="map-btn-row">
          <button type="button" ref={confirm.cancelRef} className="map-btn-secondary" onClick={confirm.cancel}>
            {t('Cancelar')}
          </button>
          <button
            type="button"
            className="map-btn-danger"
            onClick={() => {
              confirm.cancel();
              onRemove(picked);
            }}
          >
            {t('Sí, borrar')}
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      <div className="map-markers-picked">
        <strong aria-live="polite">{n ? tn(n, '{n} elegido', '{n} elegidos', { n: formatNumber(n) }) : t('Toca los que quieras cambiar')}</strong>
        <button type="button" ref={confirm.askRef} className="map-btn-danger" disabled={!n} onClick={confirm.ask}>
          <Icon name="trash" size={18} />
          {t('Borrar')}
        </button>
      </div>
      <button type="button" className="map-btn-secondary" disabled={!n} onClick={() => onChange(picked, { hidden: !allHidden })}>
        <Icon name={allHidden ? 'eye' : 'eye_off'} size={18} />
        {allHidden ? t('Mostrar en el mapa') : t('Ocultar en el mapa')}
      </button>
      <div className="map-markers-change">
        <Select aria-label={t('Cambiar la categoría')} placeholder={t('Categoría…')} options={categoryOptions()} value="" disabled={!n} onChange={(category) => onChange(picked, { category })} />
        <Select aria-label={t('Cambiar el color')} placeholder={t('Color…')} options={colorOptions()} value="" disabled={!n} onChange={(color) => onChange(picked, { color: color === AUTO ? null : color })} />
      </div>
    </>
  );
}

/**
 * @param {{
 *   tool: import('../../map/map-tools.mjs').MarkersTool,
 *   result: { total: number, categories: { category: string, label: string, count: number }[] }|null,
 *   groups: import('../../map/marker-list.mjs').MarkerGroup[],
 *   me: object|null,
 *   onSet: (patch: object) => void,
 *   onToggle: (id: string) => void,
 *   onShow: (marker: object) => void,
 *   onChange: (markers: object[], patch: object) => void,
 *   onRemove: (markers: object[]) => void,
 *   onAdd: () => void,
 *   onPasteList: () => void,
 *   onClose: () => void,
 * }} props
 */
export default function MarkersToolPanel({ tool, result, groups, me, onSet, onToggle, onShow, onChange, onRemove, onAdd, onPasteList, onClose }) {
  const [limit, setLimit] = useState(PAGE);
  const picking = tool.picked !== null;
  const listed = useMemo(() => groups.flatMap((g) => g.rows.map((r) => r.marker)), [groups]);
  const pickedIds = useMemo(() => new Set(tool.picked), [tool.picked]);
  // Uno que se borró en otro lado (la sincronización) ya no cuenta.
  const picked = listed.filter((m) => pickedIds.has(m.id));
  const all = listed.length > 0 && picked.length === listed.length;
  const sorts = markerSorts(me);
  const filter = (category) => {
    setLimit(PAGE);
    onSet({ category });
  };

  let left = limit;
  const shown = groups
    .map((g) => {
      const rows = g.rows.slice(0, left);
      left -= rows.length;
      return { ...g, count: g.rows.length, rows };
    })
    .filter((g) => g.rows.length);

  if (!result) {
    return (
      <aside className="map-panel map-tool-panel" aria-label={t('Mis marcadores')}>
        <ToolPanelHead tool="markers" onClose={onClose} />
        <p className="map-tool-note">{t('Todavía no tienes marcadores en este mundo. Agrega tu base, tus cofres o lo que quieras encontrar otra vez, y aquí los verás todos juntos.')}</p>
        <div className="map-btn-row">
          <button type="button" className="map-btn-primary" onClick={onAdd}>
            <Icon name="pin" size={18} />
            {t('Agregar marcador')}
          </button>
          <button type="button" className="map-btn-secondary" onClick={onPasteList}>
            {t('Pegar una lista')}
          </button>
        </div>
      </aside>
    );
  }

  return (
    <aside className="map-panel map-tool-panel" aria-label={t('Mis marcadores')}>
      <ToolPanelHead tool="markers" onClose={onClose}>
        {picking ? t('Cambia, oculta o borra varios de una vez.') : t('Toca uno para verlo en el mapa.')}
      </ToolPanelHead>

      {result.categories.length > 1 && (
        <div className="map-markers-cats" role="group" aria-label={t('Categoría')}>
          <button type="button" className="map-markers-cat" aria-pressed={!tool.category} onClick={() => filter(null)}>
            {t('Todas')} <strong>{formatNumber(result.total)}</strong>
          </button>
          {result.categories.map((c) => (
            <button key={c.category} type="button" className="map-markers-cat" aria-pressed={tool.category === c.category} onClick={() => filter(tool.category === c.category ? null : c.category)}>
              {c.label} <strong>{formatNumber(c.count)}</strong>
            </button>
          ))}
        </div>
      )}

      <div className="map-markers-tools">
        <Select aria-label={t('Ordenar')} options={sorts} value={sorts.some((s) => s.value === tool.sort) ? tool.sort : 'center'} onChange={(sort) => onSet({ sort })} />
        {picking && (
          <button type="button" className="map-btn-secondary" disabled={!listed.length} onClick={() => onSet({ picked: all ? [] : listed.map((m) => m.id) })}>
            {all ? t('Ninguno') : t('Elegir todos')}
          </button>
        )}
        <button
          type="button"
          className="map-btn-secondary"
          onClick={() => {
            onSet({ picked: picking ? null : [] });
            setTimeout(rescueFocus, 0);
          }}
        >
          {picking ? t('Listo') : t('Elegir varios')}
        </button>
      </div>

      {!listed.length && <p className="map-tool-note">{t('No hay marcadores de esta categoría.')}</p>}

      {shown.map((g) => (
        <section key={g.dim} className="map-markers-group" aria-label={g.label}>
          <h3 className="map-label">
            {g.label} · {formatNumber(g.count)}
          </h3>
          <ul className="map-zone-list">
            {g.rows.map(({ marker, distance }) => (
              <li key={marker.id}>
                {picking ? (
                  <label className="map-zone-item map-markers-pick" data-picked={pickedIds.has(marker.id) || undefined}>
                    <input type="checkbox" checked={pickedIds.has(marker.id)} onChange={() => onToggle(marker.id)} />
                    <MarkerChip marker={marker} />
                    <RowText marker={marker} distance={distance} />
                  </label>
                ) : (
                  <button type="button" className="map-zone-item" onClick={() => onShow(marker)}>
                    <MarkerChip marker={marker} />
                    <RowText marker={marker} distance={distance} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {listed.length > limit && (
        <button type="button" className="map-btn-secondary" onClick={() => setLimit((n) => n + PAGE)}>
          {t('Ver más ({count})', { count: formatNumber(listed.length - limit) })}
        </button>
      )}

      {picking && (
        <div className="map-markers-actions">
          <PickedActions picked={picked} onChange={onChange} onRemove={onRemove} />
        </div>
      )}
    </aside>
  );
}
