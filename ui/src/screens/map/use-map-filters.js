// Estado de los filtros del mapa (ver ui/src/map/type-filter.mjs):
// - useTypeChoices: qué tipos de estructura se ven. Se recuerda en este equipo (localStorage),
//   menos lo de las poco confiables, que sigue al ajuste "Estructuras poco confiables".
// - useMapLayers: marcadores, spawn y cuadrícula con coordenadas. También en localStorage.
// - useSettingSwitch: un ajuste de sí o no (los chunks de slimes) que también se cambia desde
//   el mapa. Se guarda en los ajustes, así el mapa y Ajustes siempre dicen lo mismo.

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MAP_LAYERS_KEY,
  TYPE_CHOICES_KEY,
  hideAllTypes,
  isTypeOn,
  parseMapLayers,
  parseTypeChoices,
  serializeTypeChoices,
  setType,
  showAllTypes,
  toggleType,
  withoutUnreliable,
} from '../../map/type-filter.mjs';

function readStorage(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Sin almacenamiento local, lo elegido dura solo mientras la app está abierta.
  }
}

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
      isOn: (type) => isTypeOn(choices, type, opts),
      toggle: (type) => setChoices((c) => toggleType(c, type, opts)),
      set: (type, on) => setChoices((c) => setType(c, type, on, opts)),
      showAll: (types) => setChoices((c) => showAllTypes(c, types, opts)),
      hideAll: (types) => setChoices((c) => hideAllTypes(c, types, opts)),
    }),
    [choices, opts],
  );
}

/** @returns {[{ markers: boolean, spawn: boolean, grid: boolean }, (key: string, on?: boolean) => void]} */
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
  return [layers, setLayer];
}

/**
 * Un ajuste de sí o no que se cambia desde el mapa: se ve al momento y se guarda con
 * settings.set(). Si no se pudo guardar, vuelve a lo que decía el ajuste.
 * @returns {[boolean, () => void]}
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
      const updated = await window.atlas.settings.set({ [key]: next });
      onSettingsChanged?.(updated);
    } catch (err) {
      setLocal(null);
      onError?.(err);
    }
  }, [value, key, onSettingsChanged, onError]);
  return [value, toggle];
}
