# 0018. Lo más cercano, Estoy aquí y Revisar mis portales

Fecha: 2026-12-23. Estado: aceptada.

## Contexto

El mapa respondía "¿qué hay aquí?", pero no lo que más se pregunta jugando: dónde está la aldea o el bioma más cercano, hacia dónde caminar desde donde estás y por qué un portal te saca en otro lado. Las tres respuestas ya estaban en la app (el motor, tus marcas y tus marcadores), solo que había que buscarlas a mano.

Lo que no se podía romper:

- Una estructura marcada "no existe" no se ofrece, y una movida cuenta donde está de verdad (AGENTS.md, regla 5).
- Buscar lejos no puede congelar la ventana ni atrasar el dibujo del mapa.
- La app no ve el juego: no sabe dónde estás, a qué altura quedó un portal que no lo dice ni si una zona sigue cargada.
- Igual en la PC que en el teléfono, con teclado y con el dedo (ADR 0012 y 0013).

## Decisión

Tres herramientas más con la forma del ADR 0012: una entrada en `MAP_TOOLS`, otra en `TOOL_VIEWS` y un panel. El menú queda en este orden: Lo más cercano, Estoy aquí, Medir distancia, Atajo por el Nether, Revisar mis portales, Chunk de slimes más cercano. Al menú del punto solo se agrega "Estoy aquí".

### Lo más cercano

