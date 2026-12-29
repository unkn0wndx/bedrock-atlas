// Contrato entre la interfaz (renderer) y los servicios de la app (proceso principal).
//
// - La interfaz solo habla con `window.atlas`, que tiene exactamente esta forma:
//   `await window.atlas.worlds.list()`, `await window.atlas.marks.set(...)`, etc.
// - En escritorio, el preload expone `window.atlas` y cada llamada viaja por IPC
//   al canal con el mismo nombre (`'worlds.list'`). El proceso principal responde
//   con `createServices()` de `platform/desktop/services.mjs`.
// - En el navegador (desarrollo de la UI) se usa una versión en memoria con la misma forma.
//
// Aparte, en escritorio el preload expone `window.atlasSystem.languages`: los idiomas del sistema,
// que hacen falta antes de dibujar (ui/src/components/language.js).
//
// El motor (engine/) y las herramientas (core/tools/) NO pasan por aquí:
// la interfaz los importa directo porque son cálculos puros.
//
// Todo lo que viaja por IPC debe poder clonarse (structuredClone): nada de funciones ni clases.
// Seeds y versiones siempre como texto. Fechas como texto ISO 8601.

export const STRUCTURE_STATUS = /** @type {const} */ (['unchecked', 'found', 'completed', 'missing', 'hidden']);
/**
 * El estado de hoy para uno que guardó una versión anterior. Hasta la 0.17.1 "movida" era un estado: quien la marcó
 * así la encontró en otro lado, y dónde está de verdad ya lo dicen sus coordenadas reales (ADR 0041).
 */
export const currentStatus = (status) => (status === 'moved' ? 'found' : status);
export const DIMENSIONS = /** @type {const} */ (['overworld', 'nether', 'end']);
/**
 * Dónde se juega el mundo. Es informativo: la seed da el mismo mapa en todas.
 * Para agregar una, ponla aquí, en PLATFORM_LABELS (ui/src/components/format.js) y sube
 * los formatos de archivo (platformFileFormat).
 */
export const PLATFORMS = /** @type {const} */ (['pc', 'xbox', 'playstation', 'switch', 'mobile', 'otro']);
/** Las que ya conocían los archivos de formato 1 (hasta la versión 0.5.0 de la app). */
const FORMAT_1_PLATFORMS = ['pc', 'xbox', 'otro'];

/**
 * Formato de archivo que piden estas plataformas: 1 si las conoce cualquier versión de la app, 2 si no.
 * Así los archivos siguen sirviendo en versiones viejas mientras se pueda, y cuando no, esas
 * versiones piden actualizar la app en vez de decir que el archivo está dañado.
 * @param {Iterable<string>} platforms
 */
export function platformFileFormat(platforms) {
  for (const p of platforms) if (!FORMAT_1_PLATFORMS.includes(p)) return 2;
  return 1;
}

export const MARKER_CATEGORIES = /** @type {const} */ (['base', 'storage', 'portal', 'farm', 'other']);
/** Cuántos marcadores, o marcas de estructuras, se guardan, se cambian o se borran juntos, como mucho (markers.createMany). */
export const MARKER_BATCH_MAX = 200;
/** El área de un marcador (ADR 0038): el radio más grande y las esquinas que puede tener, y qué tan lejos del marcador llegan. */
export const AREA_RADIUS_MAX = 10_000;
export const AREA_POINTS_MAX = 96;
export const AREA_OFFSET_MAX = 30_000;
/** Cuántas fotos se le pueden poner a un marcador (ADR 0036) o a una estructura (ADR 0042). */
export const MARKER_PHOTOS_MAX = 3;
export const BACKUP_KINDS = /** @type {const} */ (['auto', 'manual', 'pre-restore', 'pre-migration', 'pre-gen-change', 'pre-import', 'pre-sync', 'pre-delete']);

