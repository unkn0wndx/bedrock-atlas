// Qué métodos del contrato tiene window.atlas en el teléfono.
//
// Todos: lo que el teléfono no puede hacer existe igual y falla con un mensaje en español
// (ver UNAVAILABLE en services.mjs). Si algún día un grupo entero no funciona en el teléfono
// y la interfaz lo detecta por su ausencia (como SyncSection con `atlas.sync`), se agrega a
// MOBILE_HIDDEN_GROUPS para que no se exponga mientras tanto.
//
// La web usa los mismos servicios (ADR 0028) y esconde la sincronización entera (WEB_METHODS).
//
// Este módulo solo importa el contrato: lo usa la ventana (app/mobile/bridge.mjs) sin
// cargar la base ni el motor.

import { API_METHODS } from '../../core/api/contract.mjs';

/** Grupos del contrato que el teléfono todavía no tiene. La sincronización ya está (ADR 0009). */
export const MOBILE_HIDDEN_GROUPS = Object.freeze(/** @type {string[]} */ ([]));

/** Los métodos de window.atlas en el teléfono, en el orden del contrato. */
export const MOBILE_METHODS = Object.freeze(API_METHODS.filter((name) => !MOBILE_HIDDEN_GROUPS.includes(name.split('.')[0])));

/**
 * Los de la web: sin el grupo `sync`, para que nada en la interfaz pregunte por una sincronización
 * que ahí no existe.
 */
export const WEB_METHODS = Object.freeze(MOBILE_METHODS.filter((name) => !name.startsWith('sync.')));
