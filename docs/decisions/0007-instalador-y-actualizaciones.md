# 0007. Instalador NSIS por usuario y actualizaciones desde GitHub Releases

Fecha: 2026-12-22. Estado: aceptada (falta elegir cómo se hacen públicas las versiones, ver abajo).

## Contexto

La fase 4 pide un instalador de Windows y que la app se actualice sola. La app es local, guarda sus datos en `%APPDATA%` del usuario y no tiene módulos nativos (SQLite es `node:sqlite`, ADR 0003). El repositorio `unkn0wndx/bedrock-atlas` es privado. El ADR 0005 dejó pendiente qué hacer con la API en memoria al empaquetar.

## Decisión

**Instalador**

- **electron-builder 26 con NSIS asistido**, configurado en `electron-builder.yml` (no en `package.json`, para que el archivo compartido no crezca).
- **Solo para el usuario actual, sin administrador**: `build/installer.nsh` fuerza ese modo y quita la pantalla de "¿para quién?". Se puede elegir la carpeta; crea accesos directos en el escritorio y el menú Inicio.
- **En español**: `es_ES` (en NSIS es "Spanish International", LCID 3082). NSIS no trae una traducción de México y electron-builder solo tiene sus mensajes en `es`.
- **No borra los datos al desinstalar** (`deleteAppDataOnUninstall: false`).
- **Solo lo que corre**: lista `files` explícita. Las dependencias que solo usa la interfaz pasan a `devDependencies` porque Vite ya las mete en `dist-ui`; en `dependencies` queda `electron-updater`. Solo se incluyen los idiomas `es` y `en-US` de Chromium.
- **La app instalada no trae la API en memoria** (cierra lo pendiente del ADR 0005): con `app.isPackaged`, `loadServices` carga `platform/desktop/services.mjs` o falla con un error visible. `ui/src` no se empaqueta.
- **Todo dentro de `app.asar`, sin `asarUnpack`**: Electron lee el WASM del motor desde el asar en el proceso principal, y la ventana lo pide por `app://`. La prueba de humo lo comprueba en los dos lados (`engineWasm`).
- **El AppUserModelID de la app es el `appId`** (`io.github.unkn0wndx.bedrockatlas`), el mismo que el instalador pone en los accesos directos, para que Windows agrupe la ventana con el ícono anclado. Una prueba revisa que no se separen.
- **Ícono propio** dibujado por `build/make-icon.mjs` sin dependencias: el cubo de la marca sobre el fondo de la app, cada tamaño del `.ico` dibujado aparte.

**Actualizaciones**

- **electron-updater** con el proveedor `github` (`publish` en `electron-builder.yml`). Funciona solo en la app instalada y nunca en la prueba de humo; en desarrollo el estado es `unsupported`.
- **El proceso principal guarda el estado** (`app/electron/updater.mjs`) y responde `updates.status|check|install` desde `MAIN_HANDLERS`. La interfaz pregunta cada 1.5 s solo mientras busca o descarga (y cada 15 s al abrir, hasta que arranca la búsqueda). No hay canales de eventos nuevos por IPC.
- **Búsqueda al abrir** (si `settings.checkUpdates`), 8 s después de que se ve la ventana, y **descarga automática** en segundo plano. "Buscar ahora" revisa aunque el ajuste esté apagado.
- **Instalar corre primero el cierre normal** (`prepareQuit`: el respaldo al cerrar, una sola vez) y luego `quitAndInstall` silencioso que vuelve a abrir la app. Si no se instala, `autoInstallOnAppQuit` la instala al cerrar, después del respaldo. Así el instalador de la actualización nunca cierra la app a la fuerza en medio del respaldo.
- **Los errores no tumban la app**: quedan como una línea en español en `status.error` y el detalle en la consola con `[atlas] Actualizaciones:`.
- **Publicación**: `.github/workflows/release.yml` corre con cada tag `v*` en Windows: pruebas, interfaz, arma la app, prueba de humo de la app armada y sube un **borrador** a GitHub Releases, que un último trabajo revisa completo. El dueño revisa y publica. Las apps instaladas solo ven versiones publicadas.
- **Sin firma de código** por ahora: Windows SmartScreen avisa al instalar. Y hay algo que pesa más: **hoy GitHub es la única barrera de las actualizaciones** (ver abajo).

## GitHub es la única barrera (agregado el 2026-12-24)

La app instalada descarga la versión más nueva del repositorio y la instala sola al cerrar. Comprueba el sha512 del instalador, pero esa suma viene del `latest.yml` de la misma versión: prueba que la descarga llegó completa, no quién la hizo. Sin firma ni `publisherName`, electron-updater no revisa nada más. Quien pueda publicar una versión (con la cuenta del dueño o con un token que escriba en el repositorio) puede correr código en todas las PC que tengan la app.

Lo que se hizo por ahora:

- En `release.yml`, los trabajos que corren código de terceros (npm, Gradle) solo pueden leer; suben los archivos otros trabajos que no corren nada del proyecto. Las acciones van fijadas por SHA.
- La app se niega a abrir si `app.asar` cambió después de armarla (`electronFuses`). Protege la app ya instalada, no la actualización: una versión falsa traería su propia suma.
- La cuenta y los tags los protege el dueño en GitHub: los pasos están en `docs/release.md`.

De fondo faltaría firmar el instalador con una llave que no esté en GitHub y revisar la firma en la app antes de instalar, o un certificado de firma de código con `publisherName`. Queda pendiente: protege solo desde la versión que lo incluya.

## El repositorio privado

electron-updater lee `releases.atom` y `latest.yml` sin autenticación. En un repositorio privado GitHub responde 404 (probado contra `unkn0wndx/bedrock-atlas`): la app muestra "No se pudo revisar si hay versiones nuevas: no se encontraron versiones publicadas…" y sigue funcionando. Un token dentro de la app daría acceso al código a cualquiera que abra `app.asar`, así que no se usa (`private: true` del proveedor queda descartado).

Había dos salidas (los pasos están en `docs/release.md`). **El 2026-12-22 el dueño eligió la primera:** el repositorio es público y no hizo falta cambiar nada más.

1. **Hacer público el repositorio.** No hay que cambiar nada más.
2. **Publicar las versiones en otro repositorio público** (solo versiones, sin código). Cambia `publish.repo` y el workflow necesita un token con permiso de escritura en ese repositorio, guardado como secreto; el código sigue privado.

## Consecuencias

- Publicar = subir la versión en `package.json`, tag `v<versión>`, push y publicar el borrador.
- El instalador pesa ~109 MB: casi todo es Electron 45 (el `.exe` sin comprimir pesa 240 MB).
- El NSIS de electron-builder es de 32 bits y no lee rutas de más de 260 caracteres: `npm run dist` falla si el proyecto está en una carpeta muy profunda.
- Actualizar la app no cambia datos ni la versión de generación de los mundos (regla 4); las migraciones de la base respaldan antes (ADR 0004).
- Pendiente: firma de código, y si hiciera falta, instalador para ARM64.
