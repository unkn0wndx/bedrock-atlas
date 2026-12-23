// Resultado del atajo por el Nether: bloques y tiempo por cada camino, los tres pasos con las
// coordenadas de cada portal y los avisos de portales. Lo usan la tarjeta de Herramientas
// (NetherShortcutCard.jsx) y el panel del mapa (NetherToolPanel.jsx). Estilos en tools.css.

import { DIRECTION_WORDS, blocksAway, formatWalk, markerName } from './text.js';

export function WarnIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2" aria-hidden="true">
      <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
    </svg>
  );
}

/** "Ya tienes un portal ahí": un portal tuyo que ya es ese portal del plan (nether-tool.mjs). */
function AlreadyThere({ portal, extra }) {
  if (!portal) return null;
  return (
    <>
      {' '}
      Ya tienes un portal ahí: <strong>{markerName(portal)}</strong>, {blocksAway(portal.distance)}.{extra ? ` ${extra}` : ''}
    </>
  );
}

/**
 * @param {{
 *   plan: import('../../../../core/tools/nether.mjs').NetherShortcut,
 *   matches?: ReturnType<typeof import('../../map/nether-tool.mjs').matchPortals>,
 *   from: { x: number, z: number },
 *   fromName: string,
 *   toName: string,
 * }} props
 */
export default function ShortcutResult({ plan, matches = {}, from, fromName, toName }) {
  const { netherFrom: na, netherTo: nb, arrival: out } = plan;
  const portalWarnings = [];
  const nearArrival = plan.nearbyPortals.arrival[0];
  if (nearArrival) {
    portalWarnings.push(
      <li key="arrival">
        Ya hay un portal tuyo, <strong>{markerName(nearArrival)}</strong>, {blocksAway(nearArrival.distance)} de donde
        sales: el juego puede mandarte a ese en lugar de crear uno nuevo.
      </li>,
    );
  }
  const nearTarget = plan.nearbyPortals.netherTarget[0];
  if (nearTarget) {
    portalWarnings.push(
      <li key="nether">
        En el Nether ya tienes un portal, <strong>{markerName(nearTarget)}</strong>, {blocksAway(nearTarget.distance)}{' '}
        de donde construirías el nuevo. Puede que te sirva ese, o que los dos se mezclen.
      </li>,
    );
  }

  return (
    <>
      <div className="tools-stats">
        <div className="tools-stat">
          <span>Por la superficie</span>
          <span className="tools-stat-value">{plan.overworldDistance}</span>
          <span>bloques · {formatWalk(plan.walkSeconds.overworld)}</span>
        </div>
        <div className="tools-stat tools-stat--nether">
          <span>Por el Nether</span>
          <span className="tools-stat-value">{plan.netherDistance}</span>
          <span>bloques · {formatWalk(plan.walkSeconds.nether)}</span>
        </div>
        <div className="tools-stat tools-stat--saved">
          <span>Te ahorras</span>
          <span className="tools-stat-value">{plan.saved}</span>
          <span>bloques de camino</span>
        </div>
      </div>

      <ol className="tools-steps">
        <li className="tools-step">
          <span className="tools-step-num" aria-hidden="true">1</span>
          <span className="tools-step-text">
            Entra al Nether desde tu portal en {fromName}, en{' '}
            <strong>X {from.x}, Z {from.z}</strong> de la superficie. Saldrás cerca de{' '}
            <strong>X {na.x}, Z {na.z}</strong> del Nether.
            <AlreadyThere portal={matches.entry} />
          </span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--nether" aria-hidden="true">2</span>
          <span className="tools-step-text">
            {plan.direction ? (
              <>
                Camina {plan.netherDistance} bloques hacia el {DIRECTION_WORDS[plan.direction]} y construye un portal en{' '}
              </>
            ) : (
              <>Ahí mismo construye un portal, en </>
            )}
            <strong>X {nb.x}, Z {nb.z}</strong> del Nether.
            <AlreadyThere portal={matches.exit} extra="Puede que te sirva ese." />
          </span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--out" aria-hidden="true">3</span>
          <span className="tools-step-text">
            Al cruzarlo apareces cerca de <strong>X {out.x}, Z {out.z}</strong> en la superficie,{' '}
            {blocksAway(plan.arrivalOffset)} de {toName}.
            <AlreadyThere portal={matches.arrival} />
          </span>
        </li>
      </ol>

      <div className="tools-warn" role="note">
        <WarnIcon />
        {portalWarnings.length ? (
          <ul className="tools-warn-list">
            {portalWarnings}
            <li>Deja los portales separados para que no se mezclen.</li>
          </ul>
        ) : (
          <span>
            Si ya hay otro portal cerca del punto de salida, el juego puede mandarte a ese. Deja los portales separados
            para que no se mezclen.
          </span>
        )}
      </div>
    </>
  );
}
