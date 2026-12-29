# Versión web

La app como página instalable, pensada para el iPhone. **Se publica desde la 0.11.0** en `https://unkn0wndx.github.io/bedrock-atlas/app/`, y desde el 2026-12-26 está enlazada en la página, los README y las notas de esa versión. Los buscadores la muestran desde la 0.12.0 (la 0.11.0 llevaba `noindex`). El porqué de cada cosa está en el [ADR 0028](decisions/0028-version-web-instalable.md).

## Comandos

```powershell
npm run build:web      # la deja en dist-web/
npm run serve:web      # la sirve como GitHub Pages: http://localhost:4180/bedrock-atlas/app/
```

## Cómo está armada

| Archivo | Qué hace |
| --- | --- |
| `app/web/main.mjs` | Arma `window.atlas`, registra el service worker y carga la interfaz. |
| `app/web/files.mjs` | Elegir, armar y entregar archivos `.atlas.json`. |
| `app/web/updates.mjs`, `app/web/sw.js` | Versiones nuevas y uso sin internet. |
| `app/web/vite.config.mjs` | La compilación: página, manifiesto y lista de archivos con sus hashes. |
| `app/web/serve.mjs` | Servidor de prueba, sin cabeceras especiales. |
| `platform/web/db-worker.mjs` | El Worker de los datos: los servicios del teléfono, sin plugins. |
| `platform/mobile/sqlite-patch.mjs` | Arreglo a sqlite-wasm al compilar. Si una versión nueva de la biblioteca cambia ese código, la compilación falla y dice qué revisar. |
| `platform/web/storage.mjs` | Una pestaña a la vez, navegador que no deja guardar y falta de espacio. |
| `ui/src/screens/home/WebNotices.jsx` | Los avisos, de a uno: guardar una copia, versión lista e instalarla. |

## Probar en un iPhone un cambio sin publicar

Hace falta https: sin él, Safari no da ni service worker ni almacenamiento. Con la PC y el iPhone en la misma red:

1. Crea un certificado para la IP de tu PC con [mkcert](https://github.com/FiloSottile/mkcert): `mkcert -install` y `mkcert 192.168.1.20`.
2. Pasa al iPhone el `rootCA.pem` de la carpeta que dice `mkcert -CAROOT`. Instálalo en Ajustes › General › VPN y gestión de dispositivos, y actívalo en Ajustes › General › Información › Ajustes de confianza de los certificados. Nunca compartas `rootCA-key.pem`.
3. Sirve la app y abre en Safari `https://192.168.1.20:4180/bedrock-atlas/app/`:

   ```powershell
   npm run build:web
   npm run serve:web -- --cert=192.168.1.20.pem --key=192.168.1.20-key.pem
   ```

4. Al terminar, quita el certificado del iPhone.

El 2026-12-26 se probó en un iPhone con Safari y funcionó, sin anotar qué partes. Falta confirmar una por una:

- [ ] Se agrega a la pantalla de inicio, con su ícono, y nada queda bajo la cámara ni la barra de abajo.
- [ ] Agregar un mundo, mover el mapa con uno y dos dedos, marcar, cerrar del todo y volver a abrir.
- [ ] En modo avión abre y **el mapa se dibuja**.
- [ ] Agregarle a un marcador y a una estructura una foto de la galería y otra tomada ahí mismo: salen derechas, se abren en grande y siguen ahí al volver a abrir.
- [ ] Exportar abre el menú de compartir y «Guardar en Archivos» deja el archivo; importar ese archivo.
- [ ] Dejarla un rato en segundo plano (también bloqueado y con otras apps pesadas), volver y anotar algo: se guarda, o avisa y a la segunda se guarda.
- [ ] Una ventana privada dice que no puede guardar, o funciona.
- [ ] Ajustes › Tus datos: si dice que el navegador no prometió conservarlos.

Para probar el paso de versión: `$env:ATLAS_WEB_VERSION = "9.9.9"; npm run build:web`, y en la app «Buscar ahora». Quita la variable después.

## Publicarla

Con cada versión nueva de la app:

1. En GitHub, **Settings › Secrets and variables › Actions › Variables**, cambia `WEB_APP_VERSION` al tag de esa versión, ya publicada (por ejemplo `v0.18.0`).
2. **Actions › Página › Run workflow**, en `main`.

Si la app falla no se publica nada, tampoco cambios de la página: corrige o borra la variable.

**Enlaces para compartir** ([ADR 0032](decisions/0032-enlaces-para-compartir.md)): la app hace enlaces que abren esta dirección. La web los entiende desde la 0.12.0: por eso se publica junto con cada versión de la app. En el iPhone un enlace abre Safari, que guarda sus datos aparte de la app agregada a la pantalla de inicio.

La política de privacidad la incluye, en los dos idiomas: si la web guarda o manda algo distinto, se corrige ahí.

**Apagarla** (borrar la variable y correr el flujo) quita la página, pero a quien ya la instaló le sigue abriendo con sus datos. No cambies la dirección: los datos no se pasan solos a otra. **No regreses a una versión anterior:** quien ya usa la nueva no la instala, porque podría no abrir sus datos. Para deshacer un cambio, publica el código corregido con un número de versión mayor.

El origen `unkn0wndx.github.io` se comparte con los demás sitios de esa cuenta: cualquiera de ellos podría leer estos datos. No publiques ahí páginas con código en el que no confíes, ni una copia de prueba de la app.

No tiene sincronización, así que no le llega el mapa real de un mundo (ADR 0031).

## Google Drive

Escondido. Para conectarlo haría falta:

- Un cliente OAuth de tipo «Aplicación web» en el mismo proyecto de Google, con `https://unkn0wndx.github.io` como origen autorizado. Lo crea la persona dueña.
- Pedir el permiso en la ventana y volver a pedirlo cuando venza (una hora): sin servidor no hay forma segura de renovarlo solo.
- Permitir en la CSP las direcciones de Google, un id de dispositivo que sobreviva y poner `sync` y `googleDrive` en `WEB_CAPABILITIES`.
- Actualizar la política de privacidad y la verificación de la app en Google.

## Qué se comprobó

Con la compilación servida como Pages, en tamaño de iPhone:

- **Chromium:** agregar, mapa, marcar, cerrar y reabrir, sin internet, exportar, importar, pasar de versión, publicación a medias, volver a la versión anterior, dos pestañas, navegador sin OPFS, falta de espacio, archivos cerrados por el sistema, caché borrada y recarga forzada.
- **WebKit de Playwright en Windows:** lo mismo hasta pasar de versión, pero con un sustituto de OPFS, porque ese WebKit no lo trae. Sin el sustituto se vio el mensaje de «no deja guardar».

El WebKit de Playwright no es Safari: el guardado real, instalarla, el menú de compartir y las reglas de borrado de iOS siguen sin probar.
