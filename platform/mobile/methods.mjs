// Qué métodos del contrato tiene window.atlas en el teléfono.
//
// Casi todos: lo que el teléfono no puede hacer existe igual y falla con un mensaje en
// español (ver UNAVAILABLE en services.mjs). La excepción son los grupos enteros que la
// interfaz detecta por su ausencia: SyncSection se esconde si no hay `atlas.sync`. Mientras
// el teléfono no sincronice (ver docs/android.md), ese grupo no se expone.
//
// Este módulo solo importa el contrato: lo usa la ventana (app/mobile/bridge.mjs) sin
// cargar la base ni el motor.

import { API_METHODS } from '../../core/api/contract.mjs';

/** Grupos del contrato que el teléfono todavía no tiene. */
export const MOBILE_HIDDEN_GROUPS = Object.freeze(['sync']);

/** Los métodos de window.atlas en el teléfono, en el orden del contrato. */
export const MOBILE_METHODS = Object.freeze(API_METHODS.filter((name) => !MOBILE_HIDDEN_GROUPS.includes(name.split('.')[0])));
