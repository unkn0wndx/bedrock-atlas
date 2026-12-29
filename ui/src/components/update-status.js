// Estado de las actualizaciones de la app para la interfaz (Ajustes y la barra lateral).
//
// Todas las pantallas comparten una sola consulta. updates.status() se vuelve a pedir solo
// mientras busca o descarga, y al abrir la app hasta que arranca la búsqueda automática.
// No hay eventos por IPC: el proceso principal guarda el estado y aquí se pregunta. Al volver a la app
// también se pregunta: en Android así se entera de si ya toca buscar (platform/mobile/updates.mjs).

import { useSyncExternalStore } from 'react';
import { atlas } from '../api/atlas.js';
import { formatPercent } from './format.js';
import { t } from '../../../core/i18n/index.mjs';

const POLL_BUSY_MS = 1500;
const POLL_IDLE_MS = 15_000;

/** @typedef {import('../../../core/api/contract.mjs').UpdateStatus & { installing?: boolean }} UiUpdateStatus */

/** Cada cuánto volver a preguntar según el estado. null: no hace falta. */
export function pollDelay(state) {
  if (state == null) return 0;
  if (state === 'checking' || state === 'available' || state === 'downloading') return POLL_BUSY_MS;
  if (state === 'idle') return POLL_IDLE_MS; // la búsqueda al abrir arranca unos segundos después
  return null;
}

/**
 * Texto corto del estado para Ajustes.
 * @param {UiUpdateStatus|null} status
 * @returns {{ tone: 'muted'|'ok'|'error', text: string }}
 */
export function describeUpdate(status) {
  if (!status) return { tone: 'muted', text: '' };
  if (status.installing) return { tone: 'muted', text: t('Guardando tu respaldo y cerrando para instalar…') };
  switch (status.state) {
    case 'unsupported':
      return { tone: 'muted', text: t('Las actualizaciones funcionan en la app instalada.') };
    case 'checking':
      return { tone: 'muted', text: t('Buscando versiones nuevas…') };
    case 'none':
      return { tone: 'ok', text: t('Tienes la versión más nueva.') };
    case 'available':
      return { tone: 'muted', text: downloadText(status.version, null) };
    case 'downloading':
      return { tone: 'muted', text: downloadText(status.version, status.progress) };
    case 'published':
      return { tone: 'ok', text: t('Hay una versión nueva: {version}', { version: status.version }) };
    case 'ready':
      return { tone: 'ok', text: status.version ? t('Lista para instalar: {version}', { version: status.version }) : t('Lista para instalar') };
    case 'error':
      return { tone: 'error', text: status.error || t('No se pudo revisar si hay versiones nuevas.') };
    default:
      return { tone: 'muted', text: '' }; // idle, disabled
  }
}

function downloadText(version, progress) {
  if (progress == null) return version ? t('Descargando {version}…', { version }) : t('Descargando…');
  const percent = formatPercent(progress);
  return version ? t('Descargando {version}… {percent}', { version, percent }) : t('Descargando… {percent}', { percent });
}

function failed(prev, err, fallback) {
  return {
    currentVersion: '',
    version: null,
    progress: null,
    checkedAt: null,
    ...prev,
    state: 'error',
    error: err?.message || fallback,
    installing: false,
  };
}

/**
 * Estado compartido con consultas espaciadas.
 * @param {{ status: () => Promise<any>, check: () => Promise<any>, install: () => Promise<void> }} api
 */
export function createUpdateStore(api, { setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
  /** @type {UiUpdateStatus|null} */
  let status = null;
  let timer = null;
  const listeners = new Set();

  function schedule() {
    clearTimer(timer);
    timer = null;
    if (!listeners.size) return;
    const delay = pollDelay(status?.searching ? 'checking' : status?.state);
    if (delay != null) timer = setTimer(refresh, delay);
  }

  function emit(next) {
    status = next;
    for (const listener of listeners) listener();
    schedule();
  }

  async function refresh() {
    try {
      emit(await api.status());
    } catch (err) {
      emit(failed(status, err, t('No se pudo saber si hay versiones nuevas.')));
    }
  }

  return {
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
    /** La app volvió a verse. */
    async wake() {
      if (listeners.size && status && !status.installing) await refresh();
    },
    /** "Buscar ahora". Si ya hay una versión para descargar, su aviso no se quita mientras busca. */
    async check() {
      if (status) emit({ ...status, ...(status.state === 'published' ? { searching: true } : { state: 'checking' }), error: null });
      try {
        emit(await api.check());
      } catch (err) {
        emit(failed(status, err, t('No se pudo revisar si hay versiones nuevas.')));
      }
    },
    /** "Reiniciar e instalar": la app se cierra (con su respaldo) y se abre ya actualizada. */
    async install() {
      if (status) emit({ ...status, installing: true });
      try {
        await api.install();
      } catch (err) {
        emit(failed(status, err, t('No se pudo instalar la versión nueva.')));
      }
    },
  };
}

const store = createUpdateStore(atlas?.updates);
globalThis.document?.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') store.wake();
});

/** @returns {{ status: UiUpdateStatus|null, check: () => Promise<void>, install: () => Promise<void> }} */
export function useUpdateStatus() {
  const status = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { status, check: store.check, install: store.install };
}
