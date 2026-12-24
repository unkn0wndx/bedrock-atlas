// Resultado del atajo por el Nether: ShortcutStats son los bloques y el tiempo por cada
// camino; ShortcutSteps, los tres pasos con las coordenadas de cada portal y los avisos. Los
// portales que ya tienes salen por su nombre: ya no hay que construirlos. Los usa el panel
// del mapa (NetherToolPanel.jsx). Estilos en tools.css.

import { formatNumber, listAnd, t } from '../../../../core/i18n/index.mjs';
import { distance } from '../../../../core/tools/index.mjs';
import { tRich, tnRich } from '../../components/rich-text.js';
import { nameOf } from '../../map/portals-tool.mjs';
import { blocksAway, formatWalk, markerName, toward } from '../../map/tool-text.js';

function WarnIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" strokeWidth="2" aria-hidden="true">
      <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />
    </svg>
  );
}

/** Más lejos que esto del lugar ideal, se dice a cuánto está. */
const NEAR_ENOUGH = 3;

/** Un nombre que ya empieza con "Portal" no necesita que se diga otra vez. */
const saysPortal = (name) => /^porta(l|il)\b/i.test(name); // también "portail", en francés

/** "tu portal Base", o "tu Portal de Aldea" si el nombre ya dice qué es. */
function PortalName({ portal }) {
  const name = markerName(portal);
  return saysPortal(name) ? tRich('tu <b>{name}</b>', { name }) : tRich('tu portal <b>{name}</b>', { name });
}

/** Lo mismo al empezar una frase. */
function PortalNameFirst({ portal }) {
  const name = markerName(portal);
  return saysPortal(name) ? tRich('Tu <b>{name}</b>', { name }) : tRich('Tu portal <b>{name}</b>', { name });
}

/** Una cantidad de bloques con el número en grande. */
const bigBlocks = (n) => tnRich(n, '<b>{n}</b> bloque', '<b>{n}</b> bloques', { n: formatNumber(n) });

/** @param {{ plan: import('../../../../core/tools/nether.mjs').NetherShortcut }} props */
export function ShortcutStats({ plan }) {
  return (
    <dl className="tools-stats">
      <div className="tools-stat">
        <dt>{t('Por la superficie')}</dt>
        <dd>
          {bigBlocks(plan.overworldDistance)}
          <span>{formatWalk(plan.walkSeconds.overworld)}</span>
        </dd>
      </div>
      <div className="tools-stat tools-stat--nether">
        <dt>{t('Por el Nether')}</dt>
        <dd>
          {bigBlocks(plan.netherDistance)}
          <span>{formatWalk(plan.walkSeconds.nether)}</span>
        </dd>
      </div>
      <div className="tools-stat tools-stat--saved">
        <dt>{t('Te ahorras')}</dt>
        <dd>{bigBlocks(plan.saved)}</dd>
      </div>
    </dl>
  );
}

/** Paso 1: por dónde entras y dónde apareces en el Nether. */
function enterText({ origin, entry }, from, na, fromName) {
  const enter = origin
    ? tRich('Entra al Nether por {portal}, en <b>X {x}, Z {z}</b> de la superficie.', { portal: <PortalName portal={origin} />, x: origin.x, z: origin.z })
    : fromName
      ? tRich('Entra al Nether desde un portal en {place}, en <b>X {x}, Z {z}</b> de la superficie.', { place: fromName, x: from.x, z: from.z })
      : tRich('Entra al Nether desde un portal en ese punto, en <b>X {x}, Z {z}</b> de la superficie.', { x: from.x, z: from.z });
  const appear = entry
    ? tRich('Sales por {portal}, en <b>X {x}, Z {z}</b> del Nether.', { portal: <PortalName portal={entry} />, x: entry.x, z: entry.z })
    : tRich('Sales cerca de <b>X {x}, Z {z}</b> del Nether.', { x: na.x, z: na.z });
  return (
    <>
      {enter} {appear}
    </>
  );
}

/** Paso 2: hacia dónde caminar en el Nether, y el portal que está ahí o que hay que construir. */
function walkText({ exit }, plan) {
  const { netherDistance: n, netherTo: nb } = plan;
  const way = plan.direction && toward(plan.direction);
  if (!exit) {
    return way
      ? tnRich(n, 'Camina {n} bloque {toward} y construye un portal en <b>X {x}, Z {z}</b> del Nether.', 'Camina {n} bloques {toward} y construye un portal en <b>X {x}, Z {z}</b> del Nether.', { toward: way, x: nb.x, z: nb.z })
      : tRich('Ahí mismo construye un portal, en <b>X {x}, Z {z}</b> del Nether.', { x: nb.x, z: nb.z });
  }
  const at = { portal: <PortalName portal={exit} />, x: exit.x, z: exit.z };
  return (
    <>
      {way
        ? tnRich(n, 'Camina {n} bloque {toward} hasta {portal}, en <b>X {x}, Z {z}</b> del Nether.', 'Camina {n} bloques {toward} hasta {portal}, en <b>X {x}, Z {z}</b> del Nether.', { toward: way, ...at })
        : tRich('Ahí mismo está {portal}, en <b>X {x}, Z {z}</b> del Nether.', at)}
      {exit.distance > NEAR_ENOUGH && <> {t('Está {distance} del lugar ideal.', { distance: blocksAway(exit.distance) })}</>}
    </>
  );
}

