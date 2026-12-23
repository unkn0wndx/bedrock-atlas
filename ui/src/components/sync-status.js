// Estado de la sincronización por carpeta (ADR 0009) para la interfaz: Ajustes y el armazón,
// que vuelve a pedir los datos cuando una sincronización trae cambios (sube `revision`).
//
// Todas las pantallas comparten una sola consulta. sync.status() es barato (no espera a la
// base): se pide cada 15 s, y más seguido mientras sincroniza.

import { useSyncExternalStore } from 'react';
import { atlas } from '../api/atlas.js';
import { formatTimeAgo } from './format.js';

const POLL_MS = 15_000;
const POLL_BUSY_MS = 1_500;

/** @typedef {import('../../../core/api/contract.mjs').SyncStatus} SyncStatus */

/** Cada cuánto volver a preguntar según el estado. */
export function syncPollDelay(state) {
  return state === 'syncing' ? POLL_BUSY_MS : POLL_MS;
}

/**
 * Texto corto del estado y los avisos por dispositivo, en palabras simples.
 * @param {SyncStatus|null} status
 * @param {Date} [now]
 * @returns {{ tone: 'muted'|'ok'|'error', text: string, problems: string[] }}
 */
export function describeSync(status, now = new Date()) {
  if (!status) return { tone: 'muted', text: '', problems: [] };
  const problems = (status.devices ?? [])
    .filter((d) => d.problem)
    .map((d) => (d.name ? `No se pudo leer lo de «${d.name}»: ${d.problem}` : `No se pudo leer el archivo de otro dispositivo: ${d.problem}`));
  switch (status.state) {
    case 'off':
      return { tone: 'muted', text: 'Apagada. Elige una carpeta para tener tus mundos en tus otros dispositivos.', problems: [] };
    case 'syncing':
      return { tone: 'muted', text: 'Sincronizando…', problems };
    case 'error':
      return { tone: 'error', text: status.lastError || 'No se pudo sincronizar. Se vuelve a intentar solo.', problems };
    default: {
      const when = status.lastSyncAt ? `Sincronizado ${formatTimeAgo(status.lastSyncAt, now)}` : 'Todavía no se sincroniza';
      const names = (status.devices ?? []).filter((d) => !d.problem && d.name).map((d) => d.name);
      const others = names.length ? `Otros dispositivos: ${names.join(', ')}` : 'Todavía no hay otros dispositivos en la carpeta';
      return { tone: status.lastSyncAt ? 'ok' : 'muted', text: `${when} · ${others}`, problems };
    }
  }
}

/**
 * Estado compartido con consultas espaciadas.
 * @param {{ status?: () => Promise<SyncStatus>, now?: () => Promise<SyncStatus> }|undefined} api
 */
export function createSyncStore(api, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  /** @type {SyncStatus|null} */
  let status = null;
  let timer = null;
  const listeners = new Set();
  const available = typeof api?.status === 'function';

  function schedule() {
    clearTimer(timer);
    timer = null;
    if (listeners.size && available) timer = setTimer(refresh, syncPollDelay(status?.state));
  }

  function emit(next) {
    status = next;
    for (const listener of listeners) listener();
    schedule();
  }

  async function refresh() {
    if (!available) return;
    try {
      emit(await api.status());
    } catch {
      schedule(); // se vuelve a intentar en la próxima vuelta
    }
  }

  return {
    available,
    getSnapshot: () => status,
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        if (status == null) refresh();
        else schedule();
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          clearTimer(timer);
          timer = null;
        }
      };
    },
    refresh,
    /** "Sincronizar ahora". */
    async syncNow() {
      if (!available) return;
      if (status) emit({ ...status, state: 'syncing' });
      try {
        emit(await api.now());
      } catch (err) {
        emit({ ...(status ?? {}), state: 'error', lastError: err?.message || 'No se pudo sincronizar.' });
      }
    },
  };
}

const store = createSyncStore(atlas.sync);

/** @returns {{ status: SyncStatus|null, available: boolean, refresh: () => Promise<void>, syncNow: () => Promise<void> }} */
export function useSyncStatus() {
  const status = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { status, available: store.available, refresh: store.refresh, syncNow: store.syncNow };
}
