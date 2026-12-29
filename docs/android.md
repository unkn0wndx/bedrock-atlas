# App de Android

La misma interfaz de React, `core/` y el motor en WebAssembly, empaquetados con [Capacitor](https://capacitorjs.com/). Por qué así y cómo se guardan los datos: [ADR 0010](decisions/0010-app-de-android.md). La sincronización con la PC: [ADR 0011](decisions/0011-sincronizacion-en-el-telefono.md) y [más abajo](#sincronización).

## Qué tiene

- **Sí:** el mapa (superficie, Nether y End), los estados y notas de las estructuras, los marcadores con su búsqueda, las herramientas, el [mapa real](decisions/0031-mapa-real-de-una-copia.md) de los mundos hechos a mano que se leyó en la PC, los mundos de cualquier plataforma, también los de la PC, escritos con su semilla y su versión (agregar, editar y borrar), Inicio con su buscador, la Guía y las guías del juego (ADR 0020), y la sincronización con la PC por Google Drive (ADR 0019) o por una carpeta (ADR 0009).
- **No:** buscar mundos de la PC, leer el mapa real de una copia, respaldos en una carpeta, exportar o importar `.atlas.json`, diálogos de archivos (salvo el selector de la carpeta de sincronización) e instalar sola una versión nueva: la app avisa y abre la descarga ([ADR 0035](decisions/0035-aviso-de-version-nueva-en-android.md)). La interfaz los esconde (ver `core/api/capabilities.mjs`) y, si algo los llama, falla con un mensaje en español.

## Requisitos

- Node y `npm ci`, como para el escritorio. Los paquetes de Capacitor y sqlite-wasm van en `devDependencies` y no corren nada al instalarse: `npm ci` no necesita el SDK de Android.
- Para compilar el APK: [Android Studio](https://developer.android.com/studio) (trae el JDK 21 en `jbr/`) y el SDK de Android con la plataforma 37 (`compileSdk`/`targetSdk` 37, `minSdk` 26). Gradle 9.8 y el plugin de Android 9.4 se bajan solos con `gradlew`, que compara Gradle con su suma oficial (`distributionSha256Sum` en `gradle-wrapper.properties`): al subir de versión se cambian la dirección y la suma, que está en https://gradle.org/release-checksums/.
- `app/mobile/android.mjs` usa `JAVA_HOME` y `ANDROID_HOME` si existen. Si no, busca el JDK de Android Studio y el SDK en `%LOCALAPPDATA%\Android\Sdk`, solo para sus propios comandos: no cambia las variables del sistema.

## Comandos

```powershell
npm run android:sync                 # compila la UI del teléfono (dist-android/) y la copia a app/android
npm run android:build                # lo anterior y arma el APK de depuración
npm run android:run                  # lo anterior, lo instala en el teléfono o emulador y lo abre
npm run android:run -- --device emulator-5554   # elige el dispositivo si hay más de uno (o ANDROID_SERIAL)
npm run build:android-ui             # solo la UI del teléfono, en dist-android/
npm run dev:android-ui               # la UI del teléfono con Vite, en el puerto 5174
```

El APK queda en `app/android/app/build/outputs/apk/debug/app-debug.apk`, firmado con la llave de depuración de Android Studio. La versión sale de `package.json` (`0.1.0` → `versionName` 0.1.0 y `versionCode` 100).

Nada de esto entra en el instalador de Windows: `electron-builder.yml` deja fuera `platform/mobile` y no incluye `app/mobile`, `app/android` ni `dist-android` (lo revisa `app/electron/packaging.test.mjs`).

## Probar en un emulador

1. En Android Studio → Device Manager, crea un dispositivo con una imagen de Google APIs o Play Store (Android 14 o más nuevo).
2. Ábrelo desde Android Studio o con `emulator -avd <nombre>` (en `%LOCALAPPDATA%\Android\Sdk\emulator`; `-no-window` lo abre sin ventana).
3. `npm run android:run` (con `--device` si hay más de uno conectado).
4. Para ver la consola y el DOM: en Chrome, `chrome://inspect` → el WebView de Bedrock Atlas. La versión de depuración lo permite.

Lo que se revisó en el emulador (Android 17, WebView 149, pantalla de 1280 × 2856):

- Agregar un mundo con su semilla, abrir el mapa, moverlo con un dedo, acercar con dos dedos y con doble toque, tocar una estructura, cambiar su estado, agregar un marcador y buscarlo.
- Cerrar la app a la fuerza (`am force-stop`), abrirla de nuevo y reinstalarla con `adb install -r`: el mundo, el estado y el marcador siguen ahí.
- El botón Atrás: primero cierra el teclado, luego el diálogo, luego quita la selección o baja el panel, desde otra pantalla vuelve al mapa y, si no hay nada más, minimiza la app.
- Con el teléfono acostado, la navegación pasa a la izquierda, el encabezado del mapa queda en un renglón y el detalle se abre al lado del mapa, con una barra abajo para abrirlo.
- El aviso de versión nueva (2026-12-26, pantalla de 720 × 1600), con una compilación que decía ser la 0.12.0: encuentra la 0.13.0 en GitHub, «Descargar» y «Ver la versión nueva» abren Chrome, y al volver a la app el aviso sigue ahí. No se descargó ni se instaló el APK desde ahí.
- Las fotos de un marcador (2026-12-27, Android 17, pantalla de 720 × 1600), con la cámara virtual: «Tomar foto» abre la app de cámara sin pedir permiso, la foto queda derecha y sin datos, el original se borra al volver, y Atrás cierra la foto en grande. Falta probarlo en un teléfono de verdad, sobre todo con mucha memoria en uso: si Android cierra la app mientras la cámara está abierta, lo que se estaba escribiendo se pierde.

Los dos dedos se probaron con eventos táctiles de Chrome DevTools: el emulador no hace gestos de dos dedos con `adb`. Conviene revisarlos en un teléfono de verdad.

## Cómo está armado

| Archivo | Qué hace |
| --- | --- |
| `capacitor.config.json` | Id `io.github.unkn0wndx.bedrockatlas`, nombre, `webDir: dist-android`, proyecto en `app/android`, WebView 110 o más nuevo. |
| `app/mobile/vite.config.mjs` | La configuración de la UI de escritorio con otra entrada, `viewport-fit=cover`, el puerto 5174 en la CSP (solo en desarrollo) y los avisos de licencias dentro del APK. |
| `app/mobile/main.mjs` | Arma `window.atlas`, marca `data-platform="android"`, conecta el botón Atrás, el color de las barras del sistema y el aviso de "la app salió o volvió a la pantalla" para la sincronización, y carga la UI. |
| `app/mobile/bridge.mjs` | `window.atlas` sobre `postMessage` al Worker de los datos. Atiende lo que el Worker le pide a la carpeta y abre el selector de carpetas. |
| `app/mobile/folder-access.mjs` | El plugin `FolderAccess` visto desde JS (solo en la app de Android). |
| `app/android/.../FolderAccessPlugin.kt` | El plugin nativo: id del dispositivo, selector de carpetas con permiso guardado, listar, leer y escribir (ver [Sincronización](#sincronización)). |
| `app/mobile/android.mjs` | Los comandos `android:*`. |
| `platform/mobile/db-worker.mjs` | La entrada del Worker en Android, con sus plugins. |
| `platform/mobile/data-worker.mjs` | Lo que hace el Worker: abre la base, arranca la sincronización y responde cada método. Lo usa también la web. |
| `platform/mobile/services.mjs` | El contrato sobre `core/db` y el motor, con los mensajes de lo que no está. |
| `platform/mobile/methods.mjs` | Qué métodos tiene `window.atlas` en el teléfono (todos los del contrato; `dialog.pickFolder` lo atiende la ventana). |
| `core/sync/port-sync.mjs` | Cuándo y cómo se sincroniza, sobre `core/sync` y `core/db/sync.mjs`. Lo usa también la PC con Google Drive. |
| `core/sync/folder-port.mjs` | Leer los archivos de los demás y escribir el propio, con los mensajes de error. |
| `platform/mobile/sync-folder.mjs` | Lo propio de la carpeta del teléfono: reconocer el permiso del selector y cómo se muestra. |
| `app/android/.../GoogleAccessPlugin.kt` | El plugin nativo que pide el permiso de Google Drive (ver [Conectar con Google](#conectar-con-google)). |
| `app/mobile/google-access.mjs` | Ese plugin visto desde la ventana, con sus mensajes. |
| `app/android/.../CameraPhotosPlugin.kt`, `app/mobile/camera-photos.mjs` | Borrar el original que deja la cámara al tomar la foto de un marcador ([ADR 0036](decisions/0036-fotos-en-los-marcadores.md)). |
| `platform/mobile/host.mjs` | Los pedidos del Worker a la ventana (`device`, `access`, `list`, `read`, `write`...). |
| `platform/mobile/sqlite.mjs` | sqlite-wasm con la forma de `node:sqlite`, en OPFS, y las copias internas de la base. |
| `platform/mobile/real-map-store.mjs` | Los archivos de los mapas reales, en OPFS. |
| `platform/mobile/photo-store.mjs` | Las fotos de los marcadores y las estructuras, en OPFS. |
| `platform/mobile/sqlite-patch.mjs` | Arreglo a sqlite-wasm al compilar, para cuando el sistema cierra los archivos ([ADR 0028](decisions/0028-version-web-instalable.md)). |
| `ui/src/components/phone.js` | `PHONE_QUERY` y `usePhoneLayout()`. |
| `ui/src/components/back-button.js` | El botón Atrás como evento `atlas:back` y `useBackHandler()`. |
| `ui/src/map/gestures.mjs` | Cálculos de los gestos y del panel de abajo (con pruebas). |
| `ui/src/screens/map/MapSheet.jsx` | El panel de abajo del mapa: cerrado, a media pantalla o completo. |

En el escritorio nada de esto cambia: sin `capabilities` en `app.info()` la interfaz muestra todo, y las reglas de CSS del teléfono solo aplican con pantallas angostas o táctiles acostadas.

## Datos en el teléfono

- La base vive en OPFS, en la carpeta `.bedrock-atlas` del almacenamiento del WebView. No se ve desde el explorador de archivos.
- Copias internas de la base, en el mismo lugar (`platform/mobile/sqlite.mjs`): antes de migrar el esquema (`atlas-pre-migration-<fecha>.db`, se queda la última), antes de cambiar la generación de un mundo (`atlas-pre-gen-change-<fecha>.db`), antes de borrar un mundo en el teléfono (`atlas-pre-delete-<fecha>.db`) y antes de que una sincronización borre un mundo (`atlas-pre-sync-<fecha>.db`). De esas tres se quedan las 3 más nuevas de cada tipo. Si la copia falla, no se cambia nada.
- Las fotos de los marcadores y las estructuras van en la carpeta `fotos` de OPFS, ya achicadas y sin datos. «Tomar foto» abre la app de cámara: la app **no** declara el permiso `CAMERA` (si lo declara, Android obliga a pedirlo), solo `<queries>` para saber si hay una cámara y un `FileProvider` que le presta `Pictures`, en la carpeta externa de la app. Ahí queda el original un momento, hasta que se hizo la copia.
- El id del dispositivo para la sincronización vive fuera de la base, en `atlas-device.json` de la carpeta `no_backup` de la app: ni restaurar una copia ni la copia de seguridad de Android lo pasan a otro teléfono.
- **Desinstalar la app o borrar sus datos borra todo** lo que no se haya pasado a otro dispositivo con la sincronización. El proyecto deja `android:allowBackup="true"` (la copia de seguridad de Android en Google Drive), pero no probamos si esa copia incluye OPFS.
- Al abrir, la app le pide al sistema que no borre sus datos si falta espacio (`navigator.storage.persist()`) y anota la respuesta en la consola del WebView. Si no lo concede, lo pide otra vez en esa sesión cuando el usuario guarda un mundo, un marcador o una marca (`app/mobile/storage-care.mjs`). La respuesta sale en `app.info().dataProtected` (`null`: no se sabe). No sabemos qué contesta el WebView en un teléfono de verdad: puede que siempre diga que no.
- Si dijo que no y la sincronización está apagada, Ajustes → App → Tus datos lo dice, e Inicio muestra un aviso cuando el mundo abierto ya tiene al menos 5 anotaciones. Sale hasta que se toca «Ahora no» o «Ir a Sincronización», y después no vuelve (`ui/src/screens/home/data-care.js`).

## Sincronización

El teléfono usa la misma carpeta y el mismo formato que la PC (ADR 0009): escribe solo `atlas-sync-<id>.json` y lee los de los demás. La unión es la de `core/sync` (`planSync`, `collectRemotes`, `safetyKindFor`) y `core/db/sync.mjs`, igual que en el escritorio. Por qué así: [ADR 0011](decisions/0011-sincronizacion-en-el-telefono.md) y [ADR 0014](decisions/0014-sincronizacion-que-no-pierde-datos.md).

### Para el usuario

Ajustes → Sincronización → «Elegir carpeta…» abre el selector de carpetas de Android. Ahí se elige la misma carpeta de la nube que en la PC, «Usar esta carpeta» y «Permitir». «¿Cómo la encuentro?» explica los pasos para Google Drive y OneDrive, y el plan B. La sección muestra la carpeta como "Teléfono › Documents › …" o "OneDrive › Sincronización" y el mismo estado que en la PC.

- **Plan A: OneDrive en el selector.** Con la app de OneDrive instalada y con sesión, "OneDrive" aparece en el menú (☰) del selector y se elige la carpeta directamente.
- **Plan B: una copia en el teléfono.** Si OneDrive no aparece, una app como FolderSync o Autosync copia esa carpeta de OneDrive a una del teléfono (por ejemplo Documentos › Bedrock Atlas › Sincronización) en los dos sentidos, y en Bedrock Atlas se elige esa carpeta local. Funciona sin conexión; los cambios tardan lo que tarde esa app en copiar.
- **Plan C: Google Drive en los dos.** En un teléfono de verdad (2026-12-22) OneDrive no apareció en el selector y Google Drive sí. Con Google Drive para escritorio en la PC, en los dos se elige la misma carpeta de Drive (en la PC, dentro de «Mi unidad», por ejemplo `Mi unidad\Bedrock Atlas\Sincronización`). Falta confirmar que Drive deje «Usar esta carpeta» y cuánto tardan en llegar los cambios de la PC al teléfono; si no deja, queda el plan B.

Los dos textos están en Ajustes, en "¿Cómo la encuentro?" (`ui/src/screens/settings/SyncSection.jsx`). La interfaz sabe que está en el teléfono por la capacidad `folderPaths` (en el escritorio las carpetas son rutas; en el teléfono, permisos `content://`).

### Conectar con Google

Lo más fácil si hay una cuenta de Google: Ajustes → Sincronización → «Conectar con Google», elegir la cuenta y aceptar, en cada dispositivo. No hay que instalar nada ni elegir carpetas. Los archivos quedan en una carpeta oculta de su Drive que solo ve Bedrock Atlas ([ADR 0019](decisions/0019-vinculo-con-google-drive.md)).

- **El permiso** lo da `AuthorizationClient` de los servicios de Google y lo guarda el teléfono. La ventana abre la pantalla de Google (`sync.connectGoogle`); después el Worker pide el acceso sin mostrar nada (`googleToken` en `platform/mobile/host.mjs`) y habla con Drive directamente (`core/sync/google-drive.mjs`).
- **Google reconoce la app por su id y su firma.** Cada combinación necesita su cliente de tipo Android en la consola: uno para la app publicada y otro para la de depuración. Sin el cliente, Google rechaza la conexión y la app lo dice.
- **La versión de depuración** (`npm run android:run`) tiene otro id, `io.github.unkn0wndx.bedrockatlas.prueba`, y se llama "Atlas prueba": se instala junto a la publicada y no comparte sus datos. El SHA-1 de su llave se ve con `keytool -list -v -keystore ~/.android/debug.keystore -storepass android`.
- **Sin los servicios de Google** el botón no sale y queda la carpeta compartida.

En el emulador (2026-12-23, Android 17, sin ninguna cuenta) se revisó que el botón abre la ventana de Google, que volver atrás no deja nada a medias ni muestra un error, y que el Worker llega a la API de Drive. Ese mismo día se conectó con una cuenta en un Galaxy S26 Ultra, y los mundos y marcadores pasaron entre el teléfono y la PC en los dos sentidos.

### Cómo está armado

- **El plugin `FolderAccess`** (`FolderAccessPlugin.kt`, registrado en `MainActivity`) usa el Storage Access Framework, así que sirve con cualquier proveedor del selector: `pickFolder()` abre `ACTION_OPEN_DOCUMENT_TREE` y guarda el permiso (`takePersistableUriPermission`, lectura y escritura); `hasAccess`, `releaseAccess`, `describe`, `listFiles`, `readFile` (UTF-8 estricto, hasta 64 MiB) y `writeFile`. Todo corre en un hilo aparte, una operación a la vez. Los errores traen `code`: `NO_ACCESS`, `NOT_FOUND`, `LOADING`, `PROVIDER`, `TOO_LARGE`, `NOT_TEXT` o `IO`; `platform/mobile/sync-folder.mjs` los pasa a palabras simples.
- **Escribir:** primero `<nombre>.tmp`, después se borran el archivo viejo y sus repetidos, y se renombra el `.tmp` (`mode: "rename"`), como en la PC. Si el proveedor no deja renombrar o borrar (pasa con algunos de la nube), se reescribe el archivo encima con `"wt"` (`mode: "truncate"`). En ese caso otro dispositivo puede leerlo a medias: le sale inválido, lo salta y lo vuelve a leer en la próxima vuelta. Un archivo que falta por un momento no borra nada (los borrados solo viajan como lápidas).
- **Quién hace qué:** la sincronización corre en el Worker de la base (`core/sync/port-sync.mjs`), junto a los datos. El plugin solo existe en la ventana, así que el Worker le pide cada operación por `postMessage` (`platform/mobile/host.mjs`: `{ kind: 'host', id, op, args }` y la respuesta `{ kind: 'host-reply', … }`, con 90 s de espera). Leer y escribir la carpeta pasa fuera de la cola de la base; planear, hacer la copia interna y aplicar, dentro, así la interfaz nunca ve la base a medias. El selector (`dialog.pickFolder`) lo abre la ventana directamente.
- **Lista a medias:** un proveedor de la nube puede entregar la lista mientras todavía carga (`EXTRA_LOADING`). El plugin espera a que termine, hasta 20 s; si no termina falla con `LOADING`, y si el proveedor da un error (`EXTRA_ERROR`), con `PROVIDER`. Esa vuelta no escribe nada, el estado lo dice y se repite a los 30 s. Sin esto parecería que el archivo propio no existe y se crearía otro con el mismo nombre.
- **Repetidos:** la nube acepta dos archivos con el mismo nombre, así que `listFiles` devuelve el id de cada uno y `readFile` lee por id. De cada dispositivo se usa el más nuevo. Al escribir, el plugin borra todos los repetidos propios, también los que terminan en ` (N).json`.
- **El id del dispositivo** lo da el plugin (`device()`): un UUID en `no_backup/atlas-device.json`, y como nombre el del teléfono en los ajustes de Android. Sin plugin (la UI del teléfono abierta en un navegador) no hay sincronización y Ajustes lo dice. Instalar un APK encima lo conserva; desinstalar la app o borrar sus datos crea otro. Con Google Drive, el archivo del id anterior se quita solo ([ADR 0034](decisions/0034-instalaciones-anteriores.md)).
- **El permiso:** se guarda la dirección `content://…/tree/…` en el ajuste `syncFolder`. Antes de cada vuelta se revisa que el permiso siga; si se perdió (se desinstaló la app de la nube o se quitó en los ajustes), el estado dice "Bedrock Atlas ya no tiene permiso para usar la carpeta de sincronización. Elígela otra vez en Ajustes." Cambiar o apagar la carpeta suelta el permiso anterior.

### Cuándo sincroniza

- Al abrir la app (a los 2 s) y al volver a ella (a los 1.5 s, con `appStateChange` de `@capacitor/app`).
- Cada 3 minutos mientras está en pantalla.
- 4 s después de un cambio local (solo escribe el archivo propio).
- Al salir de la pantalla escribe el archivo propio enseguida, sin esperar los 4 s, y para los temporizadores. En segundo plano no hace nada más: Android puede detener la app en cualquier momento.
- Con «Sincronizar ahora» en Ajustes.

### Copias internas y cómo volver atrás

Antes de aplicar un borrado de mundo que viene de otro dispositivo, o de juntar dos mundos que eran el mismo, se guarda `atlas-pre-sync-<fecha>.db`; si solo cambia una generación, `atlas-pre-gen-change-<fecha>.db`. Si la copia falla, esa vuelta no aplica nada y el estado dice "No se sincronizó para no arriesgar tus datos: …". Se quedan las 3 más nuevas de cada tipo.

Todavía no hay pantalla para volver a una de esas copias en el teléfono (está en el roadmap). Mientras tanto:

1. **Desde la PC.** Cuando la PC recibe el mismo borrado, hace su propio respaldo `pre-sync`. Restaurarlo en Respaldos devuelve el mundo y, con la sincronización, vuelve también al teléfono (lo que trae el respaldo se marca como editado después del borrado; ver `sync.revive` en `architecture.md`).
2. **Solo en el teléfono, con la versión de depuración.** En `chrome://inspect` → el WebView de Bedrock Atlas, los archivos están en `navigator.storage.getDirectory()` → `.bedrock-atlas/.opaque/`, con nombres al azar. Los primeros 4096 bytes de cada uno son la cabecera del VFS (empieza con el nombre, por ejemplo `/atlas-pre-sync-20261223T020707793Z.db`); lo que sigue es la base SQLite tal cual.

### Lo que se revisó en el emulador

El 2026-12-22, en un dispositivo virtual con Android 17 y WebView 149, sin OneDrive ni cuentas (el plan A no se pudo probar). La PC se simuló con los servicios de escritorio de verdad en Node, con una carpeta de datos temporal, y los archivos se pasaron con `adb push` y `adb pull`:

1. Se creó `Documents/Bedrock Atlas/Sincronización` en el teléfono (`adb shell mkdir -p …`), se copió ahí el archivo de la PC y se eligió la carpeta con el selector de verdad. Llegaron los dos mundos, la marca y los marcadores de la PC, y el teléfono escribió el suyo (`mode: "rename"`).
2. En el teléfono se editó un marcador, se cambió una marca, se agregó un marcador y se borró un mundo. Pasado el archivo a la PC, todo llegó; la PC hizo su respaldo `pre-sync` antes de borrar el mundo.
3. La PC agregó un mundo y después lo borró: el teléfono lo recibió y, antes de borrarlo, guardó `atlas-pre-sync-<fecha>.db` (una base válida que todavía tiene el mundo).
4. Un cambio en el teléfono seguido del botón de inicio: el archivo propio se escribió 80 ms después de salir de la pantalla. Un cambio de la PC llegó al volver a la app.
5. Con la app cerrada a la fuerza (`am force-stop`) y abierta de nuevo: mismo id, mismo permiso y llegó lo nuevo de la PC al abrir.
6. Los errores del plugin con el proveedor real: archivo que no existe (`NOT_FOUND`) y carpeta sin permiso (`NO_ACCESS`).

Para repetirlo: `adb shell 'mkdir -p "/sdcard/Documents/Bedrock Atlas/Sincronización"'`, `adb push atlas-sync-<id>.json "/sdcard/Documents/Bedrock Atlas/Sincronización/"` y, para ver el estado, `await atlas.sync.status()` en la consola de `chrome://inspect`. Las pruebas sin Android están en `platform/mobile/sync.test.mjs` (una vuelta completa con los servicios de escritorio y un plugin falso sobre una carpeta temporal) y `platform/mobile/host.test.mjs`.

### Por probar en un teléfono de verdad

- El plan A: si el proveedor de OneDrive muestra los archivos nuevos de los otros dispositivos sin abrir OneDrive, si deja renombrar (si no, se usa `"wt"`) y qué hace sin conexión.
- El plan B con FolderSync o Autosync.
- El plan C: si Drive deja «Usar esta carpeta», y si avisa con `EXTRA_LOADING` mientras carga. La espera, los errores y la limpieza de repetidos se probaron con un proveedor de mentira (`platform/mobile/sync.test.mjs`); del plugin solo se revisó que compile.

## Versión de producción y APK de GitHub Actions

La versión que se publica se arma con `assembleRelease`: R8 (`minifyEnabled true`) achica el código y el APK pesa unos 3.1 MB (el de depuración, unos 7 MB). La firma, los secretos, el script que crea la llave (`scripts/android-signing-setup.ps1`, que funciona con o sin la herramienta `gh`) y cómo instalar o actualizar el APK en el teléfono están en [`release.md`](release.md#el-apk-de-android).

- `app/android/app/build.gradle` firma con `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`. Sin ninguna, sale `app-release-unsigned.apk` con un aviso; con algunas y no todas, Gradle se detiene y dice cuáles faltan. La versión de depuración no las usa.
- En GitHub Actions, el trabajo `android` de `release.yml` escribe la llave del secreto `ANDROID_KEYSTORE_BASE64` en la carpeta temporal del runner, arma, revisa la firma con `apksigner` y borra la llave; `publish-android` sube `Bedrock-Atlas-<versión>.apk` al borrador. Si faltan secretos, se salta con un aviso y no frena al instalador de Windows, pero el trabajo final `check` queda en rojo.
- En cada push, el trabajo `android` de `ci.yml` arma la versión de depuración y la de producción sin firmar.
- Las reglas de R8 de Capacitor conservan los plugins (`@CapacitorPlugin`, `@PluginMethod`, `@ActivityCallback`), así que `FolderAccessPlugin` no necesita reglas propias.

Lo que se revisó el 2026-12-22 con la versión de producción, firmada con una llave de prueba (creada en una carpeta temporal y borrada después) e instalada en el emulador: abre, el mapa se dibuja con sus estructuras y marcadores, la sincronización elige la carpeta con el selector y trae los mundos de la PC, y los datos siguen ahí después de cerrarla a la fuerza. Para instalar una versión firmada con otra llave encima de la de depuración hay que desinstalar primero (`adb uninstall io.github.unkn0wndx.bedrockatlas`), y eso borra los datos de la app en ese dispositivo.

Reinstalar la app (no actualizarla) le da un id de dispositivo nuevo: con Google Drive el archivo del anterior se quita solo, y en una carpeta se queda y sigue apareciendo en "Otros dispositivos". No estorba; si molesta, se puede borrar a mano después de una sincronización.
