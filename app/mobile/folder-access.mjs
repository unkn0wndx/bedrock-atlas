// El plugin nativo FolderAccess (app/android/app/src/main/java/.../FolderAccessPlugin.kt) visto
// desde la ventana: el selector de carpetas de Android (Storage Access Framework) y leer y
// escribir archivos en la carpeta elegida. Lo usa la sincronización por carpeta (ADR 0009):
// el Worker de los datos pide cada operación (platform/mobile/host.mjs) y la ventana la hace aquí.

import { Capacitor, registerPlugin } from '@capacitor/core';

const FolderAccess = registerPlugin('FolderAccess');

/**
 * Las operaciones de HOST_OPS (platform/mobile/host.mjs), más `pickFolder`, sobre el plugin.
 * Los errores del plugin traen `code`: NO_ACCESS (se perdió el permiso), NOT_FOUND, LOADING (la nube no
 * terminó de cargar la carpeta), PROVIDER (la nube avisó de un error), TOO_LARGE, NOT_TEXT, IO.
 * @param {any} plugin
 */
export function createFolderHost(plugin) {
  return {
    /** { id, name }: id de este dispositivo (lo guarda el plugin fuera de la base) y su nombre. */
    device: () => plugin.device(),
    access: async (uri) => (await plugin.hasAccess({ uri }))?.access === true,
    describe: (uri) => plugin.describe({ uri }),
    list: async (uri) => (await plugin.listFiles({ uri }))?.files ?? [],
    read: async (uri, name, id) => (await plugin.readFile(id ? { uri, name, id } : { uri, name }))?.text ?? '',
    write: (uri, name, text) => plugin.writeFile({ uri, name, text }),
    forget: async (uri) => {
      await plugin.releaseAccess({ uri });
    },
    /** Abre el selector de carpetas del sistema. Devuelve el permiso (content://…) o null si se canceló. */
    pickFolder: async () => (await plugin.pickFolder())?.uri ?? null,
  };
}

/** El plugin de la app, o null si no corre en Android (en el navegador no hay sincronización). */
export function nativeFolderHost() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('FolderAccess') ? createFolderHost(FolderAccess) : null;
}
