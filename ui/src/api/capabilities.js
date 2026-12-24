// Qué puede hacer la plataforma donde corre la interfaz (core/api/capabilities.mjs).
// App.jsx las lee una vez de app.info() y las pasa por contexto; las pantallas usan
// useCapabilities() para esconder lo que no existe (en el teléfono: respaldos, mundos de
// la PC, archivos y actualizaciones). Mientras no se sabe, y en el escritorio, todo existe.

import { createContext, useContext } from 'react';
import { DESKTOP_CAPABILITIES, capabilitiesOf, platformOf } from '../../../core/api/capabilities.mjs';

export { capabilitiesOf, platformOf };

export const CapabilitiesContext = createContext(DESKTOP_CAPABILITIES);

/** @returns {import('../../../core/api/capabilities.mjs').Capabilities} */
export function useCapabilities() {
  return useContext(CapabilitiesContext);
}

/** @type {import('react').Context<import('../../../core/api/capabilities.mjs').AppPlatform>} */
export const PlatformContext = createContext(/** @type {any} */ ('desktop'));

/**
 * En qué plataforma corre, para lo que no es una capacidad: qué decir de dónde viven los datos, por ejemplo.
 * Para esconder algo que no existe se usa useCapabilities().
 */
export function usePlatform() {
  return useContext(PlatformContext);
}

/** Pantallas que necesitan algo que no todas las plataformas tienen. */
const SCREEN_NEEDS = { backups: 'backups' };

/** true si la pantalla existe en esta plataforma. */
export function screenAvailable(screen, caps) {
  const need = SCREEN_NEEDS[screen];
  return !need || Boolean(caps?.[need]);
}
