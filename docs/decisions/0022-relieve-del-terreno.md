# 0022. Relieve del terreno en el mapa

Fecha: 2026-12-23. Estado: aceptada.

## Contexto

El mapa pinta biomas, y un bioma no dice si algo es montaña o llano ni dónde está la costa de verdad: cerca del agua, "océano" muchas veces es tierra y un bosque puede estar inundado. Chunkbase tiene una casilla, Terrain, que sombrea el mapa y corrige las costas.

El motor ya aproxima la altura del terreno (`mapApproxHeight`, de upstream). La usa para decidir si caben algunas estructuras.

## Decisión

- **Una capa opcional, "Relieve", apagada por defecto** (`showTerrain`). Se prende en Filtros o en Ajustes. Apagada, el mapa es el de siempre.
- **Sombras con el sol al noroeste**, sobre los mismos colores de los biomas. La pendiente se exagera más mientras más lejos se ve: cada celda junta más bloques y sin eso saldría plano. Bajo el agua se marca menos.
- **Costas según la altura.** Lo que queda por debajo de Y 62 se pinta como el agua más cercana, y un océano o río en seco, como la tierra más cercana, buscando hasta 6 celdas. Solo cambia el dibujo: buscar un bioma o ver su nombre sigue usando el bioma del juego.
- **La Y aproximada va junto a X y Z**, con "~".
- **Solo en la superficie.** El Nether no tiene una altura única. En el End se podría, pero tarda 1.8 s por cuadro de lejos.
- **Lo calcula el mismo worker que los biomas**, en el mismo cuadro (`ui/src/map/terrain.mjs`). Los cuadros con relieve se guardan aparte, y mientras llegan se ven los normales.

## Consecuencias

- Un cuadro tarda unos 150 ms en lugar de 60. En mundos con generación anterior a la 1.18, cerca de 1 s.
- Es una aproximación: no cuenta cuevas, árboles, picos ni acantilados finos. En la semilla 4242 da 81 donde Chunkbase dice 78. Por eso la app no la usa para nada más: ni para la Y de las estructuras ni para descartar las que quizá no existan.
- Las fotos del mapa guardan lo que se ve: con relieve si estaba prendido.
- `eng_heights` es nueva en el puente (versión 3). Si upstream cambia `mapApproxHeight`, hay que comparar otra vez con Chunkbase (`docs/engine-update.md`).
