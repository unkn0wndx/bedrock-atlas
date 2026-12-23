// El plugin nativo GoogleAccess (app/android/app/src/main/java/.../GoogleAccessPlugin.kt) visto
// desde la ventana: el permiso para la carpeta oculta de la app en el Google Drive del usuario
// (ADR 0019). El Worker de los datos pide el acceso (platform/mobile/host.mjs) y lee y escribe con
// core/sync/google-drive.mjs.

import { Capacitor, registerPlugin } from '@capacitor/core';
import { GOOGLE_PLACE } from '../../core/sync/google-drive.mjs';

const GoogleAccess = registerPlugin('GoogleAccess');

const MESSAGES = Object.freeze({
  UNAVAILABLE: 'Este teléfono no tiene los servicios de Google, o hay que actualizarlos. Puedes sincronizar con una carpeta compartida.',
  OFFLINE: 'No se pudo llegar a Google. Revisa tu conexión y vuelve a intentar.',
  NEEDS_CONSENT: 'Google no dio el permiso. Vuelve a intentar y acepta que Bedrock Atlas guarde sus datos en tu Drive.',
});

/** @param {any} plugin */
export function createGoogleHost(plugin) {
  return {
    googleAvailable: async () => (await plugin.available())?.available === true,

    /** Un acceso que sirva, sin mostrar nada. `rejected`: el que Google acaba de no aceptar. */
    googleToken: async (rejected = null) => {
      if (rejected) await plugin.clearToken({ token: rejected });
      return (await plugin.authorize({ ask: false })).token;
    },

    /** Abre la ventana de Google. Devuelve el valor para `syncFolder`, o null si se canceló. */
    connectGoogle: async () => {
      try {
        await plugin.authorize({ ask: true });
        return GOOGLE_PLACE;
      } catch (error) {
        if (error?.code === 'CANCELLED') return null;
        throw new Error(MESSAGES[error?.code] ?? error?.message ?? 'No se pudo conectar con Google.', { cause: error });
      }
    },
  };
}

/** El plugin de la app, o null si no corre en Android. */
export function nativeGoogleHost() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('GoogleAccess') ? createGoogleHost(GoogleAccess) : null;
}
