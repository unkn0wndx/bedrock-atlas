# 0009. Sincronización por una carpeta compartida

Fecha: 2026-12-22. Estado: aceptada; el ADR [0014](0014-sincronizacion-que-no-pierde-datos.md) corrige casos de borrados, relojes, nombres repetidos y archivos copiados. Reemplaza la idea del registro de operaciones que estaba en `docs/architecture.md`.

## Contexto

- Queremos usar los mismos mundos en la PC, en otra PC y en el teléfono (fase 5) sin cuentas, sin servidores y sin registrar la app con Microsoft ni con Google.
- Casi todos ya tienen OneDrive (los respaldos van ahí por defecto). OneDrive, Dropbox o una carpeta de red copian archivos, pero no entienden bases de datos: si dos dispositivos escriben el mismo `.db`, se corrompe. Cuando dos escriben el mismo archivo a la vez, OneDrive guarda una copia con otro nombre ("archivo-PC.json").
- Lo que hay que pasar: los mundos (nombre, seed, plataforma, versión del juego y generación fijada), las marcas de estructuras y los marcadores. Lo que no: las fotos del mapa (pesan y se pueden volver a tomar), los ajustes (cada dispositivo tiene sus carpetas) y los respaldos.
- La misma lógica tiene que correr en el teléfono (Capacitor). Todo lo que decide va en `core/`; en cada plataforma solo leer y escribir archivos y los temporizadores.

## Decisión

### Un archivo por dispositivo, con todo

- Cada dispositivo escribe solo su archivo, `atlas-sync-<id del dispositivo>.json`, en la carpeta que elige el usuario, y nunca toca los de los demás. Se escribe como `.tmp` y se renombra: nunca queda a medias de nuestro lado.
- El archivo tiene **todo** lo que se sincroniza (no una lista de cambios): mundos con sus alias, marcas, marcadores y lápidas (lo borrado), más el nombre del dispositivo y la versión del formato (`SYNC_FILE_FORMAT` = 1). Formato exacto en `core/sync/format.mjs` y en `docs/architecture.md`.
- Cada dispositivo lee los archivos de los demás con nombre exacto `atlas-sync-<uuid>.json`. Los `.tmp` y las copias de conflicto de OneDrive no calzan con el nombre y se ignoran. Un archivo que dice ser de otro dispositivo que el de su nombre se salta.
- El archivo propio solo se reescribe si cambió lo que tiene (la fecha de escritura no cuenta): si no hay cambios, OneDrive no sube nada.

Por qué todo y no un registro de cambios: un dispositivo nuevo o que estuvo apagado meses se pone al día leyendo un archivo por dispositivo; no hay registros que ordenar ni que compactar; un archivo a medias se descarta entero y se vuelve a intentar; y repetir no cambia nada. Sin fotos, el archivo es chico (miles de marcadores son unos cientos de KB).

### Id y nombre del dispositivo

- El id es un UUID al azar en `<datos de la app>\device.json`, **fuera de la base**: un respaldo no lo lleva, así que restaurar el respaldo de otra PC no copia su id. Si ese archivo se borra o se daña, se crea otro id: el dispositivo cuenta como uno nuevo y no se pierde nada (su archivo viejo queda en la carpeta y no molesta).
- El nombre se puede cambiar (por defecto, el nombre de la PC) y viaja en el archivo para que los demás lo muestren.
- La carpeta (`syncFolder`, `null` = apagada) y el nombre (`deviceName`) son ajustes de este dispositivo: restaurar un respaldo no los toma del respaldo, igual que la carpeta de respaldos.

### Cómo se une (`planSync` en `core/sync/merge.mjs`)

- **Mundos:** el mismo id es el mismo mundo. Si dos dispositivos agregaron el mismo mundo por separado (típico con Xbox, donde se escribe la seed a mano), se reconocen por la misma seed, plataforma y nombre sin distinguir mayúsculas ni espacios de más, y se unen guardando el id del otro como alias (tabla `world_alias`). El alias viaja en el archivo: después ya no depende del nombre. Cada dispositivo aporta a lo más un mundo a cada unión, y un mundo que su propia lápida ya borró no se une por nombre. Nombre, versión del juego, generación y "mapa descargado" se toman del registro con el `updatedAt` más nuevo.
- **Marcas de estructuras:** se identifican por (mundo, dimensión, tipo, X y Z predichas), como dice la regla 5. Gana la de `updatedAt` más nuevo y cada una conserva su generación. Nunca se borra una marca porque cambió la predicción.
- **Marcadores:** por id; gana el de `updatedAt` más nuevo. Si el mismo id está en otro mundo de esta base (solo pasa con copias hechas a mano), no se toca.
- **Borrados:** borrar un mundo, un marcador o quitar una marca deja una lápida con la fecha (migración 2: `deleted_world`, `deleted_marker`, `deleted_mark`). Una lápida más nueva que la última edición borra; algo editado después del borrado gana, vuelve, y la lápida vieja se quita. Un mundo cuenta como editado si cambió él o algo de adentro. Las lápidas se pasan de un dispositivo a otro, así un borrado llega aunque el que borró ya no esté en la carpeta.
- **Empates:** con la misma fecha y distinto contenido gana siempre el mismo (el de texto "mayor"), en todos los dispositivos, para que todos terminen igual. Con el mismo contenido no se cambia nada. Un borrado y una edición con la misma fecha: gana la edición, para no perder nada por un empate.
- **Sin cambios no se escribe nada:** el plan solo trae lo distinto y al aplicarlo se conservan las fechas de origen. Sincronizar dos veces no sube `updatedAt`, ni `change_seq`, ni reescribe el archivo.