/**
 * Cómo se acomoda la ventana compañera según lo que mide (ADR 0039). mini: solo la flecha, los bloques y las
 * coordenadas; compact: la brújula a un lado; full: una cosa abajo de la otra.
 * @param {{ width: number, height: number }} size
 * @returns {'mini'|'compact'|'full'}
 */
export function companionLayout({ width, height }) {
  if (height >= 372) return 'full';
  return height >= 280 && width >= 290 ? 'compact' : 'mini';
}
export const COMPANION_OPACITY = Object.freeze({ min: 0.4, max: 1 });

/** Versión más nueva del formato `.atlas.json` (exportar e importar un mundo) que se sabe leer. */
export const WORLD_FILE_FORMAT = 2;
export const WORLD_FILE_EXTENSION = '.atlas.json';

/** Versión más nueva que se sabe leer del archivo de cada dispositivo en la carpeta de sincronización (ADR 0009). */
export const SYNC_FILE_FORMAT = 2;

/**
 * @typedef {'unchecked'|'found'|'completed'|'missing'|'hidden'} StructureStatus
 *   hidden: el usuario no la quiere ver en el mapa (ADR 0037).
 * @typedef {'overworld'|'nether'|'end'} Dimension
 * @typedef {'pc'|'xbox'|'playstation'|'switch'|'mobile'|'otro'} Platform
 *
 * @typedef {object} World
 * @property {string} id
 * @property {string} name
 * @property {string} seed               Entero de 64 bits como texto.
 * @property {Platform} platform
 * @property {string|null} gameVersion   Versión del juego, p. ej. "1.21.132". Informativa.
 * @property {string} genVersion         Versión del motor fijada para este mundo, p. ej. "1.21.60".
 * @property {string|null} sourceFolder  Carpeta del juego si vino de la PC.
 * @property {boolean} isCustomMap       Hecho a mano o descargado: la semilla no dice cómo es la superficie.
 * @property {WorldRealMap|null} realMap El mapa real que usa (ADR 0031), o null: se dibuja con la semilla.
 * @property {string} createdAt
 * @property {string} updatedAt
 * @property {string|null} lastOpenedAt
 * @property {{ marks: Record<StructureStatus, number>, markers: number }} stats
 *
 * @typedef {object} WorldRealMap        Referencia a un mapa real. Es lo que se guarda en la base y se sincroniza; los datos van aparte.
 * @property {string} id                 UUID. Los datos de un mapa nunca cambian: volver a leer la copia da otro id.
 * @property {string} name               Cómo se llama el mundo del que se leyó.
 * @property {string} readAt             Cuándo se leyó.
 * @property {number} parts              Cuántos archivos de datos tiene, sin contar el índice.
 * @property {number} sizeBytes
 *
 * @typedef {object} RealMapInfo         Lo que se acaba de leer de una copia, antes de ligarlo a un mundo.
 * @property {string} id
 * @property {string} name
 * @property {string|null} seed
 * @property {string|null} gameVersion
 * @property {string} readAt
 * @property {number} parts
 * @property {number} sizeBytes
 * @property {number} chunks             Chunks de la superficie que se leyeron.
 * @property {{ x0: number, z0: number, x1: number, z1: number }} bounds   En bloques; x1 y z1 ya no son parte.
 * @property {boolean|null} custom       ¿La superficie no sale de su semilla? Null si no se pudo comparar.
 *
 * @typedef {object} RealMapArea         Dónde está un cuadro: [tx, tz, archivo (1, 2…), desde qué byte, cuántos bytes].
 *
 * @typedef {object} RealMapDimension
 * @property {number} x0                 En bloques; x1 y z1 ya no son parte.
 * @property {number} z0
 * @property {number} x1
 * @property {number} z1
 * @property {number} chunks
 * @property {Array<[number, number, number, number, number]>} near   Cuadros de 512 bloques (core/real-map/format.mjs).
 * @property {Array<[number, number, number, number, number]>} far    Cuadros de 512 píxeles de 16 bloques.
 *
 * @typedef {object} RealMapIndex        El índice de un mapa real (`index.json`).
 * @property {number} format
 * @property {string} id
 * @property {string} name
 * @property {string|null} seed
 * @property {string|null} gameVersion
 * @property {string} readAt
 * @property {boolean|null} custom
 * @property {string[]} surfaces         Los números de los cuadros de cerca son lugares de esta lista; el 0 es «nada».
 * @property {string[]} biomes           Igual para los biomas, con los nombres del motor; el 0 es «no se sabe».
 * @property {{ overworld?: RealMapDimension, end?: RealMapDimension }} dims
 *
 * @typedef {object} RealMapProgress     Cómo va la lectura de una copia.
 * @property {'unpacking'|'reading'|'saving'} step   unpacking: se está abriendo un .mcworld.
 * @property {number} done               De 0 a 1, en ese paso.
 *
 * @typedef {object} DetectedWorld       Mundo encontrado en la carpeta del juego (solo lectura).
 * @property {string} sourceFolder
 * @property {string} name
 * @property {string|null} seed
 * @property {string|null} gameVersion
 * @property {number} sizeBytes           0 si se pidió sin tamaños.
 * @property {string|null} lastPlayedAt
 * @property {boolean} alreadyAdded
 * @property {boolean} [isCustomMap]     Hecho a mano o descargado: trae la marca de plantilla, o lo guardado no se parece a su semilla. La UI lo avisa y lo pasa a worlds.add.
 * @property {string|null} error         Si no se pudo leer level.dat.
 *
 * @typedef {object} WorldPlayer        Dónde se quedó el jugador de esta PC la última vez que el juego guardó el mundo (solo lectura).
 * @property {Dimension} dim
 * @property {number} x                  El bloque de los pies.
 * @property {number} y
 * @property {number} z
 * @property {{ dim: Dimension, x: number, y: number, z: number }|null} bed   La cama o el nexo de reaparición; null si no hay.
 * @property {string} savedAt
 *
 * @typedef {object} CompanionState       La ventana compañera, en este equipo (ADR 0039).
 * @property {number} opacity            De COMPANION_OPACITY.min a max.
 * @property {boolean} mini              ¿Va en chico? Ver companionLayout().
 *
 * @typedef {object} StructureMark       Lo que el usuario sabe de una estructura predicha, o una que agregó él (ADR 0037).
 * @property {Dimension} dim
 * @property {string} type               Nombre del motor: "village", "igloo"...
 * @property {number} predX              (dim, type, predX, predZ) es la llave dentro del mundo.
 * @property {number} predZ
 * @property {StructureStatus} status
 * @property {number|null} realX         Dónde está de verdad, si no es donde dice el mapa: eso es una estructura movida
 *   (ADR 0041), y no es un estado. **Si hay X y Z reales, la estructura está ahí, diga lo que diga `status`**: el ícono,
 *   copiar coordenadas, la búsqueda y las distancias usan esa posición, y la predicha es solo la llave. Cambiar el estado
 *   no las borra (marks.set conserva lo que no viene): una estructura puede estar movida y ya completada. La Y sola no
 *   mueve nada: guarda la altura exacta.
 * @property {number|null} realY
 * @property {number|null} realZ
 * @property {string|null} note
 * @property {boolean} added             La agregó el usuario: el mapa no la predice. predX y predZ son donde la puso al agregarla
 *   (la llave); si después la cambia de lugar, el nuevo va en realX y realZ. Nunca es huérfana.
 * @property {MarkerPhoto[]} photos      Sus fotos, en orden; [] si no tiene (ADR 0042).
 * @property {string} genVersion         Versión con la que se hizo la predicción; en una agregada, la del mundo al agregarla.
 * @property {string} updatedAt
 *
 * @typedef {object} Marker              Marcador propio.
 * @property {string} id
 * @property {string} worldId
 * @property {Dimension} dim
 * @property {'base'|'storage'|'portal'|'farm'|'other'} category
 * @property {string} name
 * @property {number} x
 * @property {number|null} y
 * @property {number} z
 * @property {string|null} color        Llave de un color ("blue") o "#RRGGBB"; null = el de la categoría.
 * @property {string|null} icon         Llave de un ícono ("chest", "structure:village"); null = el de la categoría.
 *   Una llave que la interfaz no conoce se dibuja como null, pero se guarda, exporta y
 *   sincroniza tal cual (ui/src/map/marker-style.mjs).
 * @property {string|null} note
 * @property {string|null} contents     "Qué guardo aquí". Entra en la búsqueda.
 * @property {boolean} hidden            El usuario no lo quiere ver en el mapa. Es el único estado que tiene un marcador.
 * @property {MarkerPhoto[]} photos      Sus fotos, en orden; [] si no tiene.
 * @property {MarkerArea|null} area      Lo que abarca, si es una zona: una granja, un territorio, un radio. Null en un marcador normal.
 * @property {string} createdAt
 * @property {string} updatedAt
 *
 * @typedef {{ shape: 'circle', r: number } | { shape: 'polygon', points: Array<[number, number]> }} MarkerArea
 *   El área de una zona (ADR 0038). Se arma y se calcula con core/zones/area.mjs.
 *   circle: `r` bloques alrededor del marcador, de 1 a AREA_RADIUS_MAX.
 *   polygon: de 3 a AREA_POINTS_MAX esquinas, enteras y contadas desde el marcador ([dx, dz]), hasta AREA_OFFSET_MAX: al
 *   mover el marcador se mueve la zona. Van sobre las líneas entre bloques: de 0 a 16 es un chunk. Un rectángulo son cuatro.
 *
 * @typedef {object} MarkerPhoto         Una foto de un marcador (ADR 0036) o de una estructura (ADR 0042). La imagen va en un archivo aparte que nunca cambia.
 * @property {string} id                 Sale del contenido: la misma imagen tiene el mismo id en todos los dispositivos.
 * @property {number} width              En píxeles.
 * @property {number} height
 * @property {number} sizeBytes
 *
 * @typedef {object} SearchResult
 * @property {'marker'|'mark'} kind
 * @property {Dimension} dim
 * @property {number} x                  En una estructura, la posición real si se anotó (ver StructureMark.realX).
 * @property {number} z
 * @property {string} title
 * @property {string|null} snippet
 * @property {string} [markerId]
 * @property {string} [category]         Solo en marcadores, con color e icon: para dibujarlo igual que en el mapa.
 * @property {string|null} [color]
 * @property {string|null} [icon]
 * @property {MarkerArea|null} [area]    Solo en marcadores: si es una zona, para decir lo que mide.
 * @property {string} [type]
 * @property {number} [predX]            Solo en estructuras: la llave para seleccionarla (x, z es donde está).
 * @property {number} [predZ]
 *
 * @typedef {object} Snapshot            Foto de cómo se veía el mapa.
 * @property {string} id
 * @property {string} worldId
 * @property {Dimension} dim
 * @property {string} genVersion
 * @property {number} x0
 * @property {number} z0
 * @property {number} x1
 * @property {number} z1
 * @property {number} scale              Bloques por píxel.
 * @property {string} createdAt
 *
 * @typedef {object} Backup
 * @property {string} id                 Nombre del archivo, sin carpeta.
 * @property {'auto'|'manual'|'pre-restore'|'pre-migration'|'pre-gen-change'|'pre-import'|'pre-sync'|'pre-delete'} kind
 * @property {string} createdAt
 * @property {{ name: string, own: boolean }|null} device   De qué dispositivo es (ADR 0015). own: de este.
 *   Null en los respaldos de la 0.5.0 y anteriores, que no lo decían.
 * @property {number} sizeBytes
 * @property {{ worlds: number, markers: number, marks: number, snapshots: number }|null} summary   Null si no se pudo leer.
 * @property {string|null} [problem]      Por qué no se puede restaurar (dañado, o por ahora no se puede leer), para mostrarlo; null si está bien.
 *
 * @typedef {object} BackupStatus
 * @property {string|null} lastBackupAt
 * @property {'ok'|'error'|null} lastResult
 * @property {string|null} lastError      También si la carpeta que ya se usaba no está: la app no crea otra vacía.
 * @property {string} folder
 * @property {boolean} [folderMissing]    Solo viene (true) si la carpeta que ya se usaba no está: `list()` sale vacía y no se puede respaldar
 *   hasta que vuelva o se elija otra. `lastBackupAt` sigue diciendo cuándo fue el último.
 *
 * @typedef {object} Settings
 * @property {'dark'|'light'|'system'} theme
 * @property {import('../i18n/languages.mjs').LanguageChoice} language   "system": el del dispositivo (ADR 0021).
 * @property {string} backupFolder
 * @property {'daily-on-close'|'on-change'|'weekly'|'manual'} backupSchedule
 * @property {number} backupKeep          Respaldos automáticos que se conservan (30 por defecto).
 * @property {boolean} showUnreliable     Geodas, lagos de lava y barrancos. Apagado por defecto.
 * @property {boolean} showChunkGrid
 * @property {boolean} showSlimeChunks
 * @property {boolean} showTerrain        Sombras y costas según la altura del terreno (ADR 0022).
 * @property {boolean} showRealMap        Dibujar el mapa real en los mundos que tienen uno (ADR 0031). Encendido por defecto; le gana a showTerrain.
 * @property {boolean} checkUpdates
 * @property {string|null} syncFolder    Carpeta compartida para sincronizar, o Google Drive (GOOGLE_PLACE de core/sync; null = apagada). Es de este dispositivo: no viaja en los respaldos.
 *   En el teléfono es el permiso (content://…/tree/…) que dio el selector de carpetas de Android.
 * @property {string} deviceName          Cómo ven a este dispositivo los demás. Por defecto, el nombre de la PC.
 *
 * @typedef {object} WorldExport          Resultado de exportar un mundo.
 * @property {string} file                Ruta completa del `.atlas.json` escrito; en la web, su nombre.
 * @property {number} sizeBytes
 * @property {{ marks: number, markers: number, snapshots: number, photos: number }} counts   photos: de marcadores y estructuras.
 *
 * @typedef {object} WorldFilePreview     Lo que trae un `.atlas.json`, antes de importarlo.
 * @property {number} format
 * @property {string} exportedAt
 * @property {{ name: string, seed: string, platform: string, gameVersion: string|null, genVersion: string }} world
 * @property {{ marks: number, markers: number, snapshots: number, photos: number }} counts
 * @property {Array<{ id: string, name: string }>} sameSeed   Mundos de esta app con la misma seed (para unir).
 *
 * @typedef {object} WorldImport          Resultado de importar.
 * @property {World} world
 * @property {'new'|'merge'} mode
 * @property {{ marks: number, markers: number, snapshots: number }} added
 * @property {{ marks: number, markers: number }} updated   Solo al unir: se queda la versión más reciente.
 * @property {string|null} safetyBackupId                    Respaldo pre-import hecho antes de tocar nada. En la web, null: es una copia interna.
 *
 * @typedef {object} SyncDevice          Otro dispositivo que escribe en la carpeta de sincronización.
 * @property {string} deviceId
 * @property {string|null} name           Null si su archivo todavía no se pudo leer.
 * @property {string|null} updatedAt      Cuándo escribió su archivo por última vez (solo lo escribe si algo cambió).
 * @property {string|null} problem        Por qué no se pudo usar su archivo esta vez, o qué no se pudo unir (en español), o null.
 *
 * @typedef {object} SyncStatus
 * @property {'off'|'idle'|'syncing'|'error'} state   off: sin carpeta; error: el último intento falló.
 * @property {string|null} folder
 * @property {string|null} [folderLabel]   Cómo mostrar la carpeta, si la plataforma lo sabe mejor que la ruta
 *   (en el teléfono: "Teléfono › Documents › Bedrock Atlas › Sincronización" o "OneDrive › Sincronización").
 * @property {string|null} suggestedFolder  Carpeta que se sugiere (la de OneDrive), o null si no se encontró ninguna.
 * @property {string} deviceId
 * @property {string} deviceName
 * @property {string|null} lastSyncAt     Última vez que se sincronizó sin errores.
 * @property {string|null} lastError      Qué falló la última vez (en español), o null.
 * @property {number} revision            Sube cada vez que una sincronización cambia datos de este dispositivo:
 *   la interfaz vuelve a leer lo que muestra cuando cambia.
 * @property {{ worlds: number, marks: number, markers: number, removed: number }|null} lastChanges
 *   Qué trajo la última sincronización que cambió algo.
 * @property {SyncDevice[]} devices       Los otros dispositivos de la carpeta.
 * @property {{ direction: 'up'|'down', done: number, total: number }|null} realMaps   Los mapas reales que se están
 *   mandando (up) o trayendo (down), en archivos; null si no hay nada pendiente. Al terminar de llegar uno sube `revision`.
 * @property {string|null} realMapsError  Por qué no se pudo pasar un mapa real la última vez, o null. No detiene lo demás.
 * @property {{ direction: 'up'|'down', done: number, total: number }|null} photos   Lo mismo con las fotos de los marcadores y las estructuras (ADR 0036).
 * @property {string|null} photosError
 * @property {Array<{ name: string, into: string }>} joined   Mundos de aquí que se juntaron en otro desde que se abrió
 *   la app, porque en los otros dispositivos eran el mismo (ADR 0014). Antes se hace un respaldo.
 *
 * @typedef {object} UpdateStatus
 * @property {'unsupported'|'disabled'|'idle'|'checking'|'none'|'available'|'downloading'|'ready'|'published'|'error'} state
 *   unsupported: la app no está instalada (desarrollo); disabled: el usuario apagó checkUpdates.
 *   published, solo en Android: hay una versión nueva y la descarga la persona, con los enlaces de
 *   core/api/releases.mjs (ADR 0035). Ahí no se usan available, downloading ni ready.
 * @property {boolean} [searching]        Solo con published: se está buscando si ya salió otra más nueva.
 * @property {string} currentVersion
 * @property {string|null} version        Versión nueva, si hay.
 * @property {number|null} progress       0-100 mientras descarga.
 * @property {string|null} checkedAt
 * @property {string|null} error          Con published: por qué no se pudo revisar si ya salió otra.
 */

