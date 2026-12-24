# Instalador, APK y actualizaciones

Cómo se arman el instalador de Windows y el APK de Android, cómo se publica una versión y cómo le llega a quien ya tiene la app. La decisión del instalador y el porqué están en [ADR 0007](decisions/0007-instalador-y-actualizaciones.md); la app de Android, en [`android.md`](android.md).

## Lo que hay

| Archivo | Para qué |
|---|---|
| `electron-builder.yml` | Configuración del instalador y de dónde se publican las versiones |
| `build/icon.ico`, `build/icon.png` | Ícono de la app, del instalador y de los accesos directos |
| `build/make-icon.mjs` | Dibuja el ícono (`npm run icon`). Cambia el ícono aquí, no a mano |
| `build/installer.nsh` | Ajuste del instalador: siempre solo para el usuario actual, sin administrador |
| `app/electron/updater.mjs` | Busca, descarga e instala versiones nuevas (electron-updater) |
| `.github/workflows/release.yml` | Al subir un tag `v*`, arma el instalador y el APK y los sube a GitHub Releases |
| `app/android/app/build.gradle` | Firma del APK con la llave que llega por variables de entorno (`signingConfigs.release`) |
| `scripts/android-signing-setup.ps1` | Crea la llave del APK y sube sus secretos a GitHub. Se corre una sola vez |

## Armar el instalador en tu PC

```powershell
npm run dist
```

Compila la interfaz y deja en `release/` (ignorada por git):

- `Bedrock-Atlas-Setup-<versión>.exe`: el instalador.
- `latest.yml` y `.blockmap`: los usa la actualización automática. Solo sirven publicados junto al instalador.
- `win-unpacked/`: la app ya armada, sin instalar. Para probarla sin instalar nada:

```powershell
& "release\win-unpacked\Bedrock Atlas.exe" --smoke
```

Debe salir con código 0 y `"services": "desktop"` y `"engineWasm": true` en el JSON. La prueba de humo usa una carpeta temporal: no toca tus datos ni hace respaldos.

Si `npm run dist` falla con `!include: could not open file`, la carpeta del proyecto está en una ruta muy larga: el NSIS que usa electron-builder no lee rutas de más de 260 caracteres. Clona o copia el proyecto en una ruta corta (por ejemplo `C:\src\bedrock-atlas`).

### Qué hace el instalador

- Se instala solo para el usuario actual, sin pedir permisos de administrador. Deja elegir la carpeta (por defecto `%LOCALAPPDATA%\Programs\Bedrock Atlas`).
- Crea accesos directos en el escritorio y en el menú Inicio.
- Sale en el idioma de Windows: español, inglés, portugués de Brasil o francés. Con cualquier otro sale en inglés, igual que la app. Las actualizaciones se instalan sin ventanas.
- Al desinstalar **no** borra los datos: la base, los ajustes y las capturas siguen en `%APPDATA%\bedrock-atlas` (la misma carpeta que usa `npm start`). Los respaldos siguen en su carpeta (OneDrive por defecto).
- No está firmado: la primera vez Windows SmartScreen avisa "Windows protegió tu PC". Se abre con "Más información" → "Ejecutar de todas formas".

### Qué va dentro

Solo lo que la app usa al correr (lista `files` de `electron-builder.yml`): `app/electron`, `core`, `platform`, `engine/index.mjs` y `engine/dist`, `dist-ui` y `electron-updater` con sus dependencias. No van las pruebas, `engine/vendor`, `engine/src`, ni `ui/src`.

- Lo que solo usa la interfaz (React, las fuentes) va en `devDependencies`: Vite ya lo mete en `dist-ui`. Si agregas una dependencia que el proceso principal importa, va en `dependencies`.
- La app instalada nunca usa la API en memoria (`ui/src/api/mock.js` no se empaqueta): si los servicios no cargan, se ve el error (ADR 0005).
- El WASM del motor carga desde `app.asar` en el proceso principal y por `app://` en la ventana. La prueba de humo revisa los dos.

## Publicar una versión

1. Sube la versión en `package.json` y crea el tag (hazlo desde `main`, con todo en orden y `npm test` pasando):

   ```powershell
   npm version 0.2.0 -m "Publica la versión %s"
   git push --follow-tags
   ```

   El tag tiene que ser `v` + la versión de `package.json`; si no coinciden, el workflow se detiene.

