// Panel de "Marcar varias": cuántas estructuras llevas, de qué tipo son y los estados para ponerles a
// todas de una vez. Qué se elige y qué cambia lo dice ui/src/map/pick-tool.mjs; el recuadro del mapa
// es ui/src/map/PickBox.jsx. Lo conecta PickTool.jsx; sus estilos, en pick.css.

import { useId, useState } from 'react';
import { PinImage, StatusBadge } from '../../map/PinImage.jsx';
import { Icon, StructureIcon } from '../../map/icons.jsx';
import { pickNoteText, pickStatuses } from '../../map/pick-tool.mjs';
import { formatNumber, perLanguage, t, tn } from '../../../../core/i18n/index.mjs';
import { rescueFocus } from './rescue-focus.js';
import ToolPanelHead from './ToolPanelHead.jsx';

/** Tipos que se ofrecen de entrada; los demás, con "Ver más". */
const OFFERS = 6;

/** El botón que se tocó desaparece: el foco va al título del panel. */
const andRescue = (fn) => () => {
  fn();
  setTimeout(rescueFocus, 0);
};

// --- Sin nada elegido: el dibujo ---------------------------------------------------------------

/** Los pines del dibujo, en pixeles. `box`: queda dentro del recuadro, y en qué orden. */
const SCENE = [
  { type: 'pillager_outpost', x: 26, y: 100 },
  { type: 'village', x: 80, y: 44, box: 1 },
  { type: 'igloo', x: 126, y: 86, box: 2 },
  { type: 'village', x: 172, y: 42, box: 3 },
  { type: 'shipwreck', x: 234, y: 74 },
];

/** Un pin del dibujo: suelto y, encima, el mismo ya elegido. */
function ScenePin({ type, x, y, box }) {
  const look = { type, status: 'unchecked' };
  return (
    <span className="pick-scene-pin" data-box={box} style={{ left: x, top: y }}>
      <PinImage look={look} />
      {box && <PinImage look={{ ...look, picked: 'all' }} />}
    </span>
  );
}

