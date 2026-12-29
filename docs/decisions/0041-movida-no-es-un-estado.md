# 0041. «Movida» no es un estado

Fecha: 2026-12-28. Estado: aceptada. Cambia una parte de la [0037](0037-estructuras-agregadas-y-ocultas.md) y completa la [0006](0006-exportar-e-importar-mundos.md) (archivo de un mundo) y la [0014](0014-sincronizacion-que-no-pierde-datos.md) (sincronización).

## Contexto

Una estructura puede no estar donde dice el motor. Para eso había un estado, «Movida», que pedía sus coordenadas de verdad. Pero los estados son uno solo a la vez: quien encontraba una aldea en otro punto tenía que elegir entre decir que estaba movida o que ya la había completado. Son dos cosas distintas: dónde está y qué hiciste con ella.

Las coordenadas de verdad ya se podían escribir con cualquier estado («Corregir la posición»). Lo que sobraba era el estado.

## Decisión

**Está movida si sus coordenadas de verdad no son las predichas**

- Lo dice `isMoved()` (`ui/src/map/marks.mjs`) a partir de `real_x` y `real_z`. No se guarda aparte. Una que agregó el usuario no lo está nunca: su lugar es el que se dijo.
- `STRUCTURE_STATUS` queda con cinco: sin revisar, encontrada, completada, no existe y oculto. Corregir el lugar no cambia el estado, y cambiar el estado no toca el lugar.
- **En el mapa** se dibuja donde está, con la línea que ya tenía desde donde se predijo y una flecha ámbar en la esquina de abajo. El filo y la insignia son los de su estado. En el panel y las listas se dice al lado: «Completada · Movida».

**Las que ya estaban como «Movida» quedan «Encontrada»**

- Si se sabe dónde está, se encontró. Conservan sus coordenadas, su nota y sus fechas (migración 9). Pasarlas no cuenta como un cambio del usuario.
- **Los archivos de antes se siguen leyendo.** `currentStatus()`, en el contrato, da el estado de ahora de uno guardado con otra versión. Pasan por ahí el archivo de un mundo, el de la sincronización, lo que se guardó de un mundo borrado y la ruta que se recuerda.
- El número de formato no cambia: una versión anterior conoce los cinco estados que quedan.

## Alternativas que descartamos

- **Dejar el estado y permitir dos a la vez.** Cada filtro, cuenta y resumen tendría que decidir qué hacer con dos.
- **Un sí o no guardado (`moved`).** Podría contradecir a las coordenadas.
- **Pasarlas a «Completada».** Es decir más de lo que el usuario dijo.

## Consecuencias

- Ya no se puede filtrar por «solo las movidas». Una vista guardada que mostraba nada más ese estado se queda sin ninguno prendido: hay que elegir otros en Filtros.
- Mientras un dispositivo siga en la 0.17.1 o antes puede volver a marcar una como «Movida». Al llegar a uno con esta versión queda «Encontrada», aunque aquí estuviera completada: gana el cambio más nuevo, como siempre.
