# 0037. Estructuras que agrega el usuario, y lo que oculta

Fecha: 2026-12-27. Estado: aceptada. Desde la [0041](0041-movida-no-es-un-estado.md), "Movida" ya no es un estado. Completa la [0006](0006-exportar-e-importar-mundos.md) (archivo de un mundo), la [0009](0009-sincronizacion-por-carpeta.md) y la [0014](0014-sincronizacion-que-no-pierde-datos.md) (sincronización).

## Contexto

El motor no encuentra todo: le faltan algunas ciudades antiguas y campamentos, y las mazmorras y los portales del End no los calcula (las mazmorras, desde la [0043](0043-mazmorras-en-el-mapa.md), sí). Quien encontraba una en su mundo solo la podía guardar como marcador, que es otra cosa: no tiene estado, no entra en los filtros por tipo ni en "Lo más cercano", y se mezcla con la base y los cofres.

También faltaba quitar de la vista algo que estorba sin borrarlo, y poder ver en el mapa solo los estados que uno quiera.

## Decisión

**Una estructura agregada es una marca (`structure_mark`) con `added = 1`**

- La llave sigue siendo `(mundo, dimensión, tipo, x, z)`. En una agregada, X y Z son donde el usuario la puso. Si ahí ya hay una marca del mismo tipo que en realidad está en otro lado, la llave se corre un bloque: nunca pisa otra marca.
- **La posición de verdad va siempre en `real_x`, `real_z`**, aunque sea la misma. Se puede corregir después sin cambiar la llave.
- Con eso, la nota, los estados, la búsqueda, los filtros, las herramientas, los respaldos y la sincronización sirven igual, sin otra tabla.
- **Nunca es huérfana ni "Movida":** no depende de lo que calcule el motor. Tampoco puede "No existir": si no está, se quita.
- `added` no se apaga con un cambio. Solo se va al quitar la estructura, que deja su lápida como cualquier marca.
- **Antes de agregar, la app busca una igual a 100 bloques o menos** y pregunta si es la misma. Si lo es, lo escrito pasa a la que ya estaba.
- Los tipos que el motor no calcula salen en los filtros y en el buscador solo si el mundo tiene uno.

**"Oculto" es un estado más de las estructuras (`status = 'hidden'`) y un sí o no de los marcadores (`marker.hidden`)**

- Los marcadores no tienen otros estados: solo se ven o no.
- Lo oculto no sale en el mapa, ni en la lista de la zona, ni en el progreso, ni en "Lo más cercano". Su nota se queda y se puede buscar.
- **En "Dónde hacer mi base" una estructura oculta sigue contando:** ocultarla no quiere decir que no exista.

**Filtro por estado**

- Filtros tiene la sección "Estado", con los seis. "Oculto" empieza apagado y va por su cuenta: "Todos los estados" no lo prende, y tenerlo apagado no cuenta como un filtro puesto.

**«Mis estructuras»: las tuyas, aunque su tipo esté apagado** (2026-12-28)

- Apagar un tipo apagaba también las que ya tenían una marca. Con los poco confiables era peor: agregabas un lago de lava, la app prendía todos los calculados, y al volver al mapa se apagaban junto con el tuyo.
- Es una capa más de Filtros (`layers.mine`), apagada al principio para no cambiarle el mapa a nadie. Lo que calcula el motor sigue apagado, y los estados se respetan.
- **Al agregar una, o al ir a una que ya tiene tu marca, se prende esta capa y no el tipo.** Es lo mismo que ya hacía «Mis marcadores».

**Entre versiones de la app**

- Migración 7: `structure_mark.added` y `marker.hidden`. La columna `status` pierde la lista de valores permitidos, que ya solo vive en `STRUCTURE_STATUS` del contrato.
- El formato de los archivos no cambia de número. Una versión anterior ignora `added` y enseña esa marca como huérfana, sin borrarla.
- Una versión anterior rechazaría un estado que no conoce. Por eso, en los archivos, una estructura oculta va como `"status": "unchecked", "hidden": true`: esa versión la ve sin revisar.
- Si llega un marcador sin `hidden`, quiere decir "no sé", no "visible".

## Alternativas que descartamos

- **Una tabla aparte para las agregadas.** Habría que repetir notas, estados, búsqueda, lápidas, exportación y sincronización, y juntar las dos en cada pantalla.
- **Un marcador con el tipo de la estructura.** Es justo lo que confundía.
- **Un sí o no de "oculta" además del estado de la estructura.** Guardaría el estado de antes, pero serían dos controles para lo mismo. Con «Deshacer» regresa el que tenía.
- **Los seis estados también en los marcadores.** Un marcador es un lugar del usuario: no hay nada que revisar.

## Consecuencias

- Si una versión nueva del motor empieza a encontrar una que el usuario agregó, salen las dos, una junto a la otra. La app no las junta sola: el usuario quita la suya.
- Al ocultar una estructura completada se pierde que estaba completada.