### Seguridad

- Antes de aplicar el borrado de un mundo que llegó de otro dispositivo se hace un respaldo `pre-sync`, que no rota. Si la sincronización solo cambia la generación de un mundo, se hace el `pre-gen-change` de siempre (regla 4); si trae las dos cosas, el `pre-sync` cubre las dos. Si el respaldo no se puede hacer, no se aplica nada, se avisa y se vuelve a intentar en la próxima.
- Un archivo a medias (OneDrive todavía lo baja), dañado, de un formato más nuevo o con una generación que este motor no conoce se salta entero con un mensaje en palabras simples, y se vuelve a intentar después. Los demás archivos se usan igual. Un archivo que no se pudo leer nunca borra nada.
- **Restaurar con la sincronización encendida:** lo que el respaldo trae y ya estaba borrado aquí al restaurar vuelve en todos los dispositivos. Para eso, al restaurar se guardan en `meta` (`sync.revive`) las lápidas que conocía la base que se reemplaza, hasta la próxima sincronización; lo que vuelve se marca como editado justo después de esa lápida, para que gane aunque un reloj vaya adelantado. Un borrado que llega después sí se aplica. Lo que otros dispositivos agregaron después del respaldo vuelve desde sus archivos, y sus ediciones más nuevas ganan: restaurar no borra nada en los demás.

### Cuándo

Al abrir la app (2 s después), cada 3 minutos, cuando cambia el archivo de otro dispositivo (`fs.watch`, solo como pista, 2 s después), 4 s después de un cambio local (solo escribe el archivo propio) y al cerrar (`onQuit` escribe el archivo antes del respaldo automático). Sin conexión todo sigue funcionando local; cuando la carpeta vuelve, se pone al día.

### Contrato

`settings.syncFolder` y `settings.deviceName`; `sync.status()` (estado, última sincronización, último error, los otros dispositivos con su nombre, su última actualización y si su archivo tuvo un problema, y `revision`, que sube cuando una sincronización trajo cambios para que la interfaz vuelva a pedir los datos) y `sync.now()`. Tipo de respaldo nuevo: `pre-sync`.

En el teléfono hace falta el adaptador: guardar el id, leer y escribir la carpeta y los temporizadores. Lo demás (formato, unión, lápidas) es el mismo `core/`. La API en memoria (`ui/src/api/mock.js`) muestra cómo, con la carpeta en un `Map`.

## Alternativas que descartamos

- **Registro de operaciones** (la idea anterior): más archivos, hay que ordenarlos y compactarlos, y con "gana lo más nuevo" por registro llega al mismo resultado que el estado completo.
- **Compartir la base `.db`** en la carpeta: se corrompe.
- **Un servicio en la nube** (Supabase, Firebase) o la API de OneDrive o Google Drive: piden cuentas, registrar la app o mantener un servidor, y van contra "todo local". Queda abierto para más adelante, con su propio ADR.
- **Relojes vectoriales o CRDT:** más exactos con relojes desiguales, pero mucho más complejos. Para una persona con pocos dispositivos alcanza con "gana lo más nuevo" por registro.
- **Cambiar la importación de `.atlas.json`:** sigue igual (une sin borrar nada), para pasar datos a mano.

## Consecuencias

- "Gana lo más nuevo" usa la hora de cada dispositivo. Si un reloj va muy adelantado, sus cambios ganan aunque sean viejos; si va atrasado, pierden. Windows y los teléfonos ajustan la hora solos, así que lo aceptamos.
- Si el mismo marcador se edita en dos dispositivos antes de sincronizar, gana la edición más nueva entera (no se mezclan campos).
- Copiar a mano la carpeta de datos de la app a otra PC copia `device.json`: las dos escribirían el mismo archivo y se pisarían. No pasa con respaldos ni al restaurar. Se arregla borrando `device.json` en una de ellas.
- Las lápidas no se borran nunca: son pocos bytes y borrarlas dejaría que un dispositivo que estuvo apagado mucho tiempo devuelva lo borrado. Si algún día pesan, se pueden podar con una regla segura (por ejemplo, más de un año y que todos los dispositivos ya hayan escrito después).
- Los archivos de dispositivos que ya no se usan se quedan en la carpeta y siguen aportando sus datos (nunca borran nada nuevo). Se pueden borrar a mano: lo que tenían ya está en los demás.
- Importar un `.atlas.json` con algo que otro dispositivo borró después de exportarlo: en la próxima sincronización se vuelve a borrar, porque el borrado es más nuevo.
- Un mundo con el mismo id pero otra seed o plataforma en otro dispositivo (solo con copias a mano) no se une: se salta.

**Nota (2026-12-24):** al restaurar se recuerda también la fecha de lo que el respaldo trae más viejo que como estaba, no solo las lápidas ([ADR 0023](0023-datos-que-no-se-pierden-en-silencio.md)).

**Nota (2026-12-26):** con Google Drive, el archivo de una instalación anterior del mismo dispositivo se une y se quita solo ([ADR 0034](0034-instalaciones-anteriores.md)).
