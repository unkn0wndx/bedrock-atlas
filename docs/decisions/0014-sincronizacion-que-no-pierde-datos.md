# 0014. La sincronización no pierde datos ni dice que va bien cuando no

Fecha: 2026-12-23. Estado: aceptada. Completa los ADR [0009](0009-sincronizacion-por-carpeta.md) y [0011](0011-sincronizacion-en-el-telefono.md): la carpeta, un archivo por dispositivo y "gana lo más nuevo" siguen igual.

## Contexto

Una revisión con un simulador (varios dispositivos, cambios al azar, archivos a medias, relojes desiguales) y con los servicios de verdad encontró casos en los que se perdían datos, y otros en los que la app decía que todo estaba bien sin sincronizar nada:

- Borrar un marcador podía borrar el mundo entero, por una lápida vieja del mundo que el marcador estaba tapando.
- Lo que volvía con un respaldo se borraba otra vez si un dispositivo traía la lápida después de la primera vuelta. Lo mismo al importar un `.atlas.json` para recuperar algo borrado.
- Con un reloj adelantado, un cambio hecho después de recibir los datos perdía contra lo que corregía.
- El mismo `.atlas.json` importado como mundo nuevo en dos PC compartía ids de marcadores: borrar uno en un mundo lo borraba en el otro.
- Dos mundos con la misma semilla y nombres cruzados quedaban en `plan.conflicts`, y nadie lo veía.
- Si la carpeta se movía, la app creaba otra vacía y decía "Sincronizado".
- En Android, un proveedor de la nube puede entregar la lista a medias (`EXTRA_LOADING`). La app creía que su archivo no existía y creaba otro con el mismo nombre. Google Drive para escritorio muestra esos repetidos como `atlas-sync-<id> (1).json`, y la PC los ignoraba.
- Además, la plataforma de un mundo ahora se puede editar (ADR 0016) y no viajaba.

## Decisión

### Fechas

- La fecha de un cambio es **la mayor entre ahora y un milisegundo después de lo que reemplaza**. Vale para mundos, marcas, marcadores y lápidas. Así lo que el usuario hace viendo un dato siempre le gana a ese dato, sin importar los relojes.
- Lo que le gana a una lápida se queda con una fecha más nueva que ella. Una lápida vencida no puede volver a borrar más tarde.

### Borrados

- **Borrar algo de un mundo cuenta como actividad del mundo.** Para saberlo, la lápida de un marcador guarda de qué mundo era (migración 4, `deleted_marker.world_id`).
- **`sync.revive` se guarda para siempre**, no hasta la primera vuelta. Son las lápidas que se conocían al restaurar un respaldo: no pueden borrar lo que el respaldo trajo, aunque lleguen meses después. Si el usuario lo borra de nuevo, esa lápida es más nueva que la recordada y sí se aplica.
- **Importar recupera.** Lo que un `.atlas.json` trae y estaba borrado en ese mundo vuelve con la fecha de ahora y sin su lápida. Lo demás conserva su fecha.

### Qué mundo es cuál

- El mismo id, o un alias, es el mismo mundo aunque cambien el nombre o la plataforma. Por semilla, plataforma y nombre solo se unen mundos que ningún dispositivo tiene por separado.
- Si los alias dicen que dos mundos de este dispositivo son el mismo, **se juntan en uno**: se hace antes un respaldo `pre-sync`, no se pierde ninguna marca ni marcador, y Ajustes lo cuenta (`sync.status().joined`).
- Solo queda como conflicto el mismo id con otra semilla (copias hechas a mano). Ya no se calla: aparece en el dispositivo que lo trae.
- **Un id de marcador repetido en dos mundos son dos marcadores.** Uno de los mundos les cambia el id por uno derivado (`deriveMarkerId`), el mismo en todos los dispositivos. No se cambian los ids al importar, para que volver a importar el archivo no duplique.
- **La plataforma lleva su propia fecha** (`platformAt`). La versión 0.5.0 no la conoce: sin esa fecha, cualquier cambio de nombre hecho ahí regresaría la plataforma de antes.

### El archivo propio