/** Paso 3: dónde sales en la superficie y qué tan lejos queda de tu destino. */
function arriveText({ arrival }, plan, to, toName) {
  if (arrival) {
    const at = { portal: <PortalName portal={arrival} />, x: arrival.x, z: arrival.z, distance: blocksAway(Math.round(distance(arrival, to))) };
    return toName
      ? tRich('Al cruzarlo sales por {portal}, en <b>X {x}, Z {z}</b> de la superficie, {distance} de {place}.', { ...at, place: toName })
      : tRich('Al cruzarlo sales por {portal}, en <b>X {x}, Z {z}</b> de la superficie, {distance} de ese punto.', at);
  }
  const at = { x: plan.arrival.x, z: plan.arrival.z, distance: blocksAway(plan.arrivalOffset) };
  return toName
    ? tRich('Al cruzarlo sales cerca de <b>X {x}, Z {z}</b> de la superficie, {distance} de {place}.', { ...at, place: toName })
    : tRich('Al cruzarlo sales cerca de <b>X {x}, Z {z}</b> de la superficie, {distance} de ese punto.', at);
}

/**
 * @param {{
 *   plan: import('../../../../core/tools/nether.mjs').NetherShortcut,
 *   matches?: ReturnType<typeof import('../../map/nether-tool.mjs').matchPortals>,
 *   crossed?: { name?: string|null }[],
 *   from: { x: number, z: number },
 *   to: { x: number, z: number },
 *   fromName: string|null,
 *   toName: string|null,
 * }} props
 *   crossed: los tuyos que quedarían cruzados. fromName y toName: null si es un punto suelto.
 */
export function ShortcutSteps({ plan, matches = {}, crossed = [], from, to, fromName, toName }) {
  const { exit, arrival } = matches;

  const warnings = [];
  const nearArrival = plan.nearbyPortals.arrival[0];
  if (nearArrival) {
    warnings.push(
      <li key="arrival">
        {tRich('{portal} está {distance} de donde sales: el juego puede mandarte a ese en lugar de crear uno nuevo.', { portal: <PortalNameFirst portal={nearArrival} />, distance: blocksAway(nearArrival.distance) })}
      </li>,
    );
  }
  const nearTarget = plan.nearbyPortals.netherTarget[0];
  if (nearTarget) {
    const near = { portal: <PortalName portal={nearTarget} />, distance: blocksAway(nearTarget.distance) };
    warnings.push(
      <li key="nether">
        {exit
          ? tRich('En el Nether, {portal} está {distance} de ese. Los dos se pueden mezclar.', near)
          : tRich('En el Nether, {portal} está {distance} de donde construirías el nuevo. Puede que te sirva ese, o que los dos se mezclen.', near)}
      </li>,
    );
  }

  if (crossed.length) {
    warnings.push(
      <li key="crossed">
        {tnRich(crossed.length, '<b>{list}</b> puede quedar cruzado: al volver saldrías por otro portal. Cuando los marques, míralos en «Revisar mis portales».', '<b>{list}</b> pueden quedar cruzados: al volver saldrías por otro portal. Cuando los marques, míralos en «Revisar mis portales».', { list: listAnd(crossed.map(nameOf)) })}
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
          <span className="tools-step-text">{enterText(matches, from, plan.netherFrom, fromName)}</span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--nether" aria-hidden="true">
            2
          </span>
          <span className="tools-step-text">{walkText(matches, plan)}</span>
        </li>
        <li className="tools-step">
          <span className="tools-step-num tools-step-num--out" aria-hidden="true">
            3
          </span>
          <span className="tools-step-text">{arriveText(matches, plan, to, toName)}</span>
        </li>
      </ol>

      {warnings.length > 0 ? (
        <div className="tools-warn" role="note">
          <WarnIcon />
          <ul className="tools-warn-list">
            {warnings}
            <li>{t('Deja los portales separados para que no se mezclen.')}</li>
          </ul>
        </div>
      ) : (
        !arrival && (
          <div className="tools-warn" role="note">
            <WarnIcon />
            <span>
              {t('Si ya hay otro portal cerca del punto de salida, el juego puede mandarte a ese. Deja los portales separados para que no se mezclen.')}
            </span>
          </div>
        )
      )}
    </>
  );
}
