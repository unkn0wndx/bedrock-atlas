# 0010. App de Android con Capacitor y SQLite en WebAssembly

Fecha: 2026-12-22. Estado: aceptada. La sincronización y las copias internas con fecha llegaron después: [ADR 0011](0011-sincronizacion-en-el-telefono.md).

## Contexto

La fase 5 del roadmap pide la app en el teléfono. La primera parte es Android: el mapa, los estados de las estructuras, los marcadores y los mundos escritos a mano (como los de Xbox). No entran todavía: buscar mundos de la PC, respaldos en una carpeta, archivos `.atlas.json`, diálogos de archivos ni actualizaciones automáticas. La sincronización por carpeta (ADR 0009) llega después, pero el diseño tiene que dejarle lugar.

Lo que ya teníamos:

- La interfaz en React solo habla con `window.atlas` (`core/api/contract.mjs`), el motor (`engine/index.mjs`) y `core/tools`.
- `core/db` recibe una conexión ya abierta con la forma de `DatabaseSync` de `node:sqlite`: `exec(sql)` y `prepare(sql)` con `run`, `get` y `all`, todo **síncrono**, transacciones con `SAVEPOINT` y búsqueda con FTS5 (`unicode61 remove_diacritics 2`).
- La regla 1 de `AGENTS.md`: `core/` y `engine/` no dependen de la plataforma.

Opciones para la base en el teléfono:

1. **Plugin nativo de SQLite para Capacitor** (por ejemplo `@capacitor-community/sqlite`). La API es asíncrona: habría que reescribir `core/db` con `await` en cada consulta, o tener dos versiones. Además, FTS5 depende de cómo venga compilado SQLite en cada teléfono.
2. **sql.js o la base en memoria guardada en IndexedDB.** Se pierde lo que no se alcanzó a guardar si Android cierra la app, y guardar copia la base entera cada vez.
3. **`@sqlite.org/sqlite-wasm` (la versión oficial de SQLite en WebAssembly) con el VFS `opfs-sahpool` en un Web Worker.** Es síncrono dentro del Worker, trae FTS5, guarda cada cambio en el almacenamiento privado del origen (OPFS) y no necesita los encabezados COOP/COEP (el VFS `opfs` normal sí los necesita, y el servidor local de Capacitor no los pone).

## Decisión

- **Base:** opción 3. `platform/mobile/sqlite.mjs` adapta `sqlite3.oo1.DB` a la forma de `DatabaseSync` (mismos errores con booleanos y `undefined`, `get()` sin fila da `undefined`, `run()` devuelve `{ changes, lastInsertRowid }`). Se abre `/atlas.db` en la carpeta `.bedrock-atlas` de OPFS con `foreign_keys = ON`, `journal_mode = TRUNCATE` y `synchronous = NORMAL`. `core/db` se usa sin cambios, con las mismas migraciones.
- **Servicios:** `platform/mobile/services.mjs` implementa el contrato sobre `core/db` y el motor. Corre en un Worker (`platform/mobile/db-worker.mjs`). La ventana arma `window.atlas` con `app/mobile/bridge.mjs`: cada método viaja por `postMessage`, igual que el preload de Electron con el IPC.
- **Copias internas:** antes de migrar el esquema o de cambiar la generación de un mundo se guarda una copia de la base (`atlas-pre-migration.db`, `atlas-pre-gen-change.db`) en el mismo almacenamiento. Al abrir se pide `navigator.storage.persist()` para que el sistema no borre los datos si falta espacio.
- **Capacidades:** `app.info()` puede devolver `platform` y `capabilities` (`core/api/capabilities.mjs`). Si faltan, es el escritorio y puede todo: los servicios de escritorio no cambian. La interfaz esconde lo que la plataforma no tiene. Los métodos igual existen y fallan con un mensaje en español. La excepción son los grupos que la interfaz detecta por su ausencia (`atlas.sync`): en el teléfono no se exponen mientras no funcionen (`platform/mobile/methods.mjs`).
- **Diseño:** el mismo código de la interfaz, sin otra copia. Con `(max-width: 599px), (pointer: coarse) and (max-height: 499px)` (`PHONE_QUERY` en `ui/src/components/phone.js`, repetida en `app.css` y `map.css`) el mapa ocupa la pantalla, el detalle va en un panel que sube desde abajo y la navegación queda abajo (a la izquierda con el teléfono acostado). Los gestos (un dedo mueve, dos dedos acercan, tocar selecciona, doble toque acerca) están en `ui/src/map/gestures.mjs`. El botón Atrás de Android cierra lo que esté abierto y, si no hay nada, minimiza la app.
- **Empaquetado:** Capacitor, con el proyecto nativo en `app/android` y la UI compilada en `dist-android/` por `app/mobile/vite.config.mjs`. Esa configuración solo cambia la entrada (`app/mobile/main.mjs`), agrega `viewport-fit=cover` y ajusta el puerto de la CSP. Los comandos están en `app/mobile/android.mjs` y `docs/android.md`.

## Consecuencias

- Los datos viven dentro de la app. Si se desinstala o se borran sus datos desde los ajustes del teléfono, se pierden. Hasta que llegue la sincronización no hay respaldo fuera del teléfono. Ajustes lo dice.
- Hace falta un WebView con OPFS y `createSyncAccessHandle` (Chrome 108 o más nuevo). `capacitor.config.json` pide al menos la versión 110. Lo probamos en el emulador con Android 17 y WebView 149.
- El VFS `opfs-sahpool` abre la base en exclusiva: una sola pestaña o Worker a la vez. En la app hay un solo WebView, así que no importa. Sí importa si alguien abre la UI del teléfono en dos pestañas de un navegador: la segunda no abre los datos.
- El APK de depuración pesa unos 6 MB (sqlite3.wasm suma unos 0.9 MB y el motor, 0.8 MB). En el emulador, la interfaz aparece en 1 a 1.5 s y el mapa con estructuras, en unos 6.5 s desde que se abre la app.
- Una migración nueva de `core/db` corre igual en el teléfono. Las pruebas de `platform/mobile/` usan sqlite-wasm en memoria con Node y revisan que el teléfono implemente cada método del contrato que expone. Si se agrega un método, hay que decidir qué hace el teléfono.
- La sincronización en el teléfono va a necesitar un plugin propio para leer y escribir la carpeta compartida con el selector de carpetas de Android. El plan está en `docs/android.md`.

**Nota (2026-12-24):** la respuesta a `navigator.storage.persist()` se ignoraba. Ahora se anota, se pide otra vez cuando ya hay datos y llega a la interfaz (`app.info().dataProtected`), que propone encender la sincronización una sola vez. No se avisa si no se sabe la respuesta: sería asustar sin motivo. Detalles en `docs/android.md`.