function PickGuide({ touch }) {
  const steps = touch
    ? [
        { id: 'one', keys: [t('Toca||gesto')], text: t('Una||elegir') },
        { id: 'box', keys: [t('Elegir||arrastrar'), t('Arrastra')], text: t('Varias, con un recuadro') },
      ]
    : [
        { id: 'one', keys: [t('Clic')], text: t('Una||elegir') },
        { id: 'box', keys: [t('Mayús'), t('Arrastra')], text: t('Varias, con un recuadro') },
        { id: 'all', keys: [t('Ctrl'), 'A'], text: t('Todas las que se ven') },
      ];
  return (
    <div className="pick-guide">
      <div className="pick-scene" aria-hidden="true">
        <div className="pick-scene-map">
          {SCENE.map((p) => (
            <ScenePin key={p.x} {...p} />
          ))}
          <span className="pick-scene-box" />
          <span className="pick-scene-pointer" data-touch={touch || undefined} />
        </div>
      </div>
      <ul className="pick-steps">
        {steps.map((s) => (
          <li key={s.id}>
            <span className="pick-keys">
              {s.keys.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </span>
            {s.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

// --- Lo que llevas -----------------------------------------------------------------------------

function Total({ result }) {
  const n = result.items.length;
  return (
    <div className="pick-total">
      <div className="pick-total-line" aria-live="polite" aria-atomic="true">
        <strong key={n}>{formatNumber(n)}</strong>
        <span>{tn(n, 'estructura elegida', 'estructuras elegidas')}</span>
      </div>
      <ul className="pick-now" aria-label={t('Cómo están ahora')}>
        {result.statuses.map((s) => (
          <li key={s.key}>
            <StatusBadge status={s.key} size={13} />
            <strong>{formatNumber(s.count)}</strong> {s.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Las de un tipo, en una casilla como las del inventario: tocarla las suelta o las agrega. */
function Slot({ type, label, count, picked, name, onClick }) {
  return (
    <li>
      <button type="button" className="pick-slot" data-picked={picked || undefined} aria-label={name} title={name} onClick={onClick}>
        <span className="pick-slot-face">
          <StructureIcon type={type} size={32} />
          <span className="pick-slot-count">{picked ? formatNumber(count) : `+${formatNumber(count)}`}</span>
          {picked && (
            <span className="pick-slot-drop">
              <Icon name="close" size={11} />
            </span>
          )}
        </span>
        <span className="pick-slot-label">{label}</span>
      </button>
    </li>
  );
}

/** Las que tienes elegidas en otra dimensión. */
const ELSEWHERE = perLanguage(() => ({
  overworld: (n) => tn(n, 'Tienes {n} elegida en la superficie', 'Tienes {n} elegidas en la superficie', { n: formatNumber(n) }),
  nether: (n) => tn(n, 'Tienes {n} elegida en el Nether', 'Tienes {n} elegidas en el Nether', { n: formatNumber(n) }),
  end: (n) => tn(n, 'Tienes {n} elegida en el End', 'Tienes {n} elegidas en el End', { n: formatNumber(n) }),
}));

/** Lo que hay que saber de la elección, cada cosa con lo que se puede hacer. */
function Notes({ tool, result, sight, onRestore, onShowUnseen, onDropUnseen, onDim }) {
  const said = pickNoteText(tool);
  const { away, far, off, unseen } = sight;
  return (
    <>
      <div role="status" className="pick-said">
        {said && (
          <p className="pick-note" data-kind={tool.note.kind}>
            <span>{said}</span>
            {tool.past && (
              <button type="button" className="map-btn-ghost" onClick={andRescue(onRestore)}>
                {t('Volver a elegirlas')}
              </button>
            )}
          </p>
        )}
      </div>
      {unseen.length > 0 && (
        <div className="pick-note">
          <span>
            {[
              away && tn(away, '{n} está fuera de la vista.', '{n} están fuera de la vista.', { n: formatNumber(away) }),
              far && tn(far, '{n} solo se ve más de cerca.', '{n} solo se ven más de cerca.', { n: formatNumber(far) }),
              off && tn(off, '{n} no se ve por tus filtros.', '{n} no se ven por tus filtros.', { n: formatNumber(off) }),
              tn(unseen.length, 'También va a cambiar.', 'También van a cambiar.'),
            ]
              .filter(Boolean)
              .join(' ')}
          </span>
          <span className="pick-note-actions">
            {away + far > 0 && (
              <button type="button" className="map-btn-ghost" onClick={onShowUnseen}>
                {t('Ver todas')}
              </button>
            )}
            <button type="button" className="map-btn-ghost" onClick={andRescue(onDropUnseen)}>
              {tn(unseen.length, 'Soltarla', 'Soltarlas')}
            </button>
          </span>
        </div>
      )}
      {result.elsewhere.map((e) => (
        <p key={e.dim} className="pick-note">
          <span>{ELSEWHERE()[e.dim](e.count)}</span>
          <button type="button" className="map-btn-ghost" onClick={() => onDim(e.dim)}>
            {t('Ir ahí')}
          </button>
        </p>
      ))}
    </>
  );
}

/** De lo que se ve, lo que se puede agregar de una vez. */
function Offers({ some, offers, count, unchecked, onAll, onUnchecked, onInvert, onType }) {
  const titleId = useId();
  const [all, setAll] = useState(false);
  const shown = all ? offers : offers.slice(0, OFFERS);
  return (
    <section className="pick-section" aria-labelledby={titleId}>
      <div className="pick-section-head">
        <h3 id={titleId} className="map-label">
          {t('A la vista en el mapa')}
        </h3>
        {some && count > 0 && (
          <button type="button" className="map-btn-ghost" title={t('Elige las que no estaban y suelta las demás')} onClick={onInvert}>
            {t('Invertir')}
          </button>
        )}
      </div>
      {count === 0 ? (
        <p className="map-tool-note">{t('Aquí no se ve ninguna estructura. Mueve el mapa, aléjate o cambia los filtros.')}</p>
      ) : (
        <>
          <div className="pick-quick">
            <button type="button" className="map-btn-secondary" disabled={!offers.length} onClick={onAll}>
              {t('Todas')} <strong>{formatNumber(count)}</strong>
            </button>
            <button type="button" className="map-btn-secondary" disabled={!unchecked} title={t('Elige solo las que no has revisado y suelta las demás')} onClick={onUnchecked}>
              {t('Sin revisar')} <strong>{formatNumber(unchecked)}</strong>
            </button>
          </div>
          {shown.length > 0 && (
            <ul className="pick-slots">
              {shown.map((r) => (
                <Slot key={r.type} {...r} name={t('Elegir {n} de «{type}»', { n: formatNumber(r.count), type: r.label })} onClick={() => onType(r.type)} />
              ))}
            </ul>
          )}
          {offers.length > shown.length && (
            <button type="button" className="map-btn-ghost pick-more" onClick={() => setAll(true)}>
              {t('Ver más ({count})', { count: formatNumber(offers.length - shown.length) })}
            </button>
          )}
        </>
      )}
    </section>
  );
}

/** Los estados, siempre a la vista al deslizar el panel. */
function StatusButtons({ items, ready, onMark }) {
  const titleId = useId();
  const n = items.length;
  return (
    <div className="pick-mark" role="group" aria-labelledby={titleId}>
      <span id={titleId} className="map-label">
        {tn(n, 'Marcarla como', 'Marcar las {n} como', { n: formatNumber(n) })}
      </span>
      <div className="pick-mark-row">
        {pickStatuses(items).map((s) => (
          <button key={s.key} type="button" className="pick-mark-btn" data-status={s.key} disabled={!ready || !s.change} onClick={andRescue(() => onMark(s.key))}>
            <StatusBadge status={s.key} size={26} cell={2} />
            <span className="pick-mark-label">{s.label}</span>
            {s.change < n && <small>{s.change ? tn(s.change, 'cambia {n}', 'cambian {n}', { n: formatNumber(s.change) }) : t('sin cambios')}</small>}
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * @param {{
 *   tool: import('../../map/pick-tool.mjs').PickTool,
 *   result: import('../../map/pick-tool.mjs').PickResult,
 *   seen: { count: number, unchecked: number, offers: { type: string, label: string, count: number }[] },
 *   sight: ReturnType<typeof import('../../map/pick-tool.mjs').pickSight>,
 *   touch: boolean,
 *   ready: boolean,
 *   onAll: () => void,
 *   onUnchecked: () => void,
 *   onInvert: () => void,
 *   onAddType: (type: string) => void,
 *   onDropType: (type: string) => void,
 *   onClear: () => void,
 *   onRestore: () => void,
 *   onShowUnseen: () => void,
 *   onDropUnseen: () => void,
 *   onDim: (dim: string) => void,
 *   onMark: (status: string) => void,
 *   onRoute: () => void,
 *   onCopy: () => void,
 *   onClose: () => void,
 * }} props
 *   seen: lo que se ve ahora y pasa los filtros. sight: cuáles de las elegidas no se ven, y por qué. ready: ya
 *   se leyeron las marcas.
 */
export default function PickToolPanel({ tool, result, seen, sight, touch, ready, onAll, onUnchecked, onInvert, onAddType, onDropType, onClear, onRestore, onShowUnseen, onDropUnseen, onDim, onMark, onRoute, onCopy, onClose }) {
  const some = result.items.length > 0;
  const typesId = useId();
  return (
    <aside className="map-panel map-tool-panel" aria-label={t('Marcar varias')}>
      <ToolPanelHead tool="pick" onClose={onClose}>
        {!some && t('Elige estructuras en el mapa y márcalas todas de una vez.')}
      </ToolPanelHead>

      {some ? <Total result={result} /> : <PickGuide touch={touch} />}
      <Notes tool={tool} result={result} sight={sight} onRestore={onRestore} onShowUnseen={onShowUnseen} onDropUnseen={onDropUnseen} onDim={onDim} />

      {some && (
        <section className="pick-section" aria-labelledby={typesId}>
          <div className="pick-section-head">
            <h3 id={typesId} className="map-label">
              {t('Elegidas por tipo')}
            </h3>
            <button type="button" className="map-btn-ghost" onClick={andRescue(onClear)}>
              {t('Soltar todas')}
            </button>
          </div>
          <ul className="pick-slots">
            {result.types.map((r) => (
              <Slot key={r.type} {...r} picked name={t('Soltar {n} de «{type}»', { n: formatNumber(r.count), type: r.label })} onClick={andRescue(() => onDropType(r.type))} />
            ))}
          </ul>
        </section>
      )}

      <Offers some={some} {...seen} onAll={onAll} onUnchecked={onUnchecked} onInvert={onInvert} onType={onAddType} />

      {some && (
        <div className="map-btn-row">
          <button type="button" className="map-btn-secondary" onClick={onRoute}>
            <Icon name="route" size={18} />
            {t('Agregar a la ruta')}
          </button>
          <button type="button" className="map-btn-secondary" onClick={onCopy}>
            <Icon name="copy" size={18} />
            {t('Copiar coordenadas')}
          </button>
        </div>
      )}
      {some && <StatusButtons items={result.items} ready={ready} onMark={onMark} />}
    </aside>
  );
}