2. El workflow **Publicar versión** (`release.yml`) tiene tres trabajos:
   - **draft** (Linux, unos segundos): revisa que el tag coincida con `package.json` y crea el **borrador** en GitHub Releases. Va primero porque electron-builder sube sus tres archivos a la vez y, si el borrador no existe, cada subida crea uno propio (pasó en v0.1.0).
   - **windows**: `npm ci`, `npm test`, compila la interfaz, arma la app, revisa que traiga `resources/app-update.yml` (sin él la app instalada no puede actualizarse), le pasa la prueba de humo y sube al borrador el instalador, `latest.yml` y el `.blockmap`.
   - **android** (Linux, al mismo tiempo que el de Windows): `npm ci`, `npm test`, compila la UI del teléfono, arma el APK firmado (`assembleRelease`, con R8), revisa la firma con `apksigner` (y que sea la llave de siempre, si está la variable `ANDROID_CERT_SHA256`) y lo sube al borrador como `Bedrock-Atlas-<versión>.apk` (`gh release upload --clobber`, así volver a correrlo lo reemplaza). También agrega a las notas una línea para Android.

   Los dos últimos no dependen uno del otro: si el APK falla, el instalador sale igual. **Si faltan los secretos de la firma**, el trabajo de Android no arma nada, termina en verde con el aviso "Sin APK de Android" y la versión sale solo con el instalador. Después de crear los secretos se puede volver a correr solo ese trabajo (en la página del workflow, «Re-run jobs» → android).

   Si el trabajo de Windows falla, el borrador queda creado y sin instalador: corrige y vuelve a correr el workflow (reusa el mismo borrador), o bórralo en GitHub.

   Volver a correr un trabajo usa el workflow y el código **del commit del tag**. Si lo que falló fue el propio workflow o el código, sube el arreglo a `main` y mueve el tag a ese commit (`git tag -f v<versión>` y `git push -f origin v<versión>`): el workflow corre otra vez y reemplaza los archivos del mismo borrador (pasó en v0.3.0). Solo mientras la versión siga en borrador; un tag de una versión publicada no se mueve.

3. En GitHub, en la lista de versiones (Releases), abre el borrador con su botón de editar (el lápiz). Revisa que estén el instalador, `latest.yml`, el `.blockmap` y el APK, escribe qué cambió, deja marcado «Latest» y dale **Publicar**. Hasta ese momento nadie lo ve: la app instalada solo toma versiones publicadas (no borradores ni pre-release).

   No abras el borrador escribiendo la dirección `/releases/edit/v<versión>`: como el borrador todavía no tiene ese nombre, GitHub crea otra versión, vacía y publicada, y las apps instaladas dicen "no se encontraron versiones publicadas" hasta que se borra (pasó en v0.2.0).

Para que el workflow publique directo sin borrador, cambia `releaseType: draft` por `release` en `electron-builder.yml`.

### Las credenciales de Google

«Conectar con Google» en la PC necesita las credenciales del cliente "Desktop app" del proyecto de Google (ADR 0019). No están en el repositorio: el trabajo `windows` las saca del secreto `GOOGLE_DESKTOP_CLIENT` y las deja en `platform/desktop/google-client.json` antes de armar el instalador. Sin el secreto la versión sale igual, sin ese botón y con un aviso en Actions.

Para ponerlo, una vez: en GitHub, **Settings › Secrets and variables › Actions › New repository secret**, con el nombre `GOOGLE_DESKTOP_CLIENT` y el contenido completo del .json que dio Google como valor. Lo hace el dueño del proyecto. Para copiarlo entero y sin mostrarlo:

```powershell
Get-Content -Raw "C:\ruta\cliente.json" | Set-Clipboard
```

Si el texto quedó incompleto, el trabajo `windows` se detiene en "Credenciales de Google" (pasó en v0.7.0): se corrige el secreto y se vuelve a correr solo ese trabajo.

Para probar el botón en desarrollo, sin copiar el .json al proyecto:

```powershell
$env:ATLAS_GOOGLE_CLIENT = "C:\ruta\cliente.json"; npm start
```

El APK no lleva credenciales: Google reconoce la app de Android por su id y su firma.

## Cómo le llega a quien ya la tiene

- Al abrir la app, si "Buscar al abrir" está prendido (Ajustes → Actualizaciones), unos segundos después de que se ve la ventana revisa una vez si hay versión nueva y la descarga en segundo plano.
- "Buscar ahora" revisa en ese momento, aunque "Buscar al abrir" esté apagado.
- Cuando termina de descargar aparece "Actualización lista" en la barra lateral y en Ajustes. "Reiniciar e instalar" cierra la app como siempre (con su respaldo al cerrar), instala sin ventanas y la vuelve a abrir. Si no se instala en ese momento, se instala sola al cerrar la app.
- Si algo falla (sin internet, sin versiones publicadas), Ajustes lo dice en una línea y la app sigue igual. El detalle queda en la consola con el prefijo `[atlas] Actualizaciones:`.
- La app sabe dónde buscar por `resources/app-update.yml`, que electron-builder escribe al armar el instalador (no con `--dir`). Las versiones 0.2.0 y 0.3.0 de GitHub salieron sin ese archivo y no pueden actualizarse solas: quien las tenga instala a mano una vez la versión siguiente. Desde entonces el workflow revisa que el archivo esté antes de publicar.
- Actualizar la app no cambia los datos ni la versión de generación de ningún mundo (regla 4 de `AGENTS.md`). Si cambia el esquema de la base, antes hace un respaldo `pre-migration`.
- Regresar a una versión anterior: si el esquema cambió, la vieja no abre la base ("es de una versión más nueva") y no la toca. Para volver a la 0.5.0 desde una más nueva hay que poner en lugar de `atlas.db` el respaldo `pre-migration`. La 0.5.0 no lo muestra en su lista porque no conoce los nombres con el dispositivo; si se quiere restaurar desde ahí, se renombra sin esa parte: `atlas-…-pre-migration_PC_1a2b3c4d.db` → `atlas-…-pre-migration.db`.
- En desarrollo (`npm start`, `npm run dev`), en el navegador y en la prueba de humo no se busca nada: Ajustes dice "Las actualizaciones funcionan en la app instalada".

