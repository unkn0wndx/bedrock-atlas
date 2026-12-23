// Qué métodos del contrato tiene window.atlas en el teléfono.
//
// Todos: lo que el teléfono no puede hacer existe igual y falla con un mensaje en español
// (ver UNAVAILABLE en services.mjs). Si algún día un grupo entero no funciona en el teléfono
// y la interfaz lo detecta por su ausencia (como SyncSection con `atlas.sync`), se agrega a
// MOBILE_HIDDEN_GROUPS para que no se exponga mientras tanto.
//
// Este módulo solo importa el contrato: lo usa la ventana (app/mobile/bridge.mjs) sin
// cargar la base ni el motor.

import { API_METHODS } from '../../core/api/contract.mjs';

/** Grupos del contrato que el teléfono todavía no tiene. La sincronización ya está (ADR 0009). */
export const MOBILE_HIDDEN_GROUPS = Object.freeze(/** @type {string[]} */ ([]));

/** Los métodos de window.atlas en el teléfono, en el orden del contrato. */
export const MOBILE_METHODS = Object.freeze(API_METHODS.filter((name) => !MOBILE_HIDDEN_GROUPS.includes(name.split('.')[0])));

/**
 * Métodos que atiende la ventana en lugar del Worker, porque usan un plugin nativo:
 * `dialog.pickFolder` abre el selector de carpetas de Android (solo para la sincronización) y
 * `sync.connectGoogle`, la ventana de Google para dar el permiso.
 */
export const WINDOW_METHODS = Object.freeze(['dialog.pickFolder', 'sync.connectGoogle']);
