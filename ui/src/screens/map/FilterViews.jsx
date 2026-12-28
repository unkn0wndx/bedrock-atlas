// Las vistas guardadas en la pantalla (use-filter-views.js, ADR 0040):
// - ViewSwitch: junto al botón «Filtros», dice cuál está puesta y las cambia sin abrir el panel.
// - ViewStrip: arriba del panel, una ficha por vista con un mosaico de lo que muestra. Es una barra de
//   botones: una sola parada de Tab, y adentro se pasa con las flechas.
// - ViewChanged: si la que está puesta cambió, qué hacer con el cambio.
// - ViewNameDialog: el nombre, al guardar una o al cambiárselo.
// Estilos en filter-views.css.

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { calmBehavior } from '../../components/calm-scroll.js';
import Modal, { useRequestClose } from '../../components/Modal.jsx';
import { useMenu } from '../../components/use-menu.js';
import { VIEW_NAME_MAX, mosaicTypes, viewServes, viewSummary } from '../../map/filter-views.mjs';
import { Icon, MarkerShape, PixelIcon, StructureIcon } from '../../map/icons.jsx';
import { isStatusFiltered } from '../../map/marks.mjs';
import { PinImage, StatusBadge } from '../../map/PinImage.jsx';
import { gridUrl } from '../../map/pixel-art.mjs';
import { LAYER_PIXEL_ICONS } from '../../map/pixel-icons.mjs';
import { STATUS_INFO } from '../../map/structure-types.mjs';
import { limitHint } from '../../map/text-limits.mjs';
import { sceneryGrid } from '../../map/view-scenery.mjs';
import { t } from '../../../../core/i18n/index.mjs';
import './filter-views.css';

/**
 * @typedef {import('../../map/filter-views.mjs').FilterView} FilterView
 * @typedef {ReturnType<typeof import('./use-filter-views.js').useFilterViews>} Views
 * @typedef {{ dim: 'overworld'|'nether'|'end', types: string[], settings: object|null }} Here
 *   La dimensión que se ve y sus tipos: el mosaico y la cuenta son de aquí.
 */

/** ¿Se ven los chunks de slimes de esta vista aquí? Fuera de la superficie no hay. */
const showsSlimes = (view, here) => view.slimes && here.dim === 'overworld';

/** Casillas del paisaje; cada una mide 4 px (filter-views.css). */
const LAND = [27, 14];

/** El mosaico grande: los pines que muestra, sobre un pedacito de mapa. */
function ViewPicture({ view, here }) {
  const slimes = showsSlimes(view, here);
  const types = mosaicTypes(view, here.types, here.settings, slimes ? 2 : 3);
  const land = sceneryGrid({ id: view.id, dim: here.dim, grid: Boolean(view.layers.grid), slimes: view.slimes }, ...LAND);
  const statuses = isStatusFiltered(new Set(view.hidden)) ? STATUS_INFO().filter((s) => !view.hidden.includes(s.key)) : [];
  return (
    <span className="map-view-pic" aria-hidden="true">
      <img className="pixel-image" src={gridUrl(land)} alt="" draggable={false} />
      <span className="map-view-pins">
        {slimes && <PixelIcon rows={LAYER_PIXEL_ICONS.slime_chunks} size={32} />}
        {types.map((type) => (
          <PinImage key={type} look={{ type, status: 'unchecked' }} size={32} />
        ))}
        {here.types.length > 0 && !types.length && !slimes && (view.layers.markers === false ? <Icon name="eye_off" size={22} color="#fff" /> : <MarkerShape />)}
      </span>
      {statuses.length > 0 && (
        <span className="map-view-statuses">
          {statuses.slice(0, 3).map((s) => (
            <StatusBadge key={s.key} status={s.key} />
          ))}
        </span>
      )}
    </span>
  );
}

