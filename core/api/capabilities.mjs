// Lo que puede hacer cada plataforma. La interfaz esconde lo que la plataforma no tiene
// (por ejemplo, en el teléfono no hay carpeta de respaldos ni mundos de la PC).
//
// `app.info()` devuelve `{ platform, capabilities }` además de la versión. Los dos campos
// son opcionales: si faltan, es la app de escritorio y puede casi todo (así los servicios de
// escritorio no tienen que cambiar). Un método que la plataforma no tiene igual existe
// en `window.atlas`, pero falla con un mensaje en español: la interfaz nunca se rompe.

/**
 * @typedef {'desktop'|'android'|'web'} AppPlatform  web: en el navegador o instalada desde él (ADR 0028)
 *
 * @typedef {object} Capabilities
 * @property {boolean} localWorlds    Buscar mundos del juego en esta PC (worlds.detectLocal) y leer dónde te quedaste en ellos (worlds.player).
 * @property {boolean} worldFiles     Exportar e importar archivos .atlas.json (worlds.export, previewImport, import).
 * @property {boolean} backups        Respaldos en una carpeta (backups.*, ajuste backupFolder).
 * @property {boolean} fileDialogs    Diálogos para elegir carpetas y archivos (dialog.*).
 * @property {boolean} showInFolder   Abrir el explorador de archivos (app.showInFolder).
 * @property {boolean} updates        Buscar versiones nuevas de la app (updates.*). En Android solo avisa: el APK lo instala la persona (ADR 0035).
 * @property {boolean} folderPaths    Las carpetas son rutas del disco: se pueden sugerir (OneDrive) y mostrar tal cual.
 *   Sin esto (el teléfono), la carpeta de sincronización se elige con el selector del sistema
 *   (dialog.pickFolder) y se guarda como permiso; se muestra con `sync.status().folderLabel`.
 * @property {boolean} googleDrive    Conectar con Google (sync.connectGoogle): en el teléfono hacen falta los
 *   servicios de Google; en el escritorio, que la app se haya compilado con sus credenciales (ADR 0019).
 * @property {boolean} sync          Sincronizar con otros dispositivos (sync.*). La web no puede: no tiene carpetas ni,
 *   por ahora, su propio permiso de Google (docs/web.md).
 * @property {boolean} camera         Tomar una foto con la cámara desde un botón aparte (ADR 0036). En la PC se elige un
 *   archivo; en la web, el navegador del teléfono ya ofrece la cámara al elegir una imagen.
 * @property {boolean} windowZoom     Agrandar toda la app con Ctrl + y Ctrl - (app/electron/zoom.mjs).
 * @property {boolean} companion      La ventana compañera: chica y siempre encima, para tenerla junto al juego (companion.*, ADR 0039).
 */

export const CAPABILITY_KEYS = /** @type {const} */ (['localWorlds', 'worldFiles', 'backups', 'fileDialogs', 'showInFolder', 'updates', 'folderPaths', 'googleDrive', 'sync', 'camera', 'windowZoom', 'companion']);

/** @type {Readonly<Capabilities>} */
export const DESKTOP_CAPABILITIES = Object.freeze(
  /** @type {Capabilities} */ ({ ...Object.fromEntries(CAPABILITY_KEYS.map((key) => [key, true])), camera: false }),
);

/** El teléfono: el mapa, las estructuras, los marcadores y la cámara para sus fotos, los mundos escritos a mano, la sincronización y el aviso de versión nueva. */
/** @type {Readonly<Capabilities>} */
export const MOBILE_CAPABILITIES = Object.freeze(
  /** @type {Capabilities} */ ({ ...Object.fromEntries(CAPABILITY_KEYS.map((key) => [key, false])), sync: true, updates: true, camera: true }),
);

/** La web: lo del teléfono, sin sincronización, con archivos .atlas.json y sus propias actualizaciones. */
/** @type {Readonly<Capabilities>} */
export const WEB_CAPABILITIES = Object.freeze(
  /** @type {Capabilities} */ ({ ...MOBILE_CAPABILITIES, sync: false, worldFiles: true, camera: false }),
);

/**
 * Capacidades a partir de lo que devolvió `app.info()`. Sin `capabilities`, es el escritorio.
 * Una llave que la plataforma no informa cuenta como `false`.
 * @param {{ capabilities?: Partial<Capabilities> }|null|undefined} info
 * @returns {Capabilities}
 */
export function capabilitiesOf(info) {
  const given = info?.capabilities ?? DESKTOP_CAPABILITIES;
  return /** @type {Capabilities} */ (Object.fromEntries(CAPABILITY_KEYS.map((key) => [key, given[key] === true])));
}

/**
 * @param {{ platform?: string }|null|undefined} info
 * @returns {AppPlatform}
 */
export function platformOf(info) {
  return info?.platform === 'android' || info?.platform === 'web' ? info.platform : 'desktop';
}
