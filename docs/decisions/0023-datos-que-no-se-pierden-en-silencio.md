# 0023. Los datos no se pierden en silencio

Fecha: 2026-12-24. Estado: aceptada. Completa los ADR [0004](0004-datos-y-respaldos.md), [0009](0009-sincronizacion-por-carpeta.md), [0011](0011-sincronizacion-en-el-telefono.md), [0014](0014-sincronizacion-que-no-pierde-datos.md) y [0015](0015-respaldos-por-dispositivo.md).

## Contexto

Una revisión de la capa de datos encontró casos en los que se perdía algo sin que nadie lo notara. Los dispositivos que siguen en la 0.8.1 comparten carpeta con los nuevos, así que el formato del archivo de sincronización no puede cambiar de una forma que alguno no entienda. Tampoco hace falta migrar el esquema: lo nuevo cabe en `meta`.

## Decisión

### La versión del juego que se anota sola

La PC la lee del `level.dat` y la anota **sin cambiar `updatedAt`**: no es algo que el usuario haya editado. Antes, ese cambio le ganaba a un nombre o una generación corregidos en otro dispositivo y revivía mundos borrados.

Entre registros **con la misma fecha** se queda la versión más alta. No se toma siempre la más alta de todos: si el usuario la corrige hacia abajo, su edición es más nueva y tiene que ganar.

Un dispositivo en 0.8.1 desempata esa igualdad por texto. Puede mostrar la versión anterior hasta que se actualice, pero no cambia nada más ni se quedan pasándose el cambio.

### Un mundo que vuelve

Cuando otro dispositivo borra un mundo, lo que tenía aquí se guarda en `meta` (`sync.removed`), en la misma transacción que lo quita. Al unir es una fuente más. Todo lo que tiene es anterior al borrado, así que no revive nada por sí solo; si el mundo vuelve, se une con las reglas de siempre.

Es local. La otra opción era que el archivo dijera qué se borró junto con el mundo, pero la 0.8.1 no lo entendería y podría volver a borrar lo recuperado.

### Restaurar

Además de las lápidas conocidas, `sync.revive` guarda la fecha de lo que el respaldo trae en una versión más vieja que la que había. Si una marca se quitó, se volvió a poner y luego se restaura un respaldo de antes, la lápida que quedó en otro dispositivo ya no la borra. Si vuelve un mundo entero, vuelve también lo que se le había quitado antes de borrarlo.

Un respaldo con generaciones que el motor no conoce se rechaza antes de tocar nada.

### Copias del archivo de un dispositivo

Se unen todas. Elegir por `writtenAt` dejaba fuera a la buena si el reloj estuvo adelantado, y una vieja no estorba: cada dato lleva su fecha.

### El teléfono que perdió su base

Una base nueva se trata como una recuperada: la primera sincronización une el archivo propio antes de escribirlo. En un teléfono nuevo no hay archivo y no cambia nada. La base usa `synchronous = FULL`, porque ahí no hay respaldos.

### Respaldos

- `meta` recuerda la carpeta que ya se usó (`backup.used_folder`). Si falta, no se crea otra vacía: se dice.
- Un respaldo que no se puede leer se muestra con su motivo, y se distingue el dañado del que ahora no está disponible.
- Antes de renombrar un archivo recién escrito (la base que se restaura o se recupera, el de sincronización) se pide que llegue al disco.

## Consecuencias

- `sync.removed` ocupa lo que pesaban los mundos borrados desde otro dispositivo, y se queda en la base mientras no vuelvan.
- Si el dispositivo que tenía los cambios sin enviar sigue en la 0.8.1, el mundo vuelve sin ellos, como antes.
- Un teléfono que perdió su base recupera lo del primer lugar que sincroniza (la carpeta o Google Drive), no de los dos.
- Al recuperar una base dañada no se revisan las generaciones, porque el motor todavía no está cargado.
