# 0030. Íconos con las piezas del juego y qué se ve de lejos

Fecha: 2026-12-24. Estado: aceptada. Cambia en parte la [0017](0017-dibujo-de-los-iconos-del-mapa.md): los grupos y el dibujo de los pines. El lienzo, el teclado, los marcadores y el abanico siguen igual.

## Contexto

Los íconos eran figuras simples sobre una placa de color. Se distinguían entre sí, pero no parecían de Minecraft, y quien viene de otros mapas del juego tenía que aprenderlos.

Además, al alejar el mapa los íconos desaparecían, por dos razones:

- A más de 2 bloques por pixel, los que estaban a menos de 36 px se juntaban en un círculo con un número. Ya no se sabía qué había ahí.
- Cada capa tenía un límite fijo. A más de 8 bloques por pixel se dejaban de pedir de golpe todos los tipos comunes, aunque el usuario solo tuviera prendido uno.

En Chunkbase los íconos se quedan en su lugar, se enciman, y al alejarse se van ocultando por tipo.

## Decisión

**Dibujo.** Cada estructura es una pieza conocida del juego vista de frente (una cara, un bloque o un objeto), suelta y con un filo del color de su estado. Los marcadores, la barra lateral, las herramientas, las guías y el ícono de la app siguen el mismo estilo. Todo se dibujó para este proyecto: no se copian texturas del juego ni íconos de otros mapas.

**De lejos** (`pin-layout.mjs`):

- Cada estructura se queda en su lugar aunque se encime con otra. A más de 4 bloques por pixel, el ícono mide la mitad.
- Solo se juntan las que están a menos de 10 px, que casi se taparían por completo. Se ve el ícono de una con cuántas son.

**Qué tipos se ven** (`structure-density.mjs`):

- Se estima cuántos íconos habría en pantalla con lo que está prendido. Si pasan de 1100 por millón de pixeles, se ocultan los tipos que más hay, de uno en uno, hasta que caben.
- Los que al motor le toma mucho calcular (minas, tesoros, geodas, barrancos, lagos de lava, pozos y ciudades del End) tienen además su propio límite.
- De lejos, las estructuras se piden en cuadros más grandes (`structureTileSize()`): mismos resultados con muchas menos peticiones.

## Alternativas

- **Dejar todo siempre a la vista.** A 32 bloques por pixel, solo las cámaras de desafío ya serían más de tres mil por millón de pixeles: tapan el mapa.
- **Mantener los círculos y subir los límites.** Seguiría sin saberse qué hay en cada lugar.
- **Usar las texturas del juego.** Son de Mojang y no se pueden distribuir con la app.

## Consecuencias

- Con todo prendido, a 16 bloques por pixel ya no salen las cámaras de desafío, las ruinas oceánicas ni los portales; el aviso "Acércate para ver más estructuras" lo dice. Apagar tipos en Filtros hace que los demás se vean desde más lejos.
- Un tipo nuevo del motor necesita su dibujo y cuántas hay por millón de bloques. Mientras no se cuente, se toma 1.
- El pin está en un solo lugar (`pinGrid`): los botones, el lienzo y la foto del mapa usan la misma cuadrícula. Ya no hay que cambiar el CSS y el lienzo a la par.
- De lejos hay más íconos encimados que antes. Los de adelante tapan a los de atrás; al acercarse se separan.
