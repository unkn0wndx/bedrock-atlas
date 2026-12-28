// Las vistas guardadas del mapa (ui/src/map/filter-views.mjs, ADR 0040): cuál está puesta, si cambió, y
// lo que se hace con ellas. Se quedan en este equipo (localStorage) y son las mismas en todos los mundos.
//
// Poner una cambia todo en un solo paso: lo que vive en el equipo (tipos, estados, capas, bioma) y,
// en una sola llamada, los ajustes (slimes, relieve, mapa real). Lo que se ve cambia de inmediato; si
// los ajustes no se pudieron guardar, regresan y sale el mismo aviso que al cambiarlos en Filtros.

import { useEffect, useState } from 'react';
import { atlas } from '../../api/atlas.js';
import {
  FILTER_VIEWS_KEY,
  MAX_VIEWS,
  addView,
  allViews,
  applyView,
  captureView,
  changeView,
  currentView,
  forgottenParts,
  isFull,
  moveView,
  nameProblem,
  parseFilterViews,
  putBackView,
  removeView,
  restoreBuiltIn,
  serializeFilterViews,
  settingsMatch,
  viewSettings,
  withActive,
  withoutView,
} from '../../map/filter-views.mjs';
import { readStorage, writeStorage } from './storage.js';
import { t } from '../../../../core/i18n/index.mjs';

/** @typedef {import('../../map/filter-views.mjs').FilterView} FilterView */

/**
 * Lo que está puesto llega de los hooks de use-map-filters.js, con lo que lo cambia.
 * @param {{
 *   settings: import('../../../../core/api/contract.mjs').Settings|null,
 *   real: boolean,
 *   typeChoices: ReturnType<typeof import('./use-map-filters.js').useTypeChoices>,
 *   statusFilter: ReturnType<typeof import('./use-map-filters.js').useStatusFilter>,
 *   layers: import('./use-map-filters.js').MapLayers,
 *   onLayers: (layers: object) => void,
 *   slimes: { on: boolean, show: (on: boolean|null) => void },
 *   style: { now: object, show: (patch: object|null) => void },
 *   highlight: string|null,
 *   onHighlight: (biome: string|null) => void,
 *   onSettingsChanged?: (settings: object) => void,
 *   onError: (err: unknown, retry: () => unknown) => void,
 *   onNotice: (text: string, undo?: () => unknown) => void,
 * }} props
 *   real: este mundo tiene mapa real. onError: no se pudo cambiar un ajuste
 */
export function useFilterViews({ settings, real, typeChoices, statusFilter, layers, onLayers, slimes, style, highlight, onHighlight, onSettingsChanged, onError, onNotice }) {
  const [opened] = useState(() => parseFilterViews(readStorage(FILTER_VIEWS_KEY)));
  const [store, setStore] = useState(opened);

  /** @type {import('../../map/filter-views.mjs').FilterState} */
  const state = {
    choices: typeChoices.choices,
    hidden: statusFilter.hidden,
    layers,
    highlight,
    settings: settings && { ...style.now, showSlimeChunks: slimes.on },
    real,
  };
  const { view, changed } = currentView(store, state);

  useEffect(() => writeStorage(FILTER_VIEWS_KEY, serializeFilterViews({ ...store, changed })), [store, changed]);

  // Lo que el mapa no recuerda entre una vez y otra, si la vista estaba puesta tal cual.
  const ready = Boolean(settings);
  useEffect(() => {
    const parts = ready && !opened.changed && view && forgottenParts(view, state);
    if (!parts) return;
    typeChoices.replace(parts.choices);
    onHighlight(parts.highlight);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // La que se reconoció sola queda puesta: si después se cambia algo, se dice cuál cambió.
  const recognized = store.active ? null : view?.id;
  useEffect(() => {
    if (recognized) setStore((s) => (s.active ? s : withActive(s, recognized)));
  }, [recognized]);

  const saveSettings = async (patch) => {
    const { showSlimeChunks, ...looks } = patch;
    slimes.show(showSlimeChunks);
    style.show(looks);
    try {
      onSettingsChanged?.(await atlas.settings.set(patch));
    } catch (err) {
      slimes.show(null);
      style.show(null);
      onError(err, () => saveSettings(patch));
    }
  };

  /** @param {FilterView} next */
  const apply = (next) => {
    const { choices, hidden, layers: nextLayers, highlight: biome } = applyView(next, state);
    typeChoices.replace(choices);
    statusFilter.onReplace(hidden);
    onLayers(nextLayers);
    onHighlight(biome);
    setStore((s) => withActive(s, next.id));
    // Si uno todavía se está guardando, lo que se ve y lo guardado no son lo mismo: se manda otra vez.
    const patch = viewSettings(next, real);
    if (!settingsMatch(patch, state.settings) || !settingsMatch(patch, settings)) saveSettings(patch);
  };

  /** Guarda lo que se ve con ese nombre. */
  const create = (name) => {
    const made = captureView(state, { id: `v-${Date.now().toString(36)}`, name });
    setStore((s) => addView(s, made));
    onNotice(t('Vista «{name}» guardada', { name: made.name }));
    return made;
  };

  /** Le pone a una de las tuyas lo que se ve ahora. @param {FilterView} old */
  const update = (old) => {
    setStore((s) => withActive(changeView(s, old.id, captureView(state, old)), old.id));
    onNotice(t('Vista «{name}» actualizada', { name: old.name }), () => setStore((s) => changeView(s, old.id, old)));
  };

  /** Borra una de las tuyas; una de la app solo sale de la lista. @param {FilterView} old */
  const remove = (old) => {
    setStore((s) => removeView(s, old.id));
    const said = old.builtIn ? t('Vista «{name}» quitada de la lista', { name: old.name }) : t('Vista «{name}» borrada', { name: old.name });
    onNotice(said, () => setStore((s) => putBackView(s, store, old.id)));
  };

  return {
    all: allViews(store),
    own: store.views,
    view,
    changed,
    apply,
    /** Sin ninguna vista: nada cambia en el mapa. */
    leave: () => setStore(withoutView),
    create,
    update,
    remove,
    /** true si quitaste de la lista alguna de la app. */
    anyGone: Boolean(store.gone),
    restore: () => setStore((s) => restoreBuiltIn(s)),
    rename: (id, name) => setStore((s) => changeView(s, id, { name })),
    move: (id, step) => setStore((s) => moveView(s, id, step)),
    problem: (name, id) => nameProblem(name, store, id),
    /** Lo que se guardaría ahora, para enseñarlo antes. */
    preview: () => captureView(state, { id: 'nueva', name: '' }),
    /** true si caben más. Si no, lo dice. */
    room: () => {
      if (!isFull(store)) return true;
      onNotice(t('Ya tienes {n} vistas, que son las que caben. Borra una para guardar otra.', { n: MAX_VIEWS }));
      return false;
    },
  };
}