## El APK de Android

Un solo archivo, `Bedrock-Atlas-<versión>.apk`, junto al instalador en cada versión. La versión y el `versionCode` salen de `package.json` (`0.2.0` → 200), así que cada versión nueva se puede instalar encima de la anterior.

### La llave de firma

Android solo instala una versión nueva encima de la que ya está si las dos están firmadas con **la misma llave**. La llave se crea una vez, la guarda el dueño del repositorio y GitHub Actions la usa desde cuatro secretos del repositorio:

| Secreto | Qué es |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | El archivo de la llave (`.jks`) en base64 |
| `ANDROID_KEYSTORE_PASSWORD` | La contraseña del archivo |
| `ANDROID_KEY_ALIAS` | El nombre de la llave dentro del archivo (`bedrock-atlas`) |
| `ANDROID_KEY_PASSWORD` | La contraseña de la llave (la misma que la del archivo: el formato PKCS12 no admite dos) |

La **huella SHA-256** del certificado va aparte, en la *variable* del repositorio `ANDROID_CERT_SHA256` (no es secreta: cualquiera la puede sacar del APK). El workflow la compara con la del APK que armó y, si no coincide, se detiene sin subirlo: así un secreto cambiado por error no llega a los teléfonos. Si falta la variable, el APK sale igual con el aviso "No se comparó la firma del APK", que dice la huella. Para crearla una vez, sácala de un APK ya publicado y guárdala, con o sin los dos puntos:

```powershell
& "$env:ANDROID_HOME\build-tools\<versión>\apksigner.bat" verify --print-certs Bedrock-Atlas-<versión>.apk
gh variable set ANDROID_CERT_SHA256 --body "<huella>"
```

(O en la página: **Settings → Secrets and variables → Actions → Variables**.)

**Si se pierde la llave**, las versiones nuevas ya no se pueden instalar encima: quien tenga la app tendría que desinstalarla, y al desinstalar se borran sus datos del teléfono (lo que ya se sincronizó con la PC se recupera). Por eso el script deja la llave fuera del repositorio, con su archivo de claves al lado, y pide hacer un respaldo. `.gitignore` deja fuera `*.jks`, `*.keystore` y `keystore.properties`.

### Crear la llave (una vez)

