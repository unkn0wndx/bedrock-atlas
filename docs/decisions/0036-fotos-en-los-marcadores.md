# 0036. Fotos en los marcadores

Fecha: 2026-12-27. Estado: aceptada. La [0042](0042-fotos-en-las-estructuras.md) las lleva también a las estructuras. Completa la [0006](0006-exportar-e-importar-mundos.md) (archivo de un mundo), la [0009](0009-sincronizacion-por-carpeta.md) y la [0014](0014-sincronizacion-que-no-pierde-datos.md) (sincronización) y la [0015](0015-respaldos-por-dispositivo.md) (respaldos).

## Contexto

Una nota no alcanza para reconocer la entrada de una cueva o recordar cómo quedó una base. Las imágenes pesan mil veces más que una nota: guardadas dentro de `atlas.db`, cada respaldo las repetiría (hay 30), y dentro del archivo de cada dispositivo se volverían a subir con cada cambio. Además, una foto del teléfono suele traer la ubicación de la casa de quien la tomó.

## Decisión

**Qué se guarda**

- **Hasta 3 fotos por marcador** (`MARKER_PHOTOS_MAX`). De cada una, una copia: el lado más largo mide 2560 px o menos (nunca se agranda), en WebP con calidad 0.9, o en JPEG donde el navegador no sabe hacer WebP (Safari). Si pasa de 1 MB se baja la calidad hasta 0.8; nunca pesa más de 3 MB. Así el texto de una captura se sigue leyendo.
- **Sin datos de más.** La imagen se dibuja de nuevo (`ui/src/map/photo-file.mjs`), y con eso se van la ubicación, la fecha y todo lo que traía el archivo. El original no se toca.
- **El id de una foto es la mitad del SHA-256 de sus bytes.** Una foto nunca cambia: cambiarla es quitar una y poner otra. La misma imagen en dos marcadores se guarda una vez, y el id dice si un archivo llegó bien.

**Dónde vive**

- **En la base, solo la lista:** `marker.photos` (JSON con `id`, `width`, `height`, `sizeBytes`) y `marker.photos_at`, cuándo cambió esa lista. Migración 6.
- **La imagen, en un archivo aparte.** PC: `<datos de la app>\fotos\<id>.webp` o `.jpg`. Android y web: la carpeta `fotos` de OPFS, `<id>.img` y, cuando está completa, `<id>.ok`. Lo común está en `core/photos/` y `core/db/photos.mjs`; cada plataforma pone solo dónde se escribe.

**Cuándo se borra**

- Quitar una foto, o borrar su marcador o su mundo, no borra el archivo. Se borra cuando lleva **30 días** sin que la use nadie, contados desde que la app lo notó (`photos.unused` en `meta`), y se revisa al abrir. Por eso «Deshacer», restaurar un respaldo o un cambio que llega de otro dispositivo la encuentran todavía ahí.

**Respaldos (PC)**

- Cada foto se copia **una sola vez** a la carpeta `Fotos`, junto a los respaldos, que siguen pesando lo mismo. Restaurar trae de ahí las que falten, y también si se perdió un archivo de esta PC. Una se quita de `Fotos` solo si tiene más de 30 días y no la usa ningún respaldo de la carpeta; si alguno no se puede leer, no se quita nada.
- Si no se pudieron copiar las fotos, el respaldo de los datos sirve igual y la pantalla lo dice.

**Archivo de un mundo (`.atlas.json`)**

- Las fotos van en una lista aparte, `photos`, en base64. El número de formato no cambia: las versiones anteriores leen el archivo y las ignoran.
- Antes de exportar un mundo con fotos se pregunta si van, y cuánto más pesa. Vienen incluidas. Si el archivo queda demasiado grande, se avisa que se exporte sin ellas.

**Sincronización**

- Cada foto es un archivo, `atlas-photo-<id>.json`, que **se sube una vez y se baja una vez** (`core/sync/photo-sync.mjs`). Pasan de a una, aparte de la sincronización normal, como los mapas reales. Mientras una no llega, el panel lo dice en su lugar.
- **La lista va por su cuenta:** entre dos dispositivos gana la de `photosAt` más nuevo, aunque lo demás del marcador sea más viejo.
- **Las versiones anteriores no las borran.** Escriben el marcador sin `photos`, y eso quiere decir "no sé", no "sin fotos". Quitarlas deja una lista vacía con su fecha.
- Un archivo de la nube se borra cuando ningún dispositivo usa esa foto y hace más de 7 días que se subió, y solo si en esa vuelta se leyó a todos. En la carpeta del teléfono no se borra: el plugin no puede.

**La cámara (Android)**

- «Tomar foto» abre la app de cámara del teléfono con `<input type="file" capture>`. **La app no pide permiso de cámara**, solo le presta un archivo con `FileProvider`. Ese original puede llevar la ubicación, así que se borra en cuanto se hizo la copia y, por si la app se cerró antes, cada vez que se abre (`CameraPhotosPlugin.kt`).
- En la PC y en la web hay un solo botón. En el iPhone, el sistema ya ofrece la cámara ahí mismo.

## Alternativas que descartamos

- **La imagen dentro de `atlas.db`,** como las fotos del mapa. Es lo más simple, pero 100 fotos pueden pesar 60 MB, que se repetirían en cada respaldo.
- **La imagen dentro del archivo de cada dispositivo.** Cada cambio de una nota volvería a subir todas las fotos.
- **Subir el número de formato** de los archivos. Las versiones anteriores dejarían de leerlos enteros por algo que pueden ignorar.
- **Guardar el original.** Pesa de 3 a 12 MB y lleva la ubicación.
- **Una sola foto de 1600 px.** Fue la primera propuesta: ni alcanza para mostrar un lugar ni deja leer una captura.
- **El plugin de cámara de Capacitor.** Otra dependencia, para lo que el WebView ya hace.

## Consecuencias

- Tres fotos por marcador pueden sumar varios MB. En la carpeta de la nube se nota la primera vez; después, solo lo nuevo.
- Si dos dispositivos sin conexión cambian las fotos del **mismo** marcador, queda completa la lista más nueva; no se mezclan.
- Un dispositivo con una versión anterior no ve las fotos.
- La copia de seguridad de Android admite unos 25 MB por app. Con muchas fotos puede dejar de hacerse: para no perderlas está la sincronización.
- La política de privacidad dice qué se guarda de una foto y cuándo se borra.
