// Estado de los filtros del mapa (ver ui/src/map/type-filter.mjs):
// - useTypeChoices: qué tipos de estructura se ven. Se recuerda en este equipo (localStorage),
//   menos lo de las poco confiables, que sigue al ajuste "Estructuras poco confiables".
// - useStatusFilter: qué estados se ven (en Filtros y en la leyenda de abajo). También en localStorage.
//   "Oculto" arranca apagado: vale también para los marcadores.
// - useMapLayers: marcadores, tus estructuras de tipos apagados, spawn y cuadrícula con coordenadas. También en localStorage.
// - useSettingSwitch: un ajuste de sí o no (los chunks de slimes) que también se cambia desde
//   el mapa. Se guarda en los ajustes, así el mapa y Ajustes siempre dicen lo mismo.
// - useMapStyle: Biomas, Relieve o Real. También son ajustes (map-style.mjs).
// - useSeedStructures: en un mundo hecho a mano, si se ven las estructuras que se calculan con la
//   semilla. Solo se recuerda mientras la app está abierta.
// Lo que devuelven para cambiar todo de una vez (`replace`, `onReplace`, el tercero de useMapLayers y
// useSettingSwitch, el último de useMapStyle) es para las vistas guardadas (use-filter-views.js).

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MAP_LAYERS_KEY,
  TYPE_CHOICES_KEY,
  hideAllTypes,
  isTypeOn,
  keptTypes,
  parseMapLayers,
  parseTypeChoices,
  serializeTypeChoices,
  setType,
  showAllTypes,
  toggleType,
  withoutUnreliable,
} from '../../map/type-filter.mjs';
import { stylePatch, styleOf } from '../../map/map-style.mjs';
import { allStatuses, isStatusFiltered, onlyUnchecked, parseHiddenStatuses, serializeHiddenStatuses, toggleStatus } from '../../map/marks.mjs';
import { atlas } from '../../api/atlas.js';
import { readStorage, writeStorage } from './storage.js';

const HIDDEN_STATUSES_KEY = 'atlas.map.hiddenStatuses';

export function useTypeChoices(settings) {
  const showUnreliable = Boolean(settings?.showUnreliable);
  const opts = useMemo(() => ({ showUnreliable }), [showUnreliable]);
  const [choices, setChoices] = useState(() => parseTypeChoices(readStorage(TYPE_CHOICES_KEY)));

  // El ajuste manda: al cambiarlo, se olvida lo que se eligió en el mapa para esos tipos.
  useEffect(() => {
    setChoices((c) => withoutUnreliable(c));
  }, [showUnreliable]);

  useEffect(() => {
    writeStorage(TYPE_CHOICES_KEY, serializeTypeChoices(choices));
  }, [choices]);

  return useMemo(
    () => ({
      choices,
      replace: setChoices,
      kept: keptTypes(choices),
      isOn: (type) => isTypeOn(choices, type, opts),
      toggle: (type) => setChoices((c) => toggleType(c, type, opts)),
      set: (type, on) => setChoices((c) => setType(c, type, on, opts)),
      showAll: (types) => setChoices((c) => showAllTypes(c, types, opts)),
      hideAll: (types) => setChoices((c) => hideAllTypes(c, types, opts)),
    }),
    [choices, opts],
  );
}

/** @returns {{ hidden: Set<string>, filtered: boolean, onToggle: (status: string) => void, onOnlyUnchecked: () => void, onShow: (status: string) => void, onShowAll: () => void, onReplace: (hidden: Set<string>) => void }}  hidden: los apagados; filtered: si falta algo por ver además de lo que ocultaste */
export function useStatusFilter() {
  const [hidden, setHidden] = useState(() => parseHiddenStatuses(readStorage(HIDDEN_STATUSES_KEY)));
  useEffect(() => writeStorage(HIDDEN_STATUSES_KEY, serializeHiddenStatuses(hidden)), [hidden]);
  return useMemo(
    () => ({
      hidden,
      filtered: isStatusFiltered(hidden),
      onToggle: (status) => setHidden((h) => toggleStatus(h, status)),
      onOnlyUnchecked: () => setHidden(onlyUnchecked()),
      onShow: (status) => setHidden((h) => (h.has(status) ? toggleStatus(h, status) : h)),
      onShowAll: () => setHidden(allStatuses),
      onReplace: setHidden,
    }),
    [hidden],
  );
}