- **Una sola búsqueda para estructuras y biomas**, en español. No salen calabozos ni portales de regreso del End, y los tipos poco confiables solo si ya están prendidos en los filtros.
- **Por anillos cuadrados cada vez más grandes**, uno por petición al worker, detrás de lo que el mapa necesita para dibujarse. Entre un anillo y otro se puede cancelar, y lo encontrado solo se da cuando ya se vio todo lo que está a esa distancia, así que después no aparece otro más cerca (en los biomas, con el detalle que se dice abajo). La alternativa, pedir de una vez el cuadrado completo, tarda lo mismo con algo a 200 bloques que sin nada, y no se puede cancelar.
- **Límite: 20,000 bloques para estructuras y 10,000 para biomas.** Al llegar dice "No hay ninguno a menos de N bloques".
- **Un bioma se busca por manchas, no por puntos.** "Siguiente" pasa a otra mancha, no al bloque de al lado. Hasta 2,048 bloques se miran 16 puntos por cada celda de 64 bloques; más lejos, uno, y el panel avisa que puede faltar una mancha muy pequeña.
- **Altura.** Los biomas de la superficie se leen en Y 256, encima de cualquier montaña: en Y 64, dentro de una montaña sale la cueva. El mapa leía Y 64 y por eso pintaba cuevas sobre las montañas; desde el 2026-12-30 también lee Y 256 (`mapY()` en `ui/src/map/tiles.mjs`). Los de cueva, en Y 0; la Oscuridad profunda, en Y −51, que es donde están las [ciudades antiguas](https://minecraft.wiki/w/Ancient_City). El panel dice qué altura usó y avisa que los de cueva no se ven en el mapa.
- **Lo encontrado siempre se ve solo.** El mapa se acerca hasta que la estructura no pueda quedar en un grupo de íconos (ADR 0017), aunque se toque "Siguiente" con el mapa muy lejos.

Cuánto hay de cada bioma de cueva por altura (celdas de 64 bloques en 32,000 × 32,000, cuatro semillas, generación 26.60):

| Bioma | Y −60 | Y −51 | Y −20 | Y 0 | Y 20 | Y 64 |
|---|---|---|---|---|---|---|
| Oscuridad profunda | 113,268 | 93,482 | 20,020 | 7,812 | 2,539 | 127 |
| Cuevas frondosas | 6,223 | 13,231 | 87,241 | 103,844 | 55,591 | 6,421 |
| Cuevas de espeleotemas | 1,929 | 12,757 | 66,712 | 115,376 | 95,469 | 28,696 |
| Cuevas de azufre | 511 | 1,328 | 15,189 | 27,242 | 18,322 | 401 |
| Cuevas de hielo | 2,506 | 4,228 | 20,822 | 23,470 | 11,502 | 627 |

Tiempo para encontrar los dos primeros de cada bioma de la superficie desde X 0, Z 0 (semilla 4242, generación 1.21.60, en Node): de 16 a 400 ms en total, y el anillo más lento, 142 ms.

### Estoy aquí

- **"Tú" lo escribe el usuario.** Dos campos y Enter; en X también se pueden pegar las coordenadas completas. Va con su dimensión.
- **Se recuerda por mundo en este equipo** (`localStorage`, `atlas.map.here`), no en la base: es dónde está una persona frente a una pantalla, no un dato del mundo. En la base viajaría con la sincronización y el teléfono movería el "Tú" de la PC.
- **"Tú" se ve aunque la herramienta esté cerrada**, y tocarlo la abre. Es lo único que dibuja una herramienta y responde a un toque: `MapView` lo revisa solo si ahí no hay un pin. Va debajo de los marcadores, para no tapar el de "Morí aquí", que cae en el mismo bloque.
- **Con el destino en otra dimensión**, el camino se da en la tuya, hasta el punto que le toca (÷ 8 o × 8). Con el End no hay equivalente y se dice.
- **"Morí aquí" guarda un marcador normal** (calavera roja, con fecha y hora en el nombre), así que se busca, se sincroniza y se borra como los demás. Queda como destino.
- **Sin cuenta regresiva.** Lo que sueltas desaparece a los 5 minutos, pero el juego solo los cuenta [con la zona cargada](https://minecraft.wiki/w/Item_(entity)), y eso la app no lo ve. Un reloj diría que ya no hay nada cuando todavía está ahí. Se explica con una frase.

### Revisar mis portales

- **Reglas de Bedrock** ([wiki, Nether portal](https://minecraft.wiki/w/Nether_portal), revisada el 2026-12-23): X y Z van 1:8, Y no cambia, se busca en un cuadrado de 128 bloques a cada lado en las dos dimensiones y gana el más cercano en línea recta contando la altura. Si no hay ninguno, se hace uno nuevo.
- **Se revisa la ida y la vuelta** de cada portal: conecta bien, está cruzado, no tiene pareja o al volver no hay ninguno. También dice cuáles comparten salida.
- **Dónde poner el que falta** es [el punto donde el juego empieza a buscar](https://minecraft.wiki/w/Tutorial:Nether_portals). Antes de proponerlo se vuelve a revisar todo con ese portal puesto: si no alcanza, lo dice, y si le quita la conexión a otro par, avisa.
- **Lo que no se sabe no se inventa.** Con varios portales cerca y alguno sin Y, o si dos empatan, el resultado es "Probable" y dice qué Y hace falta. Con un solo candidato la altura no importa y es seguro.
- **Solo cuentan los marcadores de categoría Portal.** De uno sin marcar la app no sabe nada; los textos dicen "ningún portal tuyo" o "no marcaste ninguno".

## Lo que no está confirmado

- Si el borde de los 128 bloques cuenta (se toma como que sí) y si el área es por bloques o por chunks.
- Qué portal gana en un empate: la wiki no lo dice.
- La velocidad en Bedrock: 4.317 bloques por segundo caminando y [5.612 corriendo](https://minecraft.wiki/w/Sprinting) son los datos generales de la wiki.
- Nada de esto se probó dentro del juego.

## Consecuencias

- `TOOL_VIEWS` acepta dos cosas nuevas: `search`, para una herramienta que le pregunta al motor por partes (`use-tool-search.js`), y `focus` con `onlyIfHidden`. `slime` y `nether` no cambian.
- El worker tiene tres operaciones más (`biomeCells`, `biomeSpot`, `biomeColors`). Las del mapa siguen igual.
- `ui/src/map/biomes.mjs` tiene los nombres en español de los biomas y desde qué generación existen. Si una versión nueva del motor trae otro bioma, falla una prueba hasta agregarlo.
- Un bioma de cueva puede estar más cerca a otra altura de la que se busca. Buscar en varias alturas tomaría varias veces más tiempo y se dejó fuera.
- Dos equipos con el mismo mundo tienen cada uno su "Tú".
- La revisión depende de qué tan bien estén escritos los marcadores: un portal movido unos bloques puede cambiar el resultado si hay otro cerca.
