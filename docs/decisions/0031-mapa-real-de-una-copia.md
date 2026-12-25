# 0031. El mapa real, leído de una copia del mundo

Fecha: 2026-12-24. Estado: aceptada.

## Contexto

La app calcula el mapa con la semilla y la versión (ADR 0001). En un mundo hecho a mano (WorldPainter y parecidos) eso no sirve: el terreno guardado no tiene nada que ver con la semilla. Medido con mundos reales, los biomas guardados coinciden con el motor en un 97 % en un mundo normal y en un 3 % en uno importado. Casi ninguno trae la marca de plantilla que la app buscaba.

Además, el mundo puede estar donde la app no llega. El caso que lo pidió: un mapa que se descargó en la PC, se subió a un Realm y se juega en Xbox. La consola y el teléfono no dejan leer los archivos del mundo, pero la copia de la PC sí se puede leer.

## Decisión

- **El mapa real es un dibujo, no un mundo.** Se lee una sola vez de una copia que hay en la PC (la carpeta del juego, otra carpeta o un `.mcworld`), se guarda solo cómo se ve desde arriba y se liga a cualquier mundo de la app, también a uno de Xbox. Después la copia ya no hace falta.
- **Qué se guarda.** Por cada columna de bloques, qué superficie es (`grass`, `sand`, `water:3`…) y su altura; cada 4 bloques, el bioma. Todo por su nombre: ni ids del juego ni del motor (AGENTS.md, regla 3). Los colores son de la app, sin texturas del juego, y salen de esos nombres al dibujar. De lejos se usa una versión ya dibujada, a 16 bloques por píxel.
- **Dónde se guarda.** En archivos aparte, fuera de `atlas.db`: pesó 14 MB en un mundo de 6,000 × 6,000 bloques y 35 MB en uno de 10,000 × 10,000, y cada respaldo lo volvería a copiar. En la base solo va la referencia (`world.real_map`). Un respaldo restaurado conserva la referencia; si los archivos ya no están, se vuelve a leer o llega por la sincronización.
- **Sincronización.** La referencia viaja en el archivo de cada dispositivo, con su propia fecha (`realMapAt`), como la plataforma: las versiones de antes la ignoran sin borrarla. Los datos van en archivos aparte de unos 2 MB, `atlas-map-<id>-<n>.json`, que no cambian nunca: se suben una vez y se bajan de a uno, así que un corte no obliga a empezar otra vez.
- **Un mundo hecho a mano no muestra estructuras calculadas** en la superficie, salvo las que el usuario ya revisó. Se pueden ver de todos modos.
- **Se detecta solo.** Al buscar los mundos de la PC se compara una muestra de los biomas guardados con los del motor. También se puede marcar y desmarcar a mano, y eso manda.
- **Solo la superficie.** El Nether tiene techo y desde arriba no se ve nada: ahí sigue el mapa de la semilla.

Se descartó una «vista natural» para todas las semillas (colores de terreno calculados): al usuario no le gustó cómo se ve.

## Los datos

`core/real-map/` tiene el lector y el formato, sin Node ni DOM. Archivos de un mapa: `index.json` y `1.bin`, `2.bin`… (hasta unos 2 MB cada uno).

- **Cuadros de cerca** (`near`): 512 × 512 bloques. Superficie y altura de cada bloque, y el bioma cada 4.
- **Cuadros de lejos** (`far`): 512 × 512 píxeles de 16 bloques, en RGBA. Transparente donde no hay nada guardado.

Los dos van comprimidos con `deflate`. El índice dice en qué archivo y en qué lugar está cada uno.

Un mundo de Bedrock es una base LevelDB. Se leen los `.ldb` y también el `.log`, donde está lo último que se guardó. De cada dato vale el de número de secuencia más alto. La altura sale de los bloques: la que guarda el juego no es confiable en los mundos convertidos. La lectura se reparte entre varios hilos (`platform/desktop/real-map/`): los dos mundos de arriba tardaron 15 y 36 segundos, y la app no se detuvo mientras tanto.
