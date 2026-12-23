# App de Android

La misma interfaz de React, `core/` y el motor en WebAssembly, empaquetados con [Capacitor](https://capacitorjs.com/). Por qué así y cómo se guardan los datos: [ADR 0010](decisions/0010-app-de-android.md).

## Qué tiene (fase 1)

- **Sí:** el mapa (superficie, Nether y End), los estados y notas de las estructuras, los marcadores con su búsqueda, las herramientas y los mundos escritos a mano (seed y versión, como los de Xbox).
- **No:** buscar mundos de la PC, respaldos en una carpeta, exportar o importar `.atlas.json`, diálogos de archivos y actualizaciones automáticas. La interfaz los esconde (ver `core/api/capabilities.mjs`) y, si algo los llama, falla con un mensaje en español.
- **Todavía no:** la sincronización por carpeta (ADR 0009). `atlas.sync` no existe en el teléfono, así que la sección de Ajustes no aparece. El plan está más abajo.

## Requisitos

- Node y `npm ci`, como para el escritorio. Los paquetes de Capacitor y sqlite-wasm van en `devDependencies` y no corren nada al instalarse: `npm ci` no necesita el SDK de Android.
- Para compilar el APK: [Android Studio](https://developer.android.com/studio) (trae el JDK 21 en `jbr/`) y el SDK de Android con la plataforma 37 (`compileSdk`/`targetSdk` 37, `minSdk` 26). Gradle 9.8 y el plugin de Android 9.4 se bajan solos con `gradlew`.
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

- Agregar un mundo de Xbox con su seed, abrir el mapa, moverlo con un dedo, acercar con dos dedos y con doble toque, tocar una estructura, cambiar su estado, agregar un marcador y buscarlo.
- Cerrar la app a la fuerza (`am force-stop`), abrirla de nuevo y reinstalarla con `adb install -r`: el mundo, el estado y el marcador siguen ahí.
- El botón Atrás: primero cierra el teclado, luego el diálogo, luego quita la selección o baja el panel, desde otra pantalla vuelve al mapa y, si no hay nada más, minimiza la app.
- Con el teléfono acostado, la navegación pasa a la izquierda y el encabezado del mapa queda en un renglón.

Los dos dedos se probaron con eventos táctiles de Chrome DevTools: el emulador no hace gestos de dos dedos con `adb`. Conviene revisarlos en un teléfono de verdad.

## Cómo está armado

| Archivo | Qué hace |
| --- | --- |
| `capacitor.config.json` | Id `io.github.unkn0wndx.bedrockatlas`, nombre, `webDir: dist-android`, proyecto en `app/android`, WebView 110 o más nuevo. |
| `app/mobile/vite.config.mjs` | La configuración de la UI de escritorio con otra entrada, `viewport-fit=cover` y el puerto 5174 en la CSP. |
| `app/mobile/main.mjs` | Arma `window.atlas`, marca `data-platform="android"`, conecta el botón Atrás y el color de las barras del sistema, y carga la UI. |
| `app/mobile/bridge.mjs` | `window.atlas` sobre `postMessage` al Worker de los datos. |
| `app/mobile/android.mjs` | Los comandos `android:*`. |
| `platform/mobile/db-worker.mjs` | El Worker: abre la base y responde cada método. |
| `platform/mobile/services.mjs` | El contrato sobre `core/db` y el motor, con los mensajes de lo que no está. |
| `platform/mobile/methods.mjs` | Qué métodos tiene `window.atlas` en el teléfono (todos menos `sync.*`). |
| `platform/mobile/sqlite.mjs` | sqlite-wasm con la forma de `node:sqlite`, en OPFS. |
| `ui/src/components/phone.js` | `PHONE_QUERY` y `usePhoneLayout()`. |
| `ui/src/components/back-button.js` | El botón Atrás como evento `atlas:back` y `useBackHandler()`. |
| `ui/src/map/gestures.mjs` | Cálculos de los gestos y del panel de abajo (con pruebas). |
| `ui/src/screens/map/MapSheet.jsx` | El panel de abajo del mapa: cerrado, a media pantalla o completo. |

En el escritorio nada de esto cambia: sin `capabilities` en `app.info()` la interfaz muestra todo, y las reglas de CSS del teléfono solo aplican con pantallas angostas o táctiles acostadas.

## Datos en el teléfono

- La base vive en OPFS, en la carpeta `.bedrock-atlas` del almacenamiento del WebView. No se ve desde el explorador de archivos.
- Antes de migrar el esquema o de cambiar la generación de un mundo se guarda una copia interna (`atlas-pre-migration.db`, `atlas-pre-gen-change.db`). La nueva reemplaza a la anterior.
- **Desinstalar la app o borrar sus datos borra todo.** Hasta que exista la sincronización no hay copia fuera del teléfono. El proyecto deja `android:allowBackup="true"` (la copia de seguridad de Android en Google Drive), pero no probamos si esa copia incluye OPFS.

## Sincronización en el teléfono (para después)

La lógica de `core/sync/` (formato del archivo de cada dispositivo y `planSync`) es la misma en el teléfono. Falta el adaptador, como `platform/desktop/sync-folder.mjs` en el escritorio:

1. **Leer y escribir la carpeta compartida.** En Android no se puede abrir la carpeta de OneDrive por su ruta: hay que pedirla con el selector de carpetas del sistema (Storage Access Framework). Capacitor no trae un plugin para eso, así que hace falta uno propio y chico (`app/android/.../FolderAccessPlugin.java`, unas 150 líneas):
   - `pickFolder()` → abre `ACTION_OPEN_DOCUMENT_TREE`, llama `takePersistableUriPermission` (lectura y escritura) y devuelve `{ uri, name }`. Ese `uri` (texto) se guarda en el ajuste `syncFolder`.
   - `hasAccess({ uri })` → revisa `getPersistedUriPermissions()`. El permiso se puede perder si el usuario desinstala OneDrive o lo quita en los ajustes; en ese caso la interfaz pide elegir la carpeta otra vez.
   - `listFiles({ uri })` → `[{ name, size, lastModified }]` de los archivos de la carpeta, con `DocumentsContract.buildChildDocumentsUriUsingTree`.
   - `readFile({ uri, name })` → el texto (UTF-8) del archivo.
   - `writeFile({ uri, name, text })` → crea el archivo si no existe y lo reescribe completo (modo `"wt"`). Cada dispositivo escribe solo su propio archivo, así que no hay dos escribiendo el mismo.
   - Todo en un hilo aparte (no en el hilo de la interfaz): el proveedor de OneDrive puede tardar en bajar un archivo.
2. **El id del dispositivo** fuera de la base, como `device.json` en el escritorio: un archivo aparte en OPFS (no dentro de la carpeta `.bedrock-atlas` del VFS), para que restaurar una copia de la base no cambie de dispositivo.
3. **Cuándo sincronizar:** al abrir la app, al volver a ella (`App.addListener('resume')` de `@capacitor/app`) y cada cierto tiempo mientras está abierta. En segundo plano no.
4. **Exponer `atlas.sync`** en `platform/mobile/methods.mjs` (quitar `'sync'` de `MOBILE_HIDDEN_GROUPS`) y en `createMobileServices`, y agregar una capacidad para el selector de carpetas si la interfaz la necesita.

Dos maneras de llegar a la carpeta, con el mismo plugin:

- **Plan A: el proveedor de OneDrive.** Con la app de OneDrive instalada y con sesión, "OneDrive" aparece en el selector de carpetas del sistema y se elige la carpeta de Bedrock Atlas directamente. Hay que probar en un teléfono de verdad si el proveedor muestra los archivos nuevos de otros dispositivos sin abrir OneDrive, si `lastModified` es confiable y si escribir funciona sin conexión.
- **Plan B: una copia local.** Una app como FolderSync o Autosync mantiene una copia de la carpeta de OneDrive en el teléfono (por ejemplo `Documentos/Bedrock Atlas`) y Bedrock Atlas elige esa carpeta local con el mismo selector. Funciona sin conexión y no depende del proveedor de OneDrive. A cambio, el usuario instala otra app y los cambios tardan lo que tarde esa app en copiar.

En el emulador (revisado el 2026-12-22): la imagen trae la Play Store, Google Drive y el selector de archivos del sistema, pero no OneDrive, y no hay ninguna cuenta. Instalar OneDrive necesita entrar con una cuenta de Google en la Play Store, y probarlo, entrar con una cuenta de Microsoft. Eso no lo hicimos; es lo primero que hay que hacer para probar el plan A.

## APK desde GitHub Actions (para después)

Lo que necesitaría un workflow que arme el APK al crear un tag `v*`, junto al instalador de Windows:

- Un runner `ubuntu-latest` (ya trae el SDK de Android) con `actions/setup-node` (la misma versión que las pruebas), `actions/setup-java` (Temurin 21), `npm ci` y `npm test`.
- `npm run android:sync` y luego `app/android/gradlew assembleRelease` (o `bundleRelease` para la Play Store).
- **Firma de la versión de verdad:** una llave (`.jks`) creada una sola vez con `keytool` por el dueño del repositorio, guardada fuera del repositorio y con respaldo. Si se pierde, las versiones nuevas no se pueden instalar encima y el usuario tendría que desinstalar, **perdiendo sus datos**. `.gitignore` ya deja fuera `*.jks`, `*.keystore` y `keystore.properties`.
- Cuatro secretos del repositorio: `ANDROID_KEYSTORE_BASE64` (la llave en base64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`. El workflow escribe la llave en un archivo temporal y se la pasa a Gradle por variables de entorno.
- En `app/android/app/build.gradle`, un `signingConfigs.release` que lea esas variables solo si existen (todavía no está; las compilaciones de depuración no lo necesitan).
- `versionCode` ya sale de `package.json` y crece con cada versión. Si algún día se publica una versión con un número menor, Android no la instala encima.
- Subir el APK como archivo del borrador de la release, igual que el instalador (`docs/release.md`).
- Revisar la versión de producción en un teléfono antes de publicarla: tiene `minifyEnabled true` (R8) y no la probamos.
