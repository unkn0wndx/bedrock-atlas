// Ajustes: tabla llave/valor con valores en JSON.
//
// Solo se guarda lo que el usuario cambió. Lo demás sale de los valores por
// defecto al leer, así cambiar un valor por defecto en una versión nueva le llega
// a quien nunca lo tocó.

import { DEVICE_NAME_MAX } from '../sync/format.mjs';
import { transaction } from './sql.mjs';
import { bool, int, oneOf, requireObject } from './validate.mjs';

/** @type {Readonly<import('../api/contract.mjs').Settings>} */
export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'dark',
  backupFolder: '', // la plataforma lo reemplaza por su carpeta por defecto
  backupSchedule: 'daily-on-close',
  backupKeep: 30,
  showUnreliable: false,
  showChunkGrid: true,
  showSlimeChunks: false,
  checkUpdates: true,
  syncFolder: null, // sincronización apagada (ADR 0009)
  deviceName: 'Este dispositivo', // la plataforma lo reemplaza por el nombre de la PC
});

const THEMES = ['dark', 'light', 'system'];
const SCHEDULES = ['daily-on-close', 'on-change', 'weekly', 'manual'];

/** Valida y normaliza el valor de cada ajuste. Lanza un error si no es válido. */
const VALIDATORS = {
  theme: (v) => oneOf(v, THEMES, 'Tema'),
  backupFolder: (v) => {
    if (typeof v !== 'string' || !v.trim()) throw new Error('Falta la carpeta de respaldos');
    if (v.length > 1024) throw new Error('La ruta de la carpeta de respaldos es demasiado larga');
    return v.trim();
  },
  backupSchedule: (v) => oneOf(v, SCHEDULES, 'Respaldo automático'),
  backupKeep: (v) => {
    int(v, 'copias que se guardan');
    if (v < 1 || v > 1000) throw new Error('Las copias que se guardan deben ser entre 1 y 1000');
    return v;
  },
  showUnreliable: (v) => bool(v, 'estructuras poco confiables'),
  showChunkGrid: (v) => bool(v, 'cuadrícula de chunks'),
  showSlimeChunks: (v) => bool(v, 'chunks de slimes'),
  checkUpdates: (v) => bool(v, 'buscar actualizaciones'),
  syncFolder: (v) => {
    if (v === null) return null;
    if (typeof v !== 'string' || !v.trim()) throw new Error('Falta la carpeta de sincronización');
    if (v.length > 1024) throw new Error('La ruta de la carpeta de sincronización es demasiado larga');
    return v.trim();
  },
  deviceName: (v) => {
    const text = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
    if (!text) throw new Error('Escribe un nombre para este dispositivo');
    if (text.length > DEVICE_NAME_MAX) throw new Error(`El nombre del dispositivo es demasiado largo (máximo ${DEVICE_NAME_MAX} letras)`);
    return text;
  },
};

export const SETTING_KEYS = Object.freeze(Object.keys(DEFAULT_SETTINGS));

/**
 * @param {(sql: string) => any} q
 * @param {any} db
 * @param {Partial<import('../api/contract.mjs').Settings>} [defaults] valores por defecto de la plataforma
 */
export function createSettingsRepository(q, db, defaults = {}) {
  const base = { ...DEFAULT_SETTINGS, ...defaults };

  function stored() {
    const out = {};
    for (const { key, value } of q('SELECT key, value FROM setting').all()) {
      if (!(key in VALIDATORS)) continue;
      try {
        out[key] = VALIDATORS[key](JSON.parse(value));
      } catch {
        // valor dañado o de otra versión: se usa el valor por defecto
      }
    }
    return out;
  }

  return {
    /** @returns {import('../api/contract.mjs').Settings} */
    get() {
      return /** @type {any} */ ({ ...base, ...stored() });
    },

    /** Aplica un cambio parcial. Si un valor no es válido no se guarda nada. */
    set(patch) {
      requireObject(patch, 'Ajustes');
      const clean = {};
      for (const [key, value] of Object.entries(patch)) {
        if (value === undefined) continue;
        if (!(key in VALIDATORS)) throw new Error(`Ajuste desconocido: "${key}"`);
        clean[key] = VALIDATORS[key](value);
      }
      transaction(db, () => {
        for (const [key, value] of Object.entries(clean)) this.setStored(key, value);
      });
      return this.get();
    },

    /** Valor guardado tal cual, o `undefined` si el usuario nunca lo cambió. */
    getStored(key) {
      const row = q('SELECT value FROM setting WHERE key = ?').get(key);
      if (!row) return undefined;
      try {
        return JSON.parse(row.value);
      } catch {
        return undefined;
      }
    },

    /** Guarda un valor ya validado; `undefined` lo borra (vuelve al valor por defecto). */
    setStored(key, value) {
      if (value === undefined) q('DELETE FROM setting WHERE key = ?').run(key);
      else {
        q('INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value').run(
          key,
          JSON.stringify(value),
        );
      }
    },
  };
}
