# 0015. Cada PC lleva la cuenta de sus respaldos, y los datos dañados se pueden recuperar

Fecha: 2026-12-23. Estado: aceptada. Cambia una parte del ADR [0004](0004-datos-y-respaldos.md): el nombre de los respaldos y su rotación.

## Contexto

Una revisión encontró casos en los que el usuario podía quedarse sin respaldos, o sin poder usarlos:

- La carpeta por defecto es `OneDrive\Bedrock Atlas\Respaldos`, la misma en todas las PC de una persona. El nombre no decía de qué PC era cada respaldo, así que "¿ya toca uno?" y la rotación contaban los de todas. Si una PC se cerraba siempre después que otra, nunca hacía el suyo, y la que más se usaba borraba los de la otra.
- El automático solo se hacía al cerrar la app. En Windows, Electron no emite `before-quit` al apagar o cerrar la sesión: quien apaga la PC con la app abierta no tenía respaldos.
- Con `atlas.db` dañada la app mostraba un error de SQLite y no abría, aunque hubiera 30 respaldos sanos en la carpeta.

## Decisión

### El nombre dice de qué dispositivo es

- `atlas-<fecha>-<tipo>[-n]_<nombre del dispositivo>_<8 caracteres de su id>.db`, por ejemplo `atlas-2026-12-22T21-05-00-auto_PC de la sala_0b7f6c1e.db`. El id es el de `device.json` (ADR 0009) y es lo que identifica a la PC. El nombre es el del ajuste `deviceName`: solo sirve para leerlo y puede cambiar.
- **Cada PC cuenta y rota solo los suyos.** `backupKeep` es por dispositivo.
- La lista muestra los de todas, dice de qué PC es cada uno y avisa antes de restaurar el de otra.

### Los que tienen el nombre viejo no se tocan

`atlas-<fecha>-<tipo>.db` se sigue leyendo y se puede restaurar, pero no hay forma de saber de qué PC es. Por eso no cuenta para "¿ya toca uno?" y **nunca se borra solo**: preferimos que sobren hasta 30 archivos a borrar el único respaldo de otra PC. La pantalla lo explica y el usuario los borra cuando quiera.

### También se respalda con la app abierta

- A los 20 segundos de abrir y luego cada 30 minutos se revisa si toca un automático, con la misma regla que al cerrar. Solo si algo cambió desde el último respaldo: después de un cierre normal, abrir la app no hace otro. Con "cada vez que cambie algo" se esperan al menos 4 horas entre dos.
- Los que se hacen con la app abierta no cuentan al cerrar. Si contaran, el de la mañana dejaría sin respaldo lo que se anotó en el día.
- Un automático con fecha del futuro (el reloj estuvo adelantado) no cuenta.

### Una base dañada se aparta, nunca se borra

- Si `atlas.db` no se puede leer, la app busca el respaldo sano más nuevo (primero los de esta PC) y pregunta: restaurarlo, empezar sin datos o cerrar. El diálogo dice dónde está cada cosa. **No se mueve ni se restaura nada sin que el usuario lo elija**; si cierra, la próxima vez se le vuelve a preguntar.
- Al elegir, los archivos dañados (`atlas.db`, `-wal`, `-shm`) pasan a `<datos de la app>\Datos dañados <fecha>\`.
- La carpeta de respaldos es un ajuste que vive dentro de la base, y con la base dañada no se puede leer. Por eso los ajustes de esta PC (`backupFolder`, `syncFolder`, `deviceName`) se copian en `device-settings.json`, junto a ella.
- El daño puede estar en una parte y la app abrir igual. Si un respaldo o una llamada topa con él, queda anotado en `meta` (`db.damaged`) y al abrir se corre `PRAGMA quick_check`. En ese caso el diálogo también deja abrir así. No se corre siempre porque en una base grande haría más lento cada arranque.
- Al actualizar la app, una base dañada en parte no se puede respaldar antes de migrar. La versión anterior la abría, así que la nueva no debe dejar fuera a la persona: prueba en una copia si migra sin perder mundos y, si se puede, ofrece "Abrir así por ahora". Antes de migrar copia los archivos tal cual a `Datos dañados <fecha>`.

### Borrar un mundo hace antes un respaldo

Tipo nuevo `pre-delete`, que no rota. En el teléfono es una copia interna y se quedan las 3 más nuevas. Si la copia falla, el mundo no se borra.

## Alternativas descartadas

- **Una subcarpeta por PC.** Ordena la carpeta, pero en una PC nueva habría que elegir la subcarpeta de la vieja para ver sus respaldos, y las versiones anteriores no los encontrarían ni a mano.
- **Guardar el dispositivo dentro del `.db`.** Habría que abrir cada archivo para saber si toca respaldar o qué borrar, y con OneDrive abrirlo puede bajarlo de la nube.
- **Contar como propios los de nombre viejo.** Funciona con una sola PC, pero con dos repite el problema: una borra los de la otra.
- **Respaldar en el evento `session-end` de Windows.** Da muy poco tiempo y puede dejar la copia a medias.
- **Restaurar solo el último respaldo si la base está dañada.** Puede ser viejo o de otra PC, y taparía datos que tal vez se pueden rescatar.

## Consecuencias

- La primera vez que se cierra la app después de actualizar se hace un automático, aunque hubiera uno viejo de ese día.
- Una versión anterior de la app (0.5.0 o menos) no ve los respaldos con el nombre nuevo: ni los lista ni los borra. Conviene actualizar todas las PC.
- Si se pierde `device.json`, la PC estrena id y sus respaldos de antes le parecen de otra: se ven y se restauran, pero ya no rotan.
- La app escribe una copia completa de la base en la carpeta antes de borrar un mundo. Como no rota, quien borre muchos mundos junta archivos.
- Si se restaura un respaldo con la sincronización encendida, lo que ya llegó a otros dispositivos regresa en la siguiente vuelta (ADR 0009). El diálogo lo avisa.

**Nota (2026-12-24):** los respaldos que no se pueden leer salen en la lista con su motivo, y al recuperar una base dañada se avisa si hay uno más nuevo que ahora no se puede abrir ([ADR 0023](0023-datos-que-no-se-pierden-en-silencio.md)).