/** El mosaico chico, de dos por dos. */
function ViewTile({ view, here }) {
  const slimes = showsSlimes(view, here);
  const types = mosaicTypes(view, here.types, here.settings, slimes ? 3 : 4);
  const count = types.length + (slimes ? 1 : 0);
  const size = count === 1 ? 32 : 16;
  return (
    <span className="map-view-tile" data-count={count} aria-hidden="true">
      {slimes && (
        <span>
          <PixelIcon rows={LAYER_PIXEL_ICONS.slime_chunks} size={size} />
        </span>
      )}
      {types.map((type) => (
        <span key={type}>
          <StructureIcon type={type} size={size} />
        </span>
      ))}
      {!count && here.types.length > 0 && <Icon name="eye_off" size={16} />}
    </span>
  );
}

// --- Junto al botón Filtros -------------------------------------------------------------------

/** @param {{ views: Views, here: Here, onNew: () => void }} props */
export function ViewSwitch({ views, here, onNew }) {
  const { open, close, buttonProps, menuProps } = useMenu({ align: 'start' });
  const { view, changed, own, all } = views;
  const pick = (v) => {
    close();
    views.apply(v);
  };
  const row = (v) => {
    const on = v.id === view?.id;
    return (
      <button key={v.id} type="button" role="menuitemradio" aria-checked={on} tabIndex={-1} title={v.hint} data-off={viewServes(v, here.dim) ? undefined : 'true'} onClick={() => pick(v)}>
        <ViewTile view={v} here={here} />
        <span className="map-view-text">
          <span className="map-view-name">{v.name}</span>
          <span className="map-view-meta" data-changed={(on && changed) || undefined}>
            {on && changed ? t('Cambió: tócala para dejarla como estaba') : viewSummary(v, here)}
          </span>
        </span>
        {on && !changed && <Icon name="check" size={16} color="var(--accent)" />}
      </button>
    );
  };
  return (
    <>
      <button type="button" className="map-view-switch" title={t('Cambiar de vista')} data-spot="filter-views" {...buttonProps}>
        {view && (
          <>
            <ViewTile view={view} here={here} />
            <span className="map-sr-only">{t('Vista:')} </span>
          </>
        )}
        <span className="map-view-switch-name">{view?.name ?? t('Vistas')}</span>
        {changed && <span className="map-view-tag">{t('Cambió||vista')}</span>}
        <Icon name="down" size={14} />
      </button>
      {open &&
        createPortal(
          <div aria-label={t('Cambiar de vista')} className="menu map-views-menu" data-map-overlay {...menuProps}>
            <div className="map-views-menu-list">
              {own.length > 0 && (
                <div role="group" aria-label={t('Tus vistas')}>
                  <p aria-hidden="true">{t('Tus vistas')}</p>
                  {own.map(row)}
                </div>
              )}
              <div role="group" aria-label={t('De la app')}>
                {own.length > 0 && <p aria-hidden="true">{t('De la app')}</p>}
                {all.filter((v) => v.builtIn).map(row)}
              </div>
            </div>
            {changed && !view.builtIn && (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  close();
                  views.update(view);
                }}
              >
                <Icon name="check" size={18} />
                {t('Actualizar «{name}»', { name: view.name })}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close();
                onNew();
              }}
            >
              <Icon name="plus" size={18} />
              {t('Guardar esta vista')}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

// --- Arriba del panel ---------------------------------------------------------------------------

/** Lo que se le puede hacer a una de las tuyas. */
function CardMenu({ view, at, count, stop, onRename, onMove, onRemove }) {
  const { open, close, buttonProps, menuProps } = useMenu();
  const label = t('Más opciones de {name}', { name: view.name });
  const items = [
    { id: 'rename', icon: 'edit', label: t('Cambiar el nombre'), run: onRename },
    ...(at > 0 ? [{ id: 'before', icon: 'back', label: t('Mover antes'), run: () => onMove(-1) }] : []),
    ...(at < count - 1 ? [{ id: 'after', icon: 'next', label: t('Mover después'), run: () => onMove(1) }] : []),
    { id: 'remove', icon: 'trash', label: t('Borrar'), run: onRemove, danger: true },
  ];
  return (
    <>
      <button type="button" className="map-view-more" aria-label={label} title={label} {...stop} {...buttonProps}>
        <span>
          <Icon name="more" size={14} />
        </span>
      </button>
      {open &&
        createPortal(
          <div aria-label={label} className="menu" data-map-overlay data-filter-part {...menuProps}>
            {items.map((it) => (
              <button
                key={it.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                data-danger={it.danger || undefined}
                onClick={() => {
                  close();
                  it.run();
                }}
              >
                <Icon name={it.icon} size={18} />
                {it.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** @param {{ views: Views, here: Here, onNew: () => void, onRename: (view: FilterView) => void }} props */
export function ViewStrip({ views, here, onNew, onRename }) {
  const { view, changed, own, all } = views;
  const stripRef = useRef(null);
  const [said, setSaid] = useState('');
  // Una sola parada de Tab: la última que se usó o, si ya no está, la vista puesta.
  const [last, setLast] = useState(null);
  const stops = ['new', ...all.flatMap((v) => (v.builtIn ? [v.id] : [v.id, `${v.id}/more`]))];
  const tabStop = stops.includes(last) ? last : (view?.id ?? 'new');
  const stop = (key) => ({ 'data-stop': key, tabIndex: key === tabStop ? 0 : -1, onFocus: () => setLast(key) });

  const focusStop = (key) => stripRef.current?.querySelector(`[data-stop="${key}"]`)?.focus();
  /** A dónde va el foco cuando se quita o se mueve la ficha que lo tenía. */
  const focusNext = useRef(null);
  useLayoutEffect(() => {
    if (!focusNext.current) return;
    focusStop(focusNext.current);
    focusNext.current = null;
  });

  // La puesta queda a la vista: al abrir, sin moverse; al cambiar, se desliza hasta ella.
  const shownRef = useRef(false);
  useEffect(() => {
    const strip = stripRef.current;
    const card = strip?.querySelector('[data-on]');
    if (card) {
      const room = strip.clientWidth - card.offsetWidth;
      strip.scrollTo({ left: card.offsetLeft - Math.max(0, room / 2), behavior: shownRef.current ? calmBehavior() : 'auto' });
    }
    shownRef.current = true;
  }, [view?.id]);

  function onKeyDown(e) {
    const i = stops.indexOf(e.target.closest('[data-stop]')?.dataset.stop);
    if (i < 0) return;
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: stops.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    e.stopPropagation(); // las flechas no mueven el mapa
    if (stops[to]) focusStop(stops[to]);
  }

  function move(v, at, step) {
    views.move(v.id, step);
    focusNext.current = `${v.id}/more`;
    setSaid(t('«{name}» quedó en el lugar {n} de {total}', { name: v.name, n: at + step + 1, total: own.length }));
  }

  return (
    <div className="map-views" role="toolbar" aria-label={t('Vistas guardadas')} ref={stripRef} onKeyDown={onKeyDown}>
      <button type="button" className="map-view-new" {...stop('new')} onClick={onNew}>
        <Icon name="plus" size={20} />
        <span>{t('Guardar esta vista')}</span>
      </button>
      {all.map((v, i) => {
        const on = v.id === view?.id;
        return (
          <div key={v.id} className="map-view" data-own={v.builtIn ? undefined : 'true'} data-on={on || undefined} data-changed={(on && changed) || undefined} data-off={viewServes(v, here.dim) ? undefined : 'true'}>
            <button type="button" className="map-view-pick" aria-pressed={on} title={v.hint ?? v.name} {...stop(v.id)} onClick={() => views.apply(v)}>
              <ViewPicture view={v} here={here} />
              {on && (
                <span className="map-view-check" aria-hidden="true">
                  <Icon name={changed ? 'edit' : 'check'} size={14} />
                </span>
              )}
              <span className="map-view-text">
                <span className="map-view-name">{v.name}</span>
                <span className="map-view-meta">{on && changed ? t('Cambió||vista') : viewSummary(v, here)}</span>
              </span>
            </button>
            {!v.builtIn && (
              <CardMenu
                view={v}
                at={i}
                count={own.length}
                stop={stop(`${v.id}/more`)}
                onRename={() => onRename(v)}
                onMove={(step) => move(v, i, step)}
                onRemove={() => {
                  views.remove(v);
                  focusNext.current = all[i + 1]?.id ?? 'new';
                }}
              />
            )}
          </div>
        );
      })}
      <span className="map-sr-only" role="status">
        {said}
      </span>
    </div>
  );
}

/**
 * Sale pegado abajo del panel cuando la vista puesta cambió: arriba, empujaría los botones que se
 * están tocando.
 * @param {{ views: Views, onNew: () => void, onDone: () => void }} props
 *   onDone: ya no hay nada que decidir, y el botón que se tocó desaparece
 */
export function ViewChanged({ views, onNew, onDone }) {
  const { view, changed } = views;
  const text = changed ? t('Cambiaste la vista «{name}».', { name: view.name }) : '';
  const then = (action) => () => {
    action(view);
    onDone();
  };
  return (
    <>
      <span className="map-sr-only" role="status">
        {text}
      </span>
      {changed && (
        <div className="map-view-changed">
          <span>{text}</span>
          {!view.builtIn && (
            <button type="button" className="map-btn-primary" onClick={then(views.update)}>
              {t('Actualizar')}
            </button>
          )}
          <button type="button" className={view.builtIn ? 'map-btn-primary' : 'map-btn-ghost'} onClick={onNew}>
            {t('Guardar como nueva')}
          </button>
          {view.builtIn && (
            <button type="button" className="map-btn-ghost" onClick={then(views.apply)}>
              {t('Dejarla como estaba')}
            </button>
          )}
        </div>
      )}
    </>
  );
}

// --- El nombre ------------------------------------------------------------------------------------

function CancelButton() {
  const requestClose = useRequestClose();
  return (
    <button type="button" className="btn btn-outline" onClick={requestClose}>
      {t('Cancelar')}
    </button>
  );
}

/**
 * @param {{ views: Views, here: Here, view: FilterView|null, onClose: () => void }} props
 *   view: a la que se le cambia el nombre; null, una nueva con lo que se ve
 */
export function ViewNameDialog({ views, here, view, onClose }) {
  const id = useId();
  const [name, setName] = useState(view?.name ?? '');
  const [problem, setProblem] = useState(/** @type {string|null} */ (null));
  const [shown] = useState(() => view ?? views.preview());

  function submit(e) {
    e.preventDefault();
    const wrong = views.problem(name, view?.id);
    setProblem(wrong);
    if (wrong) {
      document.getElementById(id)?.focus();
      return;
    }
    if (view) views.rename(view.id, name);
    else views.create(name);
    onClose();
  }

  return createPortal(
    <div data-map-overlay data-filter-part>
      <Modal
        open
        onClose={onClose}
        title={view ? t('Cambiar el nombre') : t('Guardar esta vista')}
        lead={view ? undefined : t('Guarda qué estructuras, estados y capas se ven, el estilo del mapa y el bioma resaltado. El lugar y el acercamiento, no.')}
        showClose
        initialFocus="input"
      >
        <form className="modal-form" onSubmit={submit} noValidate>
          <div className="map-view-naming">
            <ViewPicture view={shown} here={here} />
            <div className="field">
              <label className="field-label" htmlFor={id}>
                {t('Nombre')}
              </label>
              <input
                id={id}
                className="input"
                value={name}
                maxLength={VIEW_NAME_MAX}
                placeholder={t('Por ejemplo: Solo aldeas')}
                autoComplete="off"
                aria-invalid={problem ? true : undefined}
                aria-describedby={`${id}-help`}
                onChange={(e) => {
                  setName(e.target.value);
                  setProblem(null);
                }}
              />
              <p id={`${id}-help`} className={problem ? 'field-error' : 'field-help'} role={problem ? 'alert' : undefined}>
                {problem ?? limitHint(name.length, VIEW_NAME_MAX) ?? viewSummary(shown, here)}
              </p>
            </div>
          </div>
          <div className="modal-actions">
            <CancelButton />
            <button type="submit" className="btn btn-primary">
              {t('Guardar')}
            </button>
          </div>
        </form>
      </Modal>
    </div>,
    document.body,
  );
}
