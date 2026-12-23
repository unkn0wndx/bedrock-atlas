// Panel de "Revisar mis portales" en el mapa: con cuál conecta cada portal que marcaste, los
// que tienen un problema primero, y dónde poner el que falta. Va en lugar del detalle (al lado
// del mapa o en el panel de abajo). Los renglones y los textos salen de
// ui/src/map/portals-tool.mjs.

import { Icon } from '../../map/icons.jsx';
import { portalsHeadline } from '../../map/portals-tool.mjs';
import '../tools/tools.css';
import ToolPanelHead from './ToolPanelHead.jsx';

const TONE_ICON = { ok: 'check', maybe: 'help', bad: 'warning' };
const TONE_WORD = { ok: 'Bien', maybe: 'Probable', bad: 'Por arreglar' };

/**
 * @param {{
 *   result: ReturnType<typeof import('../../map/portals-tool.mjs').portalsResult>,
 *   savingId: string|null,
 *   onShow: (row: import('../../map/portals-tool.mjs').PortalRow) => void,
 *   onSaveFix: (row: import('../../map/portals-tool.mjs').PortalRow) => void,
 *   onAddPortal: () => void,
 *   onClose: () => void,
 * }} props
 *   savingId: el renglón cuyo portal se está guardando. onAddPortal: abre "Agregar marcador"
 *   con la categoría Portal.
 */
export default function PortalsToolPanel({ result, savingId, onShow, onSaveFix, onAddPortal, onClose }) {
  return (
    <aside className="map-panel map-tool-panel" aria-label="Revisar mis portales">
      <ToolPanelHead tool="portals" onClose={onClose}>
        Con cuál conecta cada uno, de ida y de vuelta.
      </ToolPanelHead>

      {!result && (
        <>
          <p className="map-tool-note">Agrega un marcador con la categoría Portal en cada portal que tengas, en la superficie y en el Nether, y aquí verás con cuál conecta cada uno.</p>
          <button type="button" className="map-btn-primary" onClick={onAddPortal}>
            <Icon name="pin" size={18} />
            Agregar un portal
          </button>
        </>
      )}

      {result && (
        <>
          <p className={result.bad ? 'tools-warn' : 'map-tool-done'} aria-live="polite">
            <Icon name={result.bad ? 'warning' : 'check'} size={18} />
            <strong>{portalsHeadline(result)}</strong>
          </p>
          <ul className="map-portal-list">
            {result.rows.map((row) => (
              <li key={row.id} className="map-portal-row" data-tone={row.tone}>
                <h3>
                  <Icon name={TONE_ICON[row.tone]} size={18} />
                  <span className="map-sr-only">{TONE_WORD[row.tone]}: </span>
                  {row.title}
                </h3>
                <p>{row.text}</p>
                {row.notes.map((n) => (
                  <p key={n} className="map-portal-note">
                    {n}
                  </p>
                ))}
                {row.fix && <p className="map-portal-fix">{row.fix}</p>}
                <div className="map-btn-row">
                  <button type="button" className="map-btn-secondary" aria-label={`Ver en el mapa: ${row.title}`} onClick={() => onShow(row)}>
                    Ver en el mapa
                  </button>
                  {row.link.fix?.works && (
                    <button type="button" className="map-btn-secondary" aria-label={`Ya lo puse: guardar el portal que le falta a ${row.title}`} disabled={savingId === row.id} onClick={() => onSaveFix(row)}>
                      {savingId === row.id ? 'Guardando…' : 'Ya lo puse: guardarlo'}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className="map-tool-note">
            Solo cuentan los portales que marcaste: si hay otro cerca sin marcar, el resultado puede cambiar. El juego busca hasta 128 bloques a la redonda y elige el más cercano,
            contando la altura.
          </p>
        </>
      )}

      <div className="map-btn-row">
        <button type="button" className="map-btn-secondary" onClick={onClose}>
          Terminar
        </button>
      </div>
    </aside>
  );
}
