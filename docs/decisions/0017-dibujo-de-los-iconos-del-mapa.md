# 0017. Grupos y lienzo para los íconos del mapa

Fecha: 2026-12-23. Estado: aceptada; los grupos y el dibujo de los pines cambiaron en la [0030](0030-iconos-del-juego-y-que-se-ve-de-lejos.md).

## Contexto

Cada estructura del mapa era un botón. A 8 bloques por pixel hay unas 1200 a la vista y casi todo el tiempo se iba en pintarlas: arrastrar costaba unos 70 ms por cuadro y la rueda más de 100.

Además no se entendía. Las que caían en el mismo lugar se acomodaban en fila, y de lejos esa fila medía cientos de pixeles, o sea miles de bloques: los íconos parecían estar donde no hay nada. También tapaban los marcadores del usuario, y con el teclado había que pasar por decenas de paradas de Tab, varias fuera de la vista y con el mismo nombre.

Opciones:

1. **Dibujar todos en un lienzo.** Es rápido, pero siguen encimados, y un lienzo no recibe clics, foco ni lo lee el lector de pantalla.
2. **Solo agrupar, con botones.** Se entiende, pero a 8 bloques por pixel quedan cientos de puntos en pantalla y sigue siendo pesado.
3. **Agrupar y, cuando aun así son muchos, dibujar en un lienzo** y dejar como botón solo lo que el usuario está usando.

Para el grupo se compararon en pantalla dos dibujos: un círculo con el número, y el ícono del tipo principal con "+N". El segundo parecía una estructura más y no quedaba claro que tocarlo acerca el mapa.

## Decisión

Opción 3, con el círculo.

- **Grupos** (`pin-layout.mjs`). A más de 2 bloques por pixel, las estructuras a menos de 36 px se juntan. Unas dan el lugar y las demás van con la más cercana de esas, así que el punto siempre está en una estructura real. El orden para elegirlas sale de cada estructura y no de la lista: al mover el mapa y cargar más, los grupos que ya se ven no cambian. Con 44 px casi no quedaban íconos sueltos.
- **De cerca todo sigue igual:** pines en su lugar y, si chocan, en fila. `spreadOverlaps` usa una rejilla (`point-grid.mjs`) y da exactamente lo mismo que antes; una prueba lo compara en datos al azar.
- **Lienzo con más de 60 íconos** alrededor de la vista, y de regreso a botones con menos de 45, para no cambiar a cada rato. El elegido, el que está bajo el cursor y el que tiene el foco siguen siendo botones de verdad: clic, hover, foco y lector de pantalla funcionan con el mismo código en los dos modos.
- **Los marcadores del usuario siempre son botones, encima, y no se agrupan.** De lejos, las estructuras que quedarían detrás de uno se corren al lugar libre más cercano (unos 20 px).
- **Marcadores encimados entre sí: en abanico.** Los que se taparían (una base con su almacén y su portal) se inclinan alrededor de su punta, que se queda en su bloque; el ícono sigue derecho. En fila habrían quedado donde no están, y en un grupo no se verían. Se tocan en su dibujo y no en su cuadro. Si hay tantos que alguno queda tapado, otro clic en el mismo lugar pasa al siguiente.
- **Una parada de Tab** para todos los íconos. Las flechas pasan al más cercano dentro de los 45° hacia ese lado. La primera regla que se probó (contar doble lo que se desvía) dejaba íconos a los que no se podía llegar en 42 de 300 mapas al azar; con esta, en ninguno.
- **Lo que no necesita redibujar, no redibuja:** las coordenadas del cursor van directo a su texto, y los chunks de slimes se recuerdan por regiones de 32×32 con un límite de 512.
- **Hasta 6 workers del motor en la PC**; 4 en Android, donde no se midió.

## Medición

Ventana de 1920×1040 en Electron, un mundo con 300 marcas y 60 marcadores, con otros programas trabajando en la misma PC. Trabajo del hilo principal por cuadro, mediana de 5 corridas:

| | 2 bloques/px, antes | ahora | 8 bloques/px, antes | ahora |
|---|---|---|---|---|
| Mover el cursor | 3.3 ms | 1.6 ms | 25.8 ms | 1.9 ms |
| Arrastrar | 6.7 ms | 4.0 ms | 67.2 ms | 7.3 ms |
| Rueda | 9.0 ms | 7.2 ms | 102.3 ms | 12.6 ms |

A 8 bloques por pixel, el tiempo típico entre cuadros al arrastrar pasó de 133 a 17 ms y con la rueda de 183 a 17 ms.

Con los chunks de slimes prendidos, a 2 bloques por pixel, arrastrar pasó de 26.1 a 5.1 ms y la rueda de 17.2 a 6.6 ms (3 corridas).

Workers: tiempo hasta tener completo el mapa visible, en 10 pares alternados de 6 recargas. Con 6 ganó en 8 de 10 (mediana de todas las recargas: 958 ms contra 1048 ms). Es una mejora chica; con la PC muy ocupada no se nota.

## Consecuencias

- El dibujo de un pin y el de un grupo están en dos lugares: CSS (`map.css`, `pins.css`) y lienzo (`pin-sprites.mjs`). Si cambia uno, cambia el otro. A cambio, la foto del mapa usa el mismo dibujo que la pantalla.
- Con decenas de marcadores muy juntos y el mapa muy lejos, tapan algunos grupos: ganan los marcadores.
- De lejos no se ve de qué tipo es cada estructura de un grupo: hay que pasar el cursor, acercar o usar los filtros.
- Con muchos íconos, el árbol del lector de pantalla no los tiene a todos. Se recorren con las flechas, y la lista completa sigue en "En esta zona".
- Lo que una herramienta dibuja sobre el mapa va como hijo de `PinLayer`, encima de los marcadores, y no necesita saber en qué modo están los íconos.