/**
 * @typedef {{ markers: boolean, mine: boolean, spawn: boolean, grid: boolean }} MapLayers
 * @returns {[MapLayers, (key: string, on?: boolean) => void, (layers: MapLayers) => void]}
 */
export function useMapLayers() {
  const [layers, setLayers] = useState(() => parseMapLayers(readStorage(MAP_LAYERS_KEY)));
  useEffect(() => {
    writeStorage(MAP_LAYERS_KEY, JSON.stringify(layers));
  }, [layers]);
  const setLayer = useCallback((key, on) => {
    setLayers((l) => {
      const v = typeof on === 'boolean' ? on : !l[key];
      return l[key] === v ? l : { ...l, [key]: v };
    });
  }, []);
  return [layers, setLayer, setLayers];
}

/**
 * Un ajuste de sí o no que se cambia desde el mapa: se ve al momento y se guarda con
 * settings.set(). Si no se pudo guardar, vuelve a lo que decía el ajuste y avisa con
 * onError(error, reintentar).
 * @returns {[boolean, () => void, (value: boolean|null) => void]}
 *   lo último: cómo se ve mientras se guarda por otro lado; null, otra vez lo que dice el ajuste
 */
export function useSettingSwitch(settings, key, onSettingsChanged, onError) {
  const saved = Boolean(settings?.[key]);
  const [local, setLocal] = useState(null);
  useEffect(() => setLocal(null), [saved]);
  const value = local ?? saved;
  const toggle = useCallback(async () => {
    const next = !value;
    setLocal(next);
    try {
      const updated = await atlas.settings.set({ [key]: next });
      onSettingsChanged?.(updated);
    } catch (err) {
      setLocal(null);
      onError?.(err, toggle);
    }
  }, [value, key, onSettingsChanged, onError]);
  return [value, toggle, setLocal];
}

/**
 * El estilo del mapa. Igual que useSettingSwitch: se ve al momento, y si no se pudo guardar regresa y avisa.
 * @param {import('../../../../core/api/contract.mjs').Settings|null} settings
 * @param {import('../../map/map-style.mjs').StylePlace} place
 * @returns {[import('../../map/map-style.mjs').MapStyle, (style: import('../../map/map-style.mjs').MapStyle) => Promise<void>, boolean, { now: object, show: (patch: object|null) => void }]}
 *   el tercero: si lo que se calcula con la semilla va con relieve (debajo del mapa real, también);
 *   el último: los ajustes como se ven, y cómo se ven mientras se guardan por otro lado (null: como dicen)
 */
export function useMapStyle(settings, { dim, real }, onSettingsChanged, onError) {
  const [local, setLocal] = useState(null);
  useEffect(() => setLocal(null), [settings?.showTerrain, settings?.showRealMap]);
  const now = { ...settings, ...local };
  const setStyle = useCallback(
    async (style) => {
      const patch = stylePatch(style, { dim, real });
      setLocal(patch);
      try {
        onSettingsChanged?.(await atlas.settings.set(patch));
      } catch (err) {
        setLocal(null);
        onError?.(err, () => setStyle(style));
      }
    },
    [dim, real, onSettingsChanged, onError],
  );
  return [styleOf(now, { dim, real }), setStyle, Boolean(now.showTerrain) && dim === 'overworld', { now, show: setLocal }];
}

/** Los mundos hechos a mano donde se pidió ver lo que se calcula con la semilla. */
const seedShown = new Set();

/** @returns {[boolean, () => void]} */
export function useSeedStructures(worldId) {
  const [on, setOn] = useState(() => seedShown.has(worldId));
  const toggle = useCallback(() => {
    if (!seedShown.delete(worldId)) seedShown.add(worldId);
    setOn(seedShown.has(worldId));
  }, [worldId]);
  return [on, toggle];
}