En la PC del dueño, desde la carpeta del repositorio:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\android-signing-setup.ps1
```

(`-ExecutionPolicy Bypass` solo vale para esa ventana: Windows no deja correr scripts sueltos si no.) El script:

1. Busca el `keytool` de Android Studio (`jbr\bin`) o el de `JAVA_HOME`.
2. Pregunta dónde guardar la llave; sugiere `OneDrive\Bedrock Atlas\Firma de Android` (o Documentos si no hay OneDrive) y no acepta una carpeta dentro del repositorio.
3. Crea `bedrock-atlas-release.jks` (RSA de 4096 bits, unos 27 años de validez) con una contraseña de 32 letras y números al azar, y al lado `bedrock-atlas-release-claves.txt` con el alias, la contraseña y la huella SHA-256. **Nunca muestra la contraseña.**
4. Si el repositorio ya tiene los secretos de la firma, avisa, dice si la llave es la misma de las versiones publicadas (según `ANDROID_CERT_SHA256`) y no los reemplaza hasta que escribas `REEMPLAZAR`.
5. Sube los cuatro secretos y la huella:
   - **Con la herramienta `gh` instalada y con sesión**, solo (`gh secret set` y `gh variable set`).
   - **Sin `gh`** (o sin sesión): explica cómo instalarla (`winget install GitHub.cli`, abrir otra ventana de PowerShell y `gh auth login`) y, mientras tanto, guía para pegarlos a mano en GitHub (el repositorio → **Settings → Secrets and variables → Actions → New repository secret**): abre esa página si quieres y copia cada valor al portapapeles, uno por uno, cuando presionas Enter. Al final limpia el portapapeles.

Si ya hay una llave en la carpeta elegida, la usa y no crea otra: volver a correrlo sirve para subir los secretos otra vez (por ejemplo, después de instalar `gh`).

### Armar el APK firmado en tu PC

```powershell
npm run android:sync
$env:ANDROID_KEYSTORE_PATH = "$env:OneDrive\Bedrock Atlas\Firma de Android\bedrock-atlas-release.jks"
$env:ANDROID_KEY_ALIAS = 'bedrock-atlas'
$env:ANDROID_KEYSTORE_PASSWORD = '<del archivo de claves>'; $env:ANDROID_KEY_PASSWORD = $env:ANDROID_KEYSTORE_PASSWORD
cd app\android; .\gradlew.bat assembleRelease
```

Queda en `app/android/app/build/outputs/apk/release/app-release.apk`. Sin esas variables sale `app-release-unsigned.apk`, que Android no instala; con algunas y no todas, Gradle se detiene y dice cuáles faltan. La versión de depuración (`npm run android:build`) no las necesita.

### Instalarlo en el teléfono

1. En el teléfono, abre la [última versión](https://github.com/unkn0wndx/bedrock-atlas/releases/latest) y descarga `Bedrock-Atlas-<versión>.apk`.
2. Ábrelo desde la notificación de la descarga o desde la app Archivos. La primera vez, Android pide permiso para instalar apps desde ese navegador o esa app: **Configuración** → activa **Permitir de esta fuente** y vuelve.
3. **Instalar**. Como no viene de la Play Store, Play Protect puede preguntar: elige instalar de todos modos.

**Actualizar:** la app del teléfono no se actualiza sola. Descarga el APK de la versión nueva y ábrelo igual: se instala encima y tus datos se quedan. Si Android dice que la app no se instaló porque entra en conflicto con la que ya tienes, es que la instalada está firmada con otra llave (por ejemplo, una versión de depuración); solo en ese caso hay que desinstalar primero, y eso borra lo que no esté sincronizado.

## Dónde se publican las versiones

**Decidido el 2026-12-22: el repositorio es público (opción A).** Las versiones se publican en sus propios Releases y la app instalada las lee sin token. Antes de hacerlo público, la historia se reescribió para que los commits usen el correo privado de GitHub (`…@users.noreply.github.com`) y no el correo personal. Para que los commits nuevos tampoco lo expongan, configura en git ese mismo correo privado.

Lo que sigue explica por qué y queda como referencia.

electron-updater lee las versiones de GitHub sin iniciar sesión (`releases.atom` y `latest.yml`). En un repositorio privado GitHub responde 404, y la app instalada muestra:

> No se pudo revisar si hay versiones nuevas: no se encontraron versiones publicadas. Puede que la página de versiones todavía no sea pública.

Poner un token dentro de la app **no** es opción: cualquiera puede sacarlo de `app.asar` y con él leer el código. Hay dos formas de que funcione:

### Opción A: hacer público el repositorio (la elegida)

- En GitHub: Settings → General → Danger Zone → Change visibility → Public.
- No hay que cambiar nada más: `electron-builder.yml` ya apunta a `unkn0wndx/bedrock-atlas` y el workflow usa el `GITHUB_TOKEN` de siempre.
- El código queda a la vista de todos (la licencia de cubiomes-bedrock es MIT y ya está en `THIRD_PARTY_NOTICES.md`).

### Opción B: publicar en otro repositorio, público, solo con las versiones

- Crea un repositorio público vacío, por ejemplo `unkn0wndx/bedrock-atlas-releases`. El código se queda privado.
- En `electron-builder.yml` cambia `publish.repo` a ese repositorio. Las apps que se instalen desde entonces buscan ahí (las que ya estaban instaladas siguen buscando en el viejo hasta que se reinstalen a mano).
- El `GITHUB_TOKEN` del workflow solo puede escribir en su propio repositorio. Crea un token fine-grained con permiso **Contents: Read and write** solo para el repositorio de versiones, guárdalo como secreto del repositorio privado (por ejemplo `RELEASES_TOKEN`) y en `release.yml` cambia `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` por `GH_TOKEN: ${{ secrets.RELEASES_TOKEN }}`.
- El token vive solo en GitHub Actions, nunca dentro de la app.

Con cualquiera de las dos, prueba así: instala una versión, publica una más nueva y en la app instalada ve a Ajustes → "Buscar ahora".

## Ícono

`npm run icon` vuelve a dibujar `build/icon.png` (256 px) y `build/icon.ico` (16 a 256 px) desde `build/make-icon.mjs`: el cubo verde de la marca (`--accent`) sobre el fondo de la app (`--bg`). Sube los dos archivos junto con el cambio al script.
