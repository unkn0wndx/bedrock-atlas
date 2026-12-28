# 0033. Leer dónde te quedaste en el juego

Fecha: 2026-12-26. Estado: aceptada. Cambia en parte la [0018](0018-lo-mas-cercano-estoy-aqui-y-portales.md): «Tú» ya no depende siempre de escribir X y Z. La cambia en parte la [0039](0039-ventana-companera.md): con la ventana compañera abierta se puede prender «Seguir mi partida», que sí lee mientras se juega.

## Contexto

«Estoy aquí» pedía escribir la posición cada vez. En un mundo de esta PC esa posición ya está guardada: el juego la escribe en la base del mundo, con la dimensión y el lugar donde se reaparece. La app ya sabe leer esa base para el mapa real (ADR 0031).

## Decisión

- **Solo se lee, y solo al abrir «Estoy aquí»** (o con «Leer otra vez»), de un mundo que se agregó desde su carpeta en esta PC. No se vigila la partida ni se lee nada mientras se juega.
- **Se lee un solo registro**, `~local_player`: posición, dimensión y punto de reaparición. Nada del inventario ni de otros jugadores.
- **Se dice de cuándo es**, porque el juego guarda cada tanto y no en cada paso.
- **No pisa lo escrito.** Si no había «Tú», se pone ahí. Si ya había, se ofrece con «Ponerme ahí».
- **La cama** (o el nexo de reaparición, en el Nether) se ofrece como destino o como marcador. Solo se guarda si la persona lo pide.
- **«Tú» se queda en este dispositivo**, como antes: no va en los respaldos ni en la sincronización.
- La carpeta la da la base de la app, no la ventana: por el contrato solo viaja el id del mundo (`worlds.player`).

## Consecuencias

- En consola, en el teléfono y en la web se sigue escribiendo a mano.
- Se probó con los cinco mundos de una PC: los cinco dan la posición. Ninguno tenía cama puesta, así que la cama solo se comprobó con datos armados.
- Si Mojang cambia ese registro, se dice que no se entendió y se escribe a mano.
