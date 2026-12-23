// Estado de la sincronización (ADR 0009 y 0019) para la interfaz: Ajustes y el armazón,
// que vuelve a pedir los datos cuando una sincronización trae cambios (sube `revision`).
//
// Todas las pantallas comparten una sola consulta. sync.status() es barato (no espera a la
// base): se pide cada 15 s, y más seguido mientras sincroniza.

import { useSyncExternalStore } from 'react';
import { atlas } from '../api/atlas.js';
import { formatDaysAgo, formatTimeAgo } from './format.js';
import { isGooglePlace } from '../../../core/sync/google-drive.mjs';

const POLL_MS = 15_000;
const POLL_BUSY_MS = 1_500;
const DAY = 24 * 60 * 60_000;
/** Desde cuántos días sin cambios de un dispositivo se avisa, y desde cuántos ya no (puede que no se use más). */
const STALE_DAYS = 3;
const FORGOTTEN_DAYS = 60;

/** @typedef {import('../../../core/api/contract.mjs').SyncStatus} SyncStatus */

/** Cada cuánto volver a preguntar según el estado. */
export function syncPollDelay(state) {
  return state === 'syncing' ? POLL_BUSY_MS : POLL_MS;
}

/**
 * Un dispositivo: cuándo dejó cambios por última vez, o qué pasó con su archivo. Solo escribe
 * cuando algo cambia, así que varios días sin novedades pueden ser normales: se dice qué revisar.
 */
function describeDevice(device, now) {
  const name = device.name || 'Otro dispositivo';
  if (device.problem) return { id: device.deviceId, warn: true, text: `${name}: ${device.problem}` };
  if (!device.updatedAt) return { id: device.deviceId, warn: false, text: name };
  const days = Math.floor((now.getTime() - Date.parse(device.updatedAt)) / DAY);
  if (days < STALE_DAYS) return { id: device.deviceId, warn: false, text: `${name}: actualizado ${formatTimeAgo(device.updatedAt, now)}` };
  const text = `${name}: sin cambios desde ${formatDaysAgo(device.updatedAt, now)}`;
  if (days >= FORGOTTEN_DAYS) return { id: device.deviceId, warn: false, text };
  return { id: device.deviceId, warn: true, text: `${text}. Si lo usaste después, abre ahí la app y revisa su sincronización.` };
}

/** Los mundos que se juntaron porque en los otros dispositivos eran uno solo (`status.joined`). */
function describeJoin({ name, into }) {
  return name === into
    ? `Tenías dos veces el mundo «${into}» y en tus otros dispositivos era uno solo: quedaron juntos.`
    : `Los mundos «${name}» y «${into}» eran el mismo en tus otros dispositivos: quedaron juntos en «${into}».`;
}

/**
 * El estado, cada dispositivo y los avisos, en palabras simples.
 * @param {SyncStatus|null} status
 * @param {Date} [now]
 * @returns {{ tone: 'muted'|'ok'|'warn'|'error', text: string, devices: Array<{ id: string, warn: boolean, text: string }>, joined: string[] }}
 */
export function describeSync(status, now = new Date()) {
  if (!status) return { tone: 'muted', text: '', devices: [], joined: [] };
  if (status.state === 'off') {
    return { tone: 'muted', text: 'Apagada. Enciéndela para tener tus mundos en tus otros dispositivos.', devices: [], joined: [] };
  }
  const devices = (status.devices ?? []).map((d) => describeDevice(d, now));
  const joined = (status.joined ?? []).map(describeJoin);
  if (status.state === 'syncing') return { tone: 'muted', text: 'Sincronizando…', devices, joined };
  if (status.state === 'error') {
    return { tone: 'error', text: status.lastError || 'No se pudo sincronizar. Se vuelve a intentar solo.', devices, joined };
  }
  if (!status.lastSyncAt) return { tone: 'muted', text: 'Todavía no se sincroniza', devices, joined };
  const when = `Sincronizado ${formatTimeAgo(status.lastSyncAt, now)}`;
  // Sin nadie más en la carpeta no hay nada sincronizado todavía: no se muestra como que todo está bien.
  if (!devices.length) {
    const hint = isGooglePlace(status.folder) ? 'Conecta la misma cuenta de Google en el otro.' : '¿Elegiste la misma carpeta en el otro?';
    return { tone: 'muted', text: `${when}. Solo está este dispositivo. ${hint}`, devices, joined };
  }
  if (status.devices.some((d) => d.problem)) return { tone: 'warn', text: `${when}, pero hay algo que revisar:`, devices, joined };
  return { tone: 'ok', text: when, devices, joined };
}

/** El error de la sincronización para mostrarlo fuera de Ajustes, o null. Sigue mientras se reintenta. */
export function syncFailure(status) {
  return status && status.state !== 'off' && status.folder && status.lastError ? status.lastError : null;
}

/** Muestra la sección Sincronización de Ajustes en cuanto se dibuja (Ajustes la tiene más abajo). */
export function showSyncSection() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const title = document.getElementById('s-sincronizacion');
      if (!title) return;
      title.scrollIntoView({ block: 'start' });
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }),
  );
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
