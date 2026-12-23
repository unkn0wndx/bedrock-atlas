# Instalador y actualizaciones

Cómo se arma el instalador de Windows, cómo se publica una versión y cómo le llega a quien ya tiene la app. La decisión y el porqué están en [ADR 0007](decisions/0007-instalador-y-actualizaciones.md).

## Lo que hay

| Archivo | Para qué |
|---|---|
| `electron-builder.yml` | Configuración del instalador y de dónde se publican las versiones |
| `build/icon.ico`, `build/icon.png` | Ícono de la app, del instalador y de los accesos directos |
| `build/make-icon.mjs` | Dibuja el ícono (`npm run icon`). Cambia el ícono aquí, no a mano |
| `build/installer.nsh` | Ajuste del instalador: siempre solo para el usuario actual, sin administrador |
| `app/electron/updater.mjs` | Busca, descarga e instala versiones nuevas (electron-updater) |
| `.github/workflows/release.yml` | Al subir un tag `v*`, arma el instalador y lo sube a GitHub Releases |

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
- Está en español (la traducción "Spanish International" que trae NSIS; no hay una de México aparte).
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

2. El workflow **Publicar versión** (`release.yml`) corre en Windows: `npm ci`, `npm test`, compila la interfaz, arma la app, le pasa la prueba de humo, crea un **borrador** en GitHub Releases y sube ahí el instalador, `latest.yml` y el `.blockmap`. El borrador se crea antes de subir porque electron-builder sube los tres archivos a la vez y, si no existe, cada subida crea uno propio (pasó en v0.1.0).

3. En GitHub, abre el borrador, escribe qué cambió y dale **Publicar**. Hasta ese momento nadie lo ve: la app instalada solo toma versiones publicadas (no borradores ni pre-release).

Para que el workflow publique directo sin borrador, cambia `releaseType: draft` por `release` en `electron-builder.yml`.

## Cómo le llega a quien ya la tiene

- Al abrir la app, si "Buscar al abrir" está prendido (Ajustes → Actualizaciones), unos segundos después de que se ve la ventana revisa una vez si hay versión nueva y la descarga en segundo plano.
- "Buscar ahora" revisa en ese momento, aunque "Buscar al abrir" esté apagado.
- Cuando termina de descargar aparece "Actualización lista" en la barra lateral y en Ajustes. "Reiniciar e instalar" cierra la app como siempre (con su respaldo al cerrar), instala sin ventanas y la vuelve a abrir. Si no se instala en ese momento, se instala sola al cerrar la app.
- Si algo falla (sin internet, sin versiones publicadas), Ajustes lo dice en una línea y la app sigue igual. El detalle queda en la consola con el prefijo `[atlas] Actualizaciones:`.
- Actualizar la app no cambia los datos ni la versión de generación de ningún mundo (regla 4 de `AGENTS.md`).
- En desarrollo (`npm start`, `npm run dev`), en el navegador y en la prueba de humo no se busca nada: Ajustes dice "Las actualizaciones funcionan en la app instalada".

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