- **La carpeta se crea solo al elegirla.** Si después falta, es un error que se dice; nunca se crea otra vacía.
- Si está ocupado (la nube lo está subiendo), se intenta de nuevo unas veces en menos de un segundo, y hasta unos tres al cerrar la app. Si no se pudo, se repite cada 30 segundos.
- Si alguien lo vacía, lo daña o lo cambia por uno viejo, se escribe de nuevo en la siguiente vuelta.
- `revision` sube en cuanto llegan cambios, aunque después falle la escritura: la interfaz siempre muestra lo que ya está en la base.
- **Después de recuperar una base dañada (ADR 0015)** puede tener cambios más nuevos que el respaldo. `recover()` deja `sync.recovered` en `meta`, y la primera vuelta lo une como si fuera de otro dispositivo antes de escribir encima, con sus lápidas. Si no se puede leer, no se pisa. Una restauración normal no lo hace: ahí el usuario pidió volver atrás.

### Archivos repetidos y listas a medias

- Se leen también las copias `atlas-sync-<id> (N).json`. Por dispositivo cuenta una sola, la de `writtenAt` más nuevo, y una copia del archivo propio nunca cuenta como otro dispositivo.
- En Android, si el proveedor dice que sigue cargando, se espera hasta 20 segundos. Si no termina o da un error, la vuelta falla con un mensaje claro y no se escribe nada. Al escribir se borran los repetidos propios.
- En la PC las copias propias se ignoran y no se borran: ahí borrar un archivo de la nube es decisión del usuario.

### Lo que ve el usuario

- Ajustes dice cuándo cambió algo cada dispositivo. Entre 3 y 60 días sin novedades sugiere revisarlo. Solo es una sugerencia: un dispositivo escribe únicamente cuando algo cambia, así que puede ser normal.
- Sin otros dispositivos no se muestra en verde: pregunta si se eligió la misma carpeta en el otro.
- Si falla, se avisa fuera de Ajustes: una tarjeta en la barra lateral y un punto en Ajustes en la barra del teléfono.
- Los textos sirven para cualquier nube, con pasos para Google Drive y OneDrive. Sin códigos de error ni rutas.

## Compatibilidad con 0.5.0

El formato sigue siendo el 1. `platformAt` y el `worldId` de los marcadores borrados son campos extra, que 0.5.0 ignora. Mientras haya un dispositivo con esa versión:

- No junta mundos ni cambia ids repetidos: ahí se pueden ver dos mundos iguales hasta que se actualice.
- Si se cambia la plataforma de un mundo entre PC, Xbox y otro, ese dispositivo deja de unir ese mundo hasta que se actualice. No pierde nada.
- Si ahí se borra un marcador, no dice de qué mundo era, y ese borrado no cuenta como actividad: un mundo borrado antes en otro dispositivo se borra igual, si no le hicieron otro cambio después.
- Un archivo con las plataformas nuevas usa el formato 2 (ADR 0016) y ahí pide actualizar.

## Alternativas que descartamos

- **Ids nuevos al importar como mundo nuevo:** arregla los importados desde ahora, pero no los que ya están en las bases, y volver a importar duplicaría.
- **Subir a formato 2 siempre:** dejaría sin sincronizar a los dispositivos con 0.5.0 sin necesidad.
- **Vencer las lápidas viejas por tiempo:** un dispositivo apagado muchos meses devolvería lo borrado.
- **Entrar con la cuenta de Google o Microsoft dentro de la app:** sigue abierto, con su propio ADR. La carpeta usa la cuenta personal de cada quien sin registrar la app.

## Consecuencias

- Restaurar un respaldo con la sincronización encendida sigue sin deshacer lo que ya llegó a otros dispositivos: sus cambios más nuevos vuelven (ADR 0009). El diálogo lo avisa.
- Las lápidas viejas no dicen de qué mundo eran. Se tratan como antes: borran el marcador esté donde esté.
- Si un mundo se borra en un dispositivo, se renombra en otro y se edita por dentro en un tercero, todo sin conexión, puede quedar el nombre de antes del cambio. Los datos no se pierden.
- Cuando dos mundos se juntan se queda el nombre del más nuevo, y para separarlos hay que volver al respaldo.
- "Empezar sin datos" después de una base dañada trae de vuelta lo del archivo propio si la carpeta de sincronización sigue elegida, o cuando se vuelva a elegir.
- `sync.revive` crece con cada respaldo restaurado. Son pocos bytes por cada cosa borrada.

**Nota (2026-12-24):** de las copias de un mismo dispositivo ya no se elige la más nueva: se unen todas. Lo que tenía un mundo borrado desde otro dispositivo se guarda por si vuelve ([ADR 0023](0023-datos-que-no-se-pierden-en-silencio.md)).