/**
 * Métodos disponibles. El nombre es también el canal de IPC.
 * Los argumentos van en orden; cada método devuelve una promesa.
 *
 * @type {Record<string, string>}  nombre → firma (documentación)
 */
export const API = {
  'app.info': '() => { version, newestGenVersion, dataDir, platform?, capabilities?, dataProtected?, installed? }  // platform y capabilities: core/api/capabilities.mjs (sin ellos, es el escritorio). dataProtected, en el teléfono y en la web: ¿el sistema prometió no borrar los datos si falta espacio? (null: no se sabe). installed, solo en la web: ¿se abrió desde su ícono y no en una pestaña?',
  'app.showInFolder': '(filePath) => void  // abre el Explorador con el archivo seleccionado; solo escritorio',

  'updates.status': '() => UpdateStatus  // en Android, si ya toca revisar, empieza a buscar',
  'updates.check': '() => UpdateStatus  // busca ahora (si checkUpdates está apagado también, a pedido del usuario)',
  'updates.install': '() => void  // cierra la app (con su respaldo al cerrar) e instala la versión descargada',

  // La ventana compañera (ADR 0039), solo en la PC
  'companion.open': '() => void  // la abre; si ya está abierta, la trae al frente',
  'companion.close': '() => void',
  'companion.state': '() => CompanionState',
  'companion.update': '({ opacity?, mini? }) => CompanionState  // mini: true la hace chica y recuerda cómo estaba; false la regresa',

  'worlds.list': '() => World[]',
  'worlds.get': '(id) => World|null',
  'worlds.detectLocal': '({ sizes? }) => DetectedWorld[]  // anota la versión del juego en los ya agregados si subió, sin contar como edición (conserva updatedAt); sizes: false no mide las carpetas (más rápido)',
  'worlds.player': '(id) => WorldPlayer|null  // solo en la PC: lo lee de la carpeta del mundo (sourceFolder). Null si no vino de esta PC, ya no está ahí o el juego todavía no guarda a nadie. Se puede pedir seguido: si los archivos del mundo no cambiaron, da lo mismo de antes sin volver a leer la base',
  'worlds.add': '({ name, seed, platform, gameVersion, genVersion?, sourceFolder?, isCustomMap? }) => World  // sin genVersion, se calcula con el motor. Con sourceFolder, si ya está el mismo mundo sin carpeta (o con una que ya no existe en esta PC), le pone esta y devuelve ese',
  'worlds.update': '(id, { name?, platform?, gameVersion?, genVersion?, isCustomMap?, lastOpenedAt? }) => World  // cambiar genVersion hace antes un respaldo pre-gen-change',
  'worlds.remove': '(id) => void  // antes respalda (pre-delete; en el teléfono, una copia interna); si no se puede, no borra y falla',
  'worlds.export': '(id, filePath, { photos? }) => WorldExport  // escribe un .atlas.json con el mundo, sus marcas, marcadores y fotos; con photos: false, sin las de los marcadores y las estructuras. En la web no hay rutas: filePath es lo que dio dialog.saveFile, y el archivo queda listo para dialog.deliverFile',
  'worlds.previewImport': '(filePath) => WorldFilePreview  // lee y valida el archivo sin cambiar nada',
  'worlds.import': '(filePath, { mode: "new"|"merge", targetWorldId? }) => WorldImport  // nunca borra marcas ni marcadores; antes respalda (pre-import)',

  // Mapa real (ADR 0031). Leer una copia, solo en la PC; ligar, dibujar y sincronizar, en todos.
  'realMaps.read': '(path) => RealMapInfo  // lee una copia del mundo: una carpeta de worlds.detectLocal, una elegida con dialog.pickFolder o un .mcworld de dialog.openFile. Queda guardado en este dispositivo sin ligar. De a una: si ya hay otra en curso, falla',
  'realMaps.progress': '() => RealMapProgress|null  // null si no se está leyendo nada',
  'realMaps.cancel': '() => void  // detiene la lectura en curso: realMaps.read falla con el mensaje «Se canceló…»',
  'realMaps.discard': '(mapId) => void  // borra lo que se leyó y no se ligó a ningún mundo; si alguno lo usa, no hace nada',
  'realMaps.link': '(worldId, mapId|null) => World  // el mundo usa ese mapa (y toma de él isCustomMap, si se sabe); null lo quita',
  'realMaps.index': '(mapId) => RealMapIndex|null  // null si los datos no están completos en este dispositivo',
  'realMaps.tile': '(mapId, { dim, level: "near"|"far", tx, tz }) => Uint8Array|null  // un cuadro comprimido (core/real-map/format.mjs); null si ahí no hay nada',

  'marks.list': '(worldId, dim) => StructureMark[]',
  'marks.set': '(worldId, { dim, type, predX, predZ, status, realX?, realY?, realZ?, note?, photos?, added?, genVersion }) => StructureMark  // lo opcional que no viene se conserva; null lo borra. photos: como en markers.create. added: true agrega una estructura que el mapa no predice; para quitarla, marks.clear',
  'marks.setMany': '(worldId, input[]) => StructureMark[]  // lo mismo que marks.set con cada una: todas o ninguna, en ese orden; hasta MARKER_BATCH_MAX. Con todos los campos de unas marcas de antes, las deja como estaban',
  'marks.clear': '(worldId, { dim, type, predX, predZ }) => void  // vuelve a "unchecked"',
  'marks.clearMany': '(worldId, key[]) => void  // todas o ninguna; la que no tiene marca se ignora',

  'markers.list': '(worldId, dim?) => Marker[]',
  'markers.create': '(worldId, { dim, category, name, x, y?, z, color?, icon?, note?, contents?, hidden?, photos?, area? }) => Marker  // photos: las que devolvió photos.save, hasta MARKER_PHOTOS_MAX',
  'markers.createMany': '(worldId, input[]) => Marker[]  // todos o ninguno, en ese orden; hasta MARKER_BATCH_MAX',
  'markers.update': '(id, patch) => Marker',
  'markers.updateMany': '(id[], patch) => Marker[]  // el mismo cambio en todos, o en ninguno; el que ya no está se ignora',
  'markers.remove': '(id) => void',
  'markers.removeMany': '(id[]) => void  // todos o ninguno; el que ya no está se ignora',

  // Fotos de los marcadores (ADR 0036) y de las estructuras (ADR 0042)
  'photos.save': '({ bytes: Uint8Array, width, height }) => MarkerPhoto  // guarda la imagen (WebP o JPEG, ya achicada y sin metadatos). Queda en un marcador o en una estructura al mandarla en `photos`; si no, se borra sola después de 30 días',
  'photos.read': '(id) => Uint8Array|null  // null si todavía no está en este dispositivo',

  'search.query': '(worldId, text) => SearchResult[]  // marcadores (nombre, nota, contenido) y notas de estructuras',

  'snapshots.list': '(worldId) => Snapshot[]',
  'snapshots.save': '(worldId, { dim, genVersion, x0, z0, x1, z1, scale, png: Uint8Array }) => Snapshot',
  'snapshots.read': '(id) => Uint8Array  // el PNG',

  'backups.status': '() => BackupStatus',
  'backups.list': '() => Backup[]  // también los que no se pueden leer, con problem',
  'backups.create': '(kind = "manual") => Backup',
  'backups.restore': '(id) => { safetyBackupId }  // antes de restaurar respalda el estado actual (pre-restore)',

  'sync.status': '() => SyncStatus',
  'sync.now': '() => SyncStatus  // lee los archivos de los demás dispositivos, une y escribe el de este (ADR 0009)',
  'sync.connectGoogle': '() => string|null  // abre Google para dar el permiso y devuelve el valor para el ajuste syncFolder (null si se canceló). Desconectar: syncFolder = null (ADR 0019)',

  'settings.get': '() => Settings',
  'settings.set': '(patch) => Settings',

  'dialog.pickFolder': '() => string|null  // en el teléfono abre el selector de carpetas de Android y devuelve el permiso (content://…); solo sirve para la sincronización',
  'dialog.saveFile': '({ title?, defaultName?, filters? }) => string|null  // en la web no pregunta nada: devuelve el nombre del archivo',
  'dialog.openFile': '({ title?, filters? }) => string|null  // en la web, un nombre que solo sirve para worlds.previewImport e import',
  'dialog.deliverFile': '(file) => "shared"|"downloaded"|null  // solo en la web: le da a la persona el archivo que armó worlds.export, con el menú de compartir o como descarga (null si lo canceló). Se llama al tocar un botón',
};

export const API_METHODS = Object.keys(API);

/**
 * Métodos que responde el proceso principal de Electron y no `createServices()`:
 * diálogos del sistema, el Explorador, las actualizaciones de la app instalada y la ventana compañera.
 */
export const MAIN_PROCESS_METHODS = /** @type {const} */ ([
  'dialog.pickFolder',
  'dialog.saveFile',
  'dialog.openFile',
  'dialog.deliverFile',
  'app.showInFolder',
  'updates.status',
  'updates.check',
  'updates.install',
  'companion.open',
  'companion.close',
  'companion.state',
  'companion.update',
]);
