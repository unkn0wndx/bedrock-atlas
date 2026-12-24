# 0028. Versión web instalable

Fecha: 2026-12-24. Estado: aceptada, sin publicar. Se apoya en los ADR [0005](0005-carga-de-la-ui-y-api-en-memoria.md), [0006](0006-exportar-e-importar-mundos.md) y [0010](0010-app-de-android.md).

## Contexto

En un iPhone no hay forma de usar la app: una nativa pide una Mac, una cuenta de desarrollador de pago y la revisión de la tienda. La interfaz del teléfono ya es una página, y su base (sqlite-wasm con `opfs-sahpool`) no necesita las cabeceras COOP/COEP, que GitHub Pages no deja poner.

Lo difícil no es que funcione, sino que no se pierdan los datos:

- Safari [borra lo que guarda un sitio](https://webkit.org/tracking-prevention/) tras 7 días de uso sin que la persona lo toque. La app en la pantalla de inicio está exenta, y su almacenamiento está **separado** del de Safari. La página de WebKit no nombra OPFS; se trata como si también se borrara.
- `persist()` existe desde Safari 17, y [WebKit decide](https://webkit.org/blog/14403/updates-to-storage-policy/) si lo concede. No es una garantía.
- En la web no hay carpeta de respaldos ni sincronización.

## Decisión

### Qué se reutiliza

La misma interfaz y los mismos servicios que en Android (`platform/mobile/services.mjs`), con otra entrada (`app/web/`) y otro Worker (`platform/web/db-worker.mjs`). Lo que cambia lo dice `WEB_CAPABILITIES`: hay archivos y actualizaciones; no hay respaldos, mundos de la PC ni sincronización.

### Los archivos son la copia de seguridad

Exportar e importar `.atlas.json` usa el formato y la unión de siempre (`core/db/world-files.mjs`, que ahora comparten la PC y la web). El navegador no da rutas: la ventana guarda el archivo en memoria y le da al Worker un nombre. El contrato no cambia de forma; se agrega `dialog.deliverFile`, porque el menú de compartir del iPhone solo se abre al tocar un botón y no después de esperar a que se arme el archivo.

Inicio ofrece guardar una copia cuando hay cinco cambios o más desde la última. Al entregar el archivo se guarda una huella de lo que llevaba (un número corto por cada marca y marcador) y se compara con lo que hay: así cuenta también lo borrado y lo que llegó al unir otro archivo, y no depende de fechas, que pueden venir del futuro.

Los avisos de Inicio salen de a uno: primero la copia, después la versión lista y al final instalarla. En el teléfono van arriba, para verse sin bajar. Sin mundos se pide instalarla, porque la app instalada empieza vacía.

### Versiones completas

`app/web/sw.js` lleva la lista de archivos de su compilación con el hash de cada uno. Se instala todo o nada, en una caché propia: si Pages sirve una mezcla de dos publicaciones, se queda la versión de antes. La nueva entra al cerrar la app o al tocar «Reiniciar e instalar», nunca sola con la app abierta. Se escribió a mano y evita una dependencia.

- **Caché borrada.** El navegador puede borrar la caché y dejar el service worker, que no se instala otra vez hasta la versión siguiente. Al abrir y al buscar versiones se revisa la lista y se descarga lo que falte, con su hash: si la página ya sirve otra versión, no se guarda nada y se dice.
- **Recarga forzada.** Abre la versión nueva desde la red aunque la de antes siga en uso, y la recarga siguiente regresaría a la de antes. Si la página abierta ya es de la versión que espera y tiene los datos, esa versión toma su lugar sin recargar.
- **Versión anterior.** Cada caché anota qué versión está en uso, y una anterior no se instala: podría no abrir unos datos que la nueva ya cambió.
- **Si los datos no abren**, la pantalla del error ofrece la versión lista, que puede traer el arreglo. No la ofrece si los tiene otra pestaña: instalarla la recargaría a medio anotar.

Las cachés llevan prefijo y solo se borran las propias: el origen `github.io` lo comparten todos los sitios de la misma cuenta.

### Una pestaña a la vez

`opfs-sahpool` no admite dos conexiones. Un Web Lock decide quién tiene los datos; la otra pestaña lo explica y deja reintentar.

### El motor se compila en la ventana

En el WebKit de Playwright, con varios Workers del mismo archivo, el service worker solo atiende los pedidos del primero. Los demás salen a la red y, sin internet, el mapa no se dibuja. La ventana compila el motor una vez y lo reparte. No se sabe si le pasa a Safari en el iPhone; así no importa.

### Archivos cerrados por el sistema

En segundo plano, el sistema puede cerrar los archivos de la base. `platform/web/storage.mjs` los vuelve a abrir, repite lo que solo lee y avisa de lo que quizá no se guardó. Para eso SQLite tiene que enterarse, y sqlite-wasm tiene un hueco: en `opfs-sahpool`, `xFileSize` es la única función que toca un archivo sin atrapar el error. La excepción corta a SQLite a la mitad y ya no se puede volver a abrir sin recargar.

`platform/mobile/sqlite-patch.mjs` lo corrige al compilar, sin tocar `node_modules`: contesta `SQLITE_IOERR`, como las demás. Si no encuentra una sola vez el texto exacto que espera, la compilación falla. Se aplica también a Android, que usa la misma biblioteca: ahí no se vuelve a abrir sola, pero la llamada falla con un error de SQLite y no deja la conexión a la mitad. Si upstream lo corrige, se quita.

### Falta de espacio

`storage.estimate()` no dice la cuota real en todos los navegadores (Chromium da siempre unos 10 GB libres), así que se comprueba escribiendo un archivo de prueba de 1 MB.

### Sin Google Drive

Pide otro cliente de Google, de tipo web, que solo puede crear la persona dueña. Además, sin servidor, el permiso de un cliente web dura una hora y no se renueva solo. Queda escondido; en [`web.md`](../web.md) está lo que haría falta.

### Apagada hasta que se decida

`pages.yml` solo compila la app si existe la variable `WEB_APP_VERSION`, con el tag de una versión. Un tag y no `main`: corregir una coma de la página no debe publicar código sin terminar. Si la app falla no se publica nada, porque publicar solo la página quitaría la app de línea.

## Consecuencias

- Los datos de la web son los más frágiles de todas las plataformas, y la interfaz lo dice.
- Quien anote en Safari y luego instale la app tiene que pasar sus mundos con un archivo.
- Cada versión nueva pide cambiar la variable; si se olvida, la web se queda en la anterior.
- Una copia de antes de cambiar la generación, borrar o importar queda dentro del navegador, pero no hay pantalla para volver a ella.
- El mismo camino sirve para importar en Android (el selector de archivos funciona en el WebView); para exportar falta un plugin nativo chico.
