// Resultado del atajo por el Nether: ShortcutStats son los bloques y el tiempo por cada
// camino; ShortcutSteps, los tres pasos con las coordenadas de cada portal y los avisos. Los
// portales que ya tienes salen por su nombre: ya no hay que construirlos. Los usa el panel
// del mapa (NetherToolPanel.jsx). Estilos en tools.css.

import { distance } from '../../../../core/tools/index.mjs';
import { DIRECTION_WORDS, blocksAway, formatWalk, markerName } from './text.js';

function WarnIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2" aria-hidden="true">
      <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
    </svg>
  );
}

/** Más lejos que esto del lugar ideal, se dice a cuánto está. */
const NEAR_ENOUGH = 3;

const nf = new Intl.NumberFormat('es-MX');

/** "tu portal Base", o "tu Portal de Aldea" si el nombre ya dice qué es. */
function PortalName({ portal, capital = false }) {
  const name = markerName(portal);
  const your = capital ? 'Tu' : 'tu';
  return (
    <>
      {/^portal\b/i.test(name) ? your : `${your} portal`} <strong>{name}</strong>
    </>
  );
}

/** Un portal que ya tienes: su nombre y dónde está. */
function YourPortal({ portal, where }) {
  return (
    <>
      <PortalName portal={portal} />, en{' '}
      <strong>
        X {portal.x}, Z {portal.z}
      </strong>{' '}
      {where}
    </>
  );
}

/** @param {{ plan: import('../../../../core/tools/nether.mjs').NetherShortcut }} props */
export function ShortcutStats({ plan }) {
  return (
    <dl className="tools-stats">
      <div className="tools-stat">
        <dt>Por la superficie</dt>
        <dd>
          <strong>{nf.format(plan.overworldDistance)}</strong> bloques
          <span>{formatWalk(plan.walkSeconds.overworld)}</span>
        </dd>
      </div>
      <div className="tools-stat tools-stat--nether">
        <dt>Por el Nether</dt>
        <dd>
          <strong>{nf.format(plan.netherDistance)}</strong> bloques
          <span>{formatWalk(plan.walkSeconds.nether)}</span>
        </dd>
      </div>
      <div className="tools-stat tools-stat--saved">
        <dt>Te ahorras</dt>
        <dd>
          <strong>{nf.format(plan.saved)}</strong> bloques
        </dd>
      </div>
    </dl>
  );
}

/**
 * @param {{
 *   plan: import('../../../../core/tools/nether.mjs').NetherShortcut,
 *   matches?: ReturnType<typeof import('../../map/nether-tool.mjs').matchPortals>,
 *   from: { x: number, z: number },
 *   to: { x: number, z: number },
 *   fromName: string,
 *   toName: string,
 * }} props
 */
export function ShortcutSteps({ plan, matches = {}, from, to, fromName, toName }) {
  const { netherFrom: na, netherTo: nb, arrival: out } = plan;
  const { origin, entry, exit, arrival } = matches;
  const walk = plan.direction ? `Camina ${plan.netherDistance} bloques hacia el ${DIRECTION_WORDS[plan.direction]}` : null;

  const warnings = [];
  const nearArrival = plan.nearbyPortals.arrival[0];
  if (nearArrival) {
    warnings.push(
      <li key="arrival">
        <PortalName portal={nearArrival} capital /> está {blocksAway(nearArrival.distance)} de donde sales: el
        juego puede mandarte a ese en lugar de crear uno nuevo.
      </li>,
    );
  }
  const nearTarget = plan.nearbyPortals.netherTarget[0];
  if (nearTarget) {
    warnings.push(
      <li key="nether">
        En el Nether, <PortalName portal={nearTarget} /> está {blocksAway(nearTarget.distance)} de{' '}
        {exit ? 'ese' : 'donde construirías el nuevo'}. {exit ? 'Los dos se pueden mezclar.' : 'Puede que te sirva ese, o que los dos se mezclen.'}
      </li>,
    );
  }

  return (
    <>
      <ol className="tools-steps">
        <li className="tools-step">
          <span className="tools-step-num" aria-hidden="true">
            1
          </span>
          <span className="tools-step-text">
            {origin ? (
              <>
                Entra al Nether por <YourPortal portal={origin} where="de la superficie" />.{' '}
              </>
            ) : (
              <>
                Entra al Nether desde un portal en {fromName}, en{' '}
                <strong>
                  X {from.x}, Z {from.z}
                </strong>{' '}
                de la superficie.{' '}
              </>
            )}
            {entry ? (
              <>
                Sales por <YourPortal portal={entry} where="del Nether" />.
              </>
            ) : (
              <>
                Sales cerca de{' '}
                <strong>
                  X {na.x}, Z {na.z}
                </strong>{' '}
                del Nether.
              </>
            )}
          </span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--nether" aria-hidden="true">
            2
          </span>
          <span className="tools-step-text">
            {exit ? (
              <>
                {walk ? `${walk} hasta ` : 'Ahí mismo está '}
                <YourPortal portal={exit} where="del Nether" />.{exit.distance > NEAR_ENOUGH && ` Está ${blocksAway(exit.distance)} del lugar ideal.`}
              </>
            ) : (
              <>
                {walk ? `${walk} y construye un portal en ` : 'Ahí mismo construye un portal, en '}
                <strong>
                  X {nb.x}, Z {nb.z}
                </strong>{' '}
                del Nether.
              </>
            )}
          </span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--out" aria-hidden="true">
            3
          </span>
          <span className="tools-step-text">
            {arrival ? (
              <>
                Al cruzarlo sales por <YourPortal portal={arrival} where="de la superficie" />, {blocksAway(Math.round(distance(arrival, to)))} de {toName}.
              </>
            ) : (
              <>
                Al cruzarlo sales cerca de{' '}
                <strong>
                  X {out.x}, Z {out.z}
                </strong>{' '}
                de la superficie, {blocksAway(plan.arrivalOffset)} de {toName}.
              </>
            )}
          </span>
        </li>
      </ol>

      {warnings.length > 0 ? (
        <div className="tools-warn" role="note">
          <WarnIcon />
          <ul className="tools-warn-list">
            {warnings}
            <li>Deja los portales separados para que no se mezclen.</li>
          </ul>
        </div>
      ) : (
        !arrival && (
          <div className="tools-warn" role="note">
            <WarnIcon />
            <span>
              Si ya hay otro portal cerca del punto de salida, el juego puede mandarte a ese. Deja los portales separados para que no se mezclen.
            </span>
          </div>
        )
      )}
    </>
  );
}
