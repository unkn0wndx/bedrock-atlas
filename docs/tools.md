# Herramientas

Las cuentas detrás de las herramientas del mapa: coordenadas, listas pegadas, viajes, atajo por el Nether, conexiones de portales, chunks de slimes, la búsqueda de lo más cercano y dónde hacer la base. No dependen del motor; las búsquedas le preguntan desde `ui/src/map/`.

- Código: [`core/tools/`](../core/tools/) (funciones puras, sin DOM ni Node; se importan desde `core/tools/index.mjs`).
- Pruebas: `core/tools/*.test.mjs` (corren con `npm test`).
- Se usan desde el mapa (ver [En el mapa](#en-el-mapa) y los ADR [0012](decisions/0012-herramientas-en-el-mapa.md), [0013](decisions/0013-sin-pantalla-herramientas.md) y [0018](decisions/0018-lo-mas-cercano-estoy-aqui-y-portales.md)). Sus paneles están en `ui/src/screens/map/`, con partes en `ui/src/screens/tools/`.

Revisado el 2026-12-23. Cada dato del juego dice de dónde sale y si está confirmado.

## Coordenadas (`coords.mjs`)

Ejes del juego: **−Z es el norte**, +Z el sur, +X el este y −X el oeste.

| Función | Qué hace |
|---|---|
| `chunkOf({x, z})` | Chunk del bloque: `piso(x ÷ 16)`, `piso(z ÷ 16)`. El bloque −1 está en el chunk −1, no en el 0. |
| `toNether({x, z})` | `piso(x ÷ 8)`, `piso(z ÷ 8)`. |
| `toOverworld({x, z})` | `x × 8`, `z × 8`. |
| `distance(a, b)` | Distancia horizontal en línea recta. La altura no cuenta. |
| `direction(from, to)` | Uno de `N NE E SE S SW W NW`: sectores de 45° centrados en cada rumbo (el norte va de −22.5° a 22.5°). `null` si los dos puntos son el mismo. |
| `readCoordinate(texto)` | Lee lo que escribe el usuario en un campo: entero con signo opcional, también con el menos tipográfico (−) y con comas de miles ("1,240"). Da `{ value, problem }`; `problem` dice si está vacío, no es un entero o queda fuera del mundo (30 millones de bloques). |
| `parseCoordinate(texto)` | Solo el valor: `null` si no sirve. |
| `parseCoords(texto)` | Lee X y Z, o X, Y y Z, escritas juntas como se suelen copiar: "184 -96", "X 184 · Z -96", "184 ~ -96". Una coma con tres cifras y sin espacio separa miles: "1,240, -500" es X 1240, Z -500, y "100,200" es un solo número. |

Todas devuelven `0` en lugar de `−0`.

**Conversión superficie ↔ Nether (confirmado).** La [wiki, Nether portal](https://minecraft.wiki/w/Nether_portal) da la proporción 1:8 en X y Z (Y no cambia), con la superficie → Nether como `piso(X ÷ 8)`. Redondea hacia −∞: −29.9 queda en −30. No marca ninguna diferencia para Bedrock.

## Listas pegadas (`coord-list.mjs`)

`readPlaceList(texto, { dim, max })` lee lo que alguien pega de una libreta, un lugar por renglón, y da `{ places, pending }`. Nada se descarta en silencio: lo que no entiende sale en `pending`, tal cual y con el porqué, y lo que se pudo leer de otra forma lleva `doubt`.

- **Números.** Dos son X y Z; tres, X, Y y Z, con el orden que digan las letras X, Y y Z si las hay. Lee comas, diagonales, paréntesis, tablas, viñetas, numeración y el menos tipográfico. Las comas de miles van como en `parseCoords`; "1.240" se toma como 1240, con `doubt: 'thousands'`.
- **Nombre.** Va antes o después de los números, o en el renglón de arriba. Un número junto al nombre es del nombre si sobran ("Aldea 2 120 64 -340"). "Aldea 2 120 -340" se decide con los demás renglones; si no alcanza, `doubt: 'name'`.
- **Dimensión.** La dice un título ("== NETHER ==", "Dans l'End"), que vale para los renglones que siguen, o el mismo renglón ("Fortaleza (Nether)"), en los cuatro idiomas. "Portal al Nether" no cuenta: ese portal puede estar en la superficie.
- **Varios lugares en un renglón** solo se separan con `;`, `|`, una flecha o una diagonal entre espacios. Si no, queda pendiente.
- **Altura.** Fuera de lo que mide la dimensión (−64 a 320 en la superficie, 0 a 256 en el Nether y el End) se guarda igual, con `doubt: 'height'`.

La vista previa es [`PasteListDialog.jsx`](../ui/src/screens/map/PasteListDialog.jsx) y lo que decide está en [`paste-list.mjs`](../ui/src/map/paste-list.mjs): lo que ya existe en el mismo X y Z de su dimensión, o se repite en la lista, queda sin la marca y no se guarda si no se elige. Se guardan con `markers.createMany`, que es una sola transacción: todos o ninguno, hasta `MARKER_BATCH_MAX` (200). `markers.removeMany` hace lo mismo para "Deshacer". Lo que queda sin leer se recuerda por mundo hasta cerrar la app.

Se abre en "Agregar marcador", en "Para empezar" de Inicio, buscando "Pegar una lista" o al pegar una lista en el buscador de Inicio o del mapa.

`markers.updateMany` cambia la categoría, el color o el ícono de varios a la vez, también en una sola transacción. Lo usa "Mis marcadores".

## Viajes (`travel.mjs`)

| Función | Qué hace |
|---|---|
| `planTravel(from, to)` | De un punto a otro de la misma dimensión: `distance` (redondeada), `direction`, `dx` y `dz` (lo que tienen que cambiar X y Z) y los segundos caminando y corriendo. En línea recta y sin contar la altura. |
| `bearing(from, to)` | El rumbo exacto en grados, desde el norte y en el sentido del reloj: 0 es −Z y 90 es +X. `null` si es el mismo punto. Es el ángulo de la brújula de "Estoy aquí". |
| `pointInDim(p, fromDim, toDim)` | El mismo lugar visto desde otra dimensión. Del Nether a la superficie da el centro de los 8 × 8 bloques que le tocan. `null` con el End, que no tiene equivalente. |

**Velocidad al correr.** 5.612 bloques por segundo según la [wiki, Sprinting](https://minecraft.wiki/w/Sprinting) (`SPRINT_SPEED`). Igual que al caminar, no está confirmado para Bedrock: es para dar una idea.

**Lo que sueltas al morir** ([wiki, Item (entity)](https://minecraft.wiki/w/Item_(entity))): desaparece después de 6000 ticks (5 minutos) con la zona cargada. Si la zona se descarga, la cuenta se detiene. Por eso "Morí aquí" lo explica y no pone un reloj.

## Atajo por el Nether (`nether.mjs`)

`planNetherShortcut(from, to, { knownPortals, walkSpeed })` planea un viaje entre dos puntos de la superficie:

1. Entras por tu portal en `from` y apareces cerca de **`netherFrom` = `toNether(from)`**.
2. Caminas hasta **`netherTo` = `toNether(to)`** (rumbo `direction`) y construyes ahí un portal.
3. Al cruzarlo sales cerca de **`arrival` = `netherTo × 8 + 4`**: parado en medio del bloque del Nether (x + 0.5), la superficie queda en x × 8 + 4. `arrivalOffset` es la distancia de `arrival` a `to`: como mucho unos 6 bloques.

También devuelve `overworldDistance`, `netherDistance` y `saved` (redondeados, en bloques; `saved` nunca es negativo) y `walkSeconds` (distancia ÷ `walkSpeed`).

**Velocidad al caminar.** 4.317 bloques por segundo según la [wiki, Walking](https://minecraft.wiki/w/Walking). La página no dice si Bedrock usa lo mismo. Es solo para dar una idea del tiempo.

### Avisos de portales

`knownPortals` son los portales que ya conoces. El mapa usa los marcadores de categoría `portal`, en cualquier dimensión. La app no sabe de los portales que no marcaste.

| Aviso | Cuándo | Qué significa |
|---|---|---|
| `portal-near-arrival` | Hay un portal conocido de la superficie en el cuadrado de 256 × 256 alrededor de `arrival` (a 128 bloques o menos en X y también en Z). | Al cruzar el portal nuevo, el juego puede mandarte a ese en lugar de crear uno junto al destino. |
| `portal-near-nether-target` | Hay un portal conocido del Nether en el mismo cuadrado alrededor de `netherTo`. | Quizá ya tienes un portal que te sirve, o el nuevo y ese se van a mezclar al volver. |

`nearbyPortals.arrival` y `nearbyPortals.netherTarget` traen los portales de cada aviso, del más cercano al más lejano, con su `distance`.

**El mismo portal.** El mapa no llama a `planNetherShortcut` directo sino a `planShortcut` de [`ui/src/map/nether-tool.mjs`](../ui/src/map/nether-tool.mjs). Primero ve si ya tienes alguno de los cuatro portales del viaje: un portal conocido de la misma dimensión a `PORTAL_PLACEMENT_RADIUS` (16) bloques o menos del lugar del plan cuenta como ese mismo portal, porque el juego, si no encuentra uno, lo crea a esa distancia como mucho. Los cuatro, en orden: tu portal de salida (superficie, en `from`), donde apareces (Nether, `netherFrom`), el que construyes (Nether, `netherTo`) y por donde sales (superficie, `arrival`).

- Los portales del viaje no generan avisos: no son "otro portal". Los demás sí. La excepción es tu portal de salida en un viaje tan corto que queda cerca de `arrival`: avisa mientras no tengas el portal de llegada, porque el juego puede mandarte de vuelta a él.
- Los pasos nombran los que ya tienes ("Entra al Nether por tu Portal de Aldea…") en lugar de pedir construirlos, y "Guardar los portales" solo guarda los que faltan (categoría `portal`, sin Y, con el nombre del lugar: "Portal de Base principal").

### Qué hace el juego (Bedrock)

Fuente principal: [wiki, Nether portal](https://minecraft.wiki/w/Nether_portal).

| Dato | Estado |
|---|---|
| Al llegar a la otra dimensión, Bedrock busca un portal ya construido en un área de **256 × 256 bloques (radio 128) en las dos dimensiones**. Java busca 128 en la superficie, pero solo 16 en el Nether (desde 20w28a). Bedrock no tiene ese cambio. | Confirmado en la wiki. Constante `PORTAL_SEARCH_RADIUS = { overworld: 128, nether: 128 }`. |
| Si hay varios, elige el más cercano en línea recta, contando la altura. | La wiki lo da como regla general, sin decir nada distinto para Bedrock. Probable. |
| Si no encuentra portal, crea uno en el lugar válido más cercano **a no más de 16 bloques en horizontal** (cualquier altura). Si no hay lugar, prueba con un espacio más chico. Si tampoco, lo fuerza en el punto de llegada (Y entre 70 y 10 menos que el alto del mundo), con una plataforma de obsidiana. En Bedrock la obsidiana va rodeada de netherrack y el portal puede quedar flotando. | Confirmado en la wiki. Constante `PORTAL_PLACEMENT_RADIUS = 16`. En Bedrock solo un jugador hace que se cree un portal. |
| El área de búsqueda de Bedrock es por bloques o por chunks, y si el borde (128) cuenta. | **Sin confirmar.** Usamos un cuadrado por bloques con el borde incluido. |
| El punto exacto desde el que se calcula la llegada (posición del jugador o bloque del portal). | **Sin confirmar.** Usamos el centro del bloque, así que `arrival` es aproximado (más los hasta 16 bloques que el juego puede mover el portal nuevo). |

Por eso el resultado usa frases prudentes: "saldrás cerca de", "el juego puede mandarte a ese".

**Consecuencia práctica en Bedrock.** Como el Nether también busca 128 bloques, y 128 bloques del Nether son unos 1 024 de la superficie, dos portales de la superficie a menos de unos 1 000 bloques pueden terminar en el mismo portal del Nether. Para que no se mezclen, cada portal de la superficie necesita su propio portal en el Nether, más cerca de su punto ÷ 8 que cualquier otro. Esto sale de los datos de arriba; no lo probamos en el juego.

## Revisar portales (`portal-links.mjs`)

Usa las mismas reglas del juego que la tabla de arriba.

| Función | Qué hace |
|---|---|
| `portalExit(portal, portals)` | Por dónde sales al cruzarlo: el portal más cercano al punto que le toca, de los que están a 128 bloques o menos en X y en Z. `null` si no hay (el juego haría uno nuevo). |
| `auditPortals(portals)` | Revisa todos, de ida y de vuelta. Primero los que tienen un problema. |

Cada portal queda en uno de estos estados:

| `status` | Qué pasa |
|---|---|
| `paired` | Vas y vuelves por los mismos dos. |
| `crossed` | Sales en uno, pero al volver apareces en otro portal tuyo. |
| `no-return` | Sales en uno, pero al volver no hay ninguno cerca. |
| `alone` | No hay ninguno cerca al ir. |

- **`sure: false`** es "probable": hay varios candidatos y falta alguna Y, o dos quedan a la misma distancia. Con un solo candidato la altura no cambia nada.
- **`sharedWith`** son los otros portales que salen por el mismo.
- **`fix`** es el portal que falta: `place` es justo donde el juego empieza a buscar, con la misma Y del portal. `works` dice si con él se arregla (se vuelve a revisar todo con ese portal puesto) y `breaks`, a qué pares que hoy sirven les quitaría la conexión.
- **Si esa Y no cabe** en la otra dimensión, `place.y` es la más cercana que sí y `moved` es `true`: de −58 a 316 en la superficie y de 6 a 119 en el Nether. Son las alturas del mundo menos lo que ocupan el portal y la piedra base; no lo probamos en el juego.

## Lo más cercano (`nearest.mjs`)

| Función | Qué hace |
|---|---|
| `squareRing(centro, inner, outer)` | El anillo cuadrado entre dos radios, en rectángulos que no se enciman. Al terminarlo ya se vio todo lo que está a `outer` bloques o menos. |
| `nearestPatches(celdas, { reach, taken, gap })` | Junta en manchas las celdas donde hay un bioma y da la más cercana de cada mancha nueva. Una mancha más lejos que `reach` espera al siguiente anillo. |
| `compareNear(a, b)` | Por distancia; si empatan, la de más al norte y después la de más al oeste. |

Quién llena los anillos con el motor es [`ui/src/map/nearest-search.mjs`](../ui/src/map/nearest-search.mjs): hasta 20,000 bloques para estructuras y 10,000 para biomas (`SEARCH_LIMIT`). Las mazmorras, que tardan mucho más, van en anillos chicos y hasta 1,000 bloques (`SLOW_RINGS`). Los biomas se leen por celdas de 64 bloques, con 16 puntos cada una hasta 2,048 bloques y con uno más lejos, y después se afina el punto a cuadros de 4 bloques.

**Con una condición** ("Ciudad del End con barco") se ven por dentro de la más cercana a la más lejana, en tandas de 8 aldeas o de 24 de las demás, y se para en cuanto una cumple. Así la primera es de verdad la más cercana y el mapa no espera más de una tanda. Las que corregiste se ven primero, porque pueden estar más cerca de lo que dice el mapa. Las condiciones están en `WANTS` de [`ui/src/map/inside.mjs`](../ui/src/map/inside.mjs); qué tan confiable es cada una, en el [ADR 0024](decisions/0024-que-hay-adentro.md).

La altura a la que se lee cada bioma está en [`ui/src/map/biomes.mjs`](../ui/src/map/biomes.mjs): Y 256 los de la superficie, Y 0 los de cueva y Y −51 la Oscuridad profunda. El porqué y las mediciones, en el [ADR 0018](decisions/0018-lo-mas-cercano-estoy-aqui-y-portales.md).

## Dónde hacer mi base (`base-spots.mjs`)

Se piden hasta 5 cosas (estructuras, biomas y "Mar") y a cuántos bloques debe quedar cada una (250, 500 o 1,000). Da hasta 5 lugares, a 10,000 bloques o menos del punto de partida.

| Función | Qué hace |
|---|---|
| `findBaseSpots({ origin, near, reach, grid, wishes, max, done })` | Los lugares. `grid` es una cuadrícula de cuadros de 32 bloques que dice cuáles son tierra y qué biomas pedidos tienen; las estructuras llegan como puntos. |
| `distanceToBit(grid, bit)` | Por cuadro, a cuánto queda el bioma más cercano. Exacta y en tiempo lineal. |
| `keepWide(grid, bit, side)` | Quita las manchas angostas de un bioma. |
| `nearestPointFinder(puntos)` | El punto más cercano de una lista, sin compararlos todos. |

**Cómo se ordenan.** Un lugar cumple si **todo** queda a esa distancia o menos. Se toma la zona que cumple más cerca del punto de partida y, dentro de ella, el cuadro más céntrico: el que tiene más cerca la cosa que le queda más lejos. El siguiente lugar está a más del doble de esa distancia, así que no comparte ninguna aldea con el anterior. Salen del más cercano al más lejano.

**Si nada cumple todo**, salen los que menos se pasan, sumando los bloques de más de cada cosa. Una cosa que queda a más de 5 veces lo pedido ya no suma más: si no, algo que está lejísimos alejaría la base de lo demás. Lo que no hay en todo lo que se buscó se dice, y se buscan lugares para lo otro.

**Qué cuenta como mar.** Cualquier océano donde quepa un cuadrado de 160 bloques. El juego también pone bioma de océano en lagunas de 50 bloques, y ahí "Aldea junto al mar" no se cumple. Si pides "Océano" en la lista, cuenta cualquiera.

**Lo que no promete.** Tierra es "no es océano ni río": no dice si es plano ni a qué altura está (el relieve solo se dibuja, ADR 0022). Las pirámides, los templos de selva y las mansiones sin revisar dicen "Puede no existir". Lo marcado "No existe" no cuenta y lo que corregiste cuenta donde está de verdad.

**Con una condición** ("Aldea de zombis", "Iglú con sótano"; ADR 0024). Cada estructura del anillo se ve por dentro y solo cuentan las que cumplen; si no se sabe, no cuenta y se dice cuántas. La que corregiste se mira donde la predijo el motor y cuenta donde está de verdad. "Aldea" y "Aldea de zombis" se pueden pedir a la vez: son dos cosas.

**Cómo busca** ([`ui/src/map/base-search.mjs`](../ui/src/map/base-search.mjs)). Por anillos (1,000, 2,000, 3,500, 5,000, 7,500 y 10,000 bloques), en el worker, y se para al juntar 5. Un lugar solo se enseña cuando ya es definitivo: al ver más lejos se agregan otros después, nunca antes. Los biomas se leen en pedazos de 16,000 cuadros, para no estorbarle al mapa y poder cancelar. Hasta la 1.17 el motor no da los biomas cada 32 bloques: se leen cada 16.

**Detalle.** Con cuadros de 32 bloques, un lugar o un bioma pueden quedar hasta unos 30 bloques más lejos de lo pedido, y una mancha más chica que un cuadro puede no verse. Al final se afina: la base queda en tierra y cada bioma en su bloque más cercano.

**Pruebas.** `base-spots.test.mjs` la compara con revisar todos los cuadros en cuadrículas al azar, y `base-search.test.mjs`, con revisar todo el mapa en semillas fijas.

## Ruta de exploración (`route.mjs`)

`planRoute(stops, { from, back })` da el orden para visitar hasta 40 lugares (`MAX_ROUTE_STOPS`) caminando lo menos posible: `{ order, legs, distance }`. `from` es de dónde sales (sin él, empieza donde convenga) y `back` cuenta también el regreso.

- **Hasta 9 lugares** el orden es el mejor que hay: se revisan todas las combinaciones (Held-Karp).
- **Con más**, se arma uno yendo siempre al más cercano y se mejora hasta que ningún cambio lo acorta (2-opt y or-opt). Es muy bueno, pero no se promete que sea el mejor.

Las distancias son en línea recta: no cuentan montañas, mar ni cuevas. Un lugar sale de la ruta con "Ya fui" o al cambiar el estado de su estructura. La ruta se queda en este equipo, por mundo, generación, semilla y dimensión (`atlas.map.route`; [`route-memory.mjs`](../ui/src/map/route-memory.mjs)).

## Buscar una semilla

Prueba semillas al azar hasta encontrar algunas que tengan cerca del spawn lo que se pide. No está en el mapa sino en Mis mundos ([`SeedFinder.jsx`](../ui/src/screens/seeds/SeedFinder.jsx)).

| Archivo | Qué tiene |
|---|---|
| [`ui/src/map/seed-search.mjs`](../ui/src/map/seed-search.mjs) | Qué se puede pedir, las ideas, las semillas al azar y la búsqueda repartida entre los workers del mapa. |
| [`ui/src/map/seed-scan.mjs`](../ui/src/map/seed-scan.mjs) | Lo que corre en cada worker: revisa una tanda de semillas. |
| [`ui/src/map/island-scan.mjs`](../ui/src/map/island-scan.mjs) | Si el spawn queda en una isla, cuánto mide y qué está en ella. |

- **Qué se pide:** hasta 5 cosas de la superficie, con las mismas opciones que "Dónde hacer mi base", a 250, 500 o 1,000 bloques del spawn.
- **De lo rápido a lo lento.** Primero las estructuras alrededor del origen, que descartan casi todo; después el spawn, que tarda unos 2 ms por semilla, y al final los biomas, cada 64 bloques. Lo que pasa se afina y se mide desde el spawn.
- **Empezar en una isla.** Una isla es la tierra que rodea al spawn, en cuadros de 64 bloques, si termina en mar por todos lados antes de 1,536 bloques; los ríos cuentan como tierra. Alrededor, hasta 192 bloques, al menos el 85 % tiene que ser mar: si no, es un pedazo de costa. Chica es de hasta 512 bloques de largo, mediana de hasta 1,024 y grande, más. Lo que se pide tiene que estar en esa isla, menos lo del mar (naufragios, ruinas oceánicas, monumentos y océanos), que se busca alrededor. Se puede buscar la isla sola.
- **Qué tan raras son las islas**, medido el 2026-12-26 con la generación 26.60: el 1.5 % de las semillas empieza en una, y como 1 de cada 500, en una con aldea. En 89 islas, 40 tenían cámaras de desafío, 12 una aldea, 5 una ciudad antigua, 1 un puesto de saqueadores y ninguna una mansión. Antes de calcular el spawn se mira si hay mar alrededor del origen: evita el 60 % de los spawns y pierde 1 de 320 islas.
- **Las semillas van de 1 a 2,147,483,647.** Son cortas para escribirlas con un control.
- **Se para** al juntar 12 o a los 3 minutos; "Buscar más" sigue. Salen primero las que tienen todo más cerca.
- **Velocidad**, medida el 2026-12-26 con la generación 26.60, por worker: una aldea a 500 bloques, unas 220 encontradas por segundo; aldea y cerezos, 25; mansión, aldea y cerezos a 1,000, unas 3; una isla, 5; una isla con aldea, 1 cada 2 segundos; con ciudad antigua, 1 cada 8.
- **Lo que no promete.** El spawn es aproximado: en 300 semillas nunca quedó a más de 984 bloques del origen, y se buscan estructuras contando con 1,000. Las pirámides, los templos de selva y las mansiones dicen "Puede no existir".

## Chunks de slimes (`slime.mjs`)

| Función | Qué hace |
|---|---|
| `isSlimeChunk(cx, cz)` | `true` si el chunk es de slimes en Bedrock. |
| `nearestSlimeChunk({x, z}, maxRadiusChunks = 32)` | El más cercano dentro de ese cuadrado. `distance` es lo que hay que caminar hasta su borde (0 si ya estás adentro). En empate gana el de centro más cercano. `null` si no hay ninguno. |
| `SLIME_MAX_Y` | `40`: aparecen solo debajo de Y 40 (hasta Y 39). |

**Fórmula (confirmada contra el código de un buscador abierto).**

```
semilla = (cx × 0x1f1f1f1f) xor cz        en 32 bits sin signo
chunk de slimes  ⇔  MT19937(semilla).primera_salida % 10 == 0
```

- [Slime Finder PE](https://github.com/depressed-pho/slime-finder-pe) ([`lib/chunk.ts`](https://github.com/depressed-pho/slime-finder-pe/blob/master/lib/chunk.ts)) hace exactamente esto: multiplica en 32 bits, hace xor con cz, siembra un Mersenne Twister y revisa `% 10 === 0`. El comentario del archivo dice que la fórmula la descifraron @protolambda y @jocopa3.
- [rbedrock](https://rdrr.io/cran/rbedrock/man/bedrock_random_create_seed.html) (paquete de R para mundos de Bedrock) arma la misma semilla para los slimes (`x*a ^ z*b ^ salt` con `a = 0x1f1f1f1f`, `b = 1`, `salt = 0`) y pide un número de 0 a 9 que debe ser 0.
- Chunks de prueba de [`test/chunk-test.ts`](https://github.com/depressed-pho/slime-finder-pe/blob/master/test/chunk-test.ts) de Slime Finder PE, que nuestras pruebas reproducen. Con slimes: bloque (−16, 0) = chunk (−1, 0) y bloque (1744, 48) = chunk (109, 3). Sin slimes: bloque (0, 0) = chunk (0, 0) y bloque (1760, 48) = chunk (110, 3).

**El atajo de cálculo.** La primera salida del MT19937 solo necesita `mt[0]`, `mt[1]` y `mt[397]`, así que `mtFirstOutput` no arma la tabla de 624 números. Las pruebas lo comparan con un MT19937 completo escrito aparte en 10 000 chunks (−50 a 49 en cada eje) y en semillas de borde. Ese MT19937 de referencia se comprueba con los valores del estándar de C++: con la semilla 5489, la primera salida es 3499211612 y la número 10 000 es 4123659995. También se revisa que cerca de 1 de cada 10 chunks salga con slimes.

**Datos del juego** ([wiki, Slime](https://minecraft.wiki/w/Slime)):

- En Bedrock no dependen de la seed: son los mismos chunks en todos los mundos. Confirmado.
- Aparecen debajo de Y 40, sin importar la luz ni el clima. La wiki no marca diferencia entre ediciones. Confirmado.
- Más o menos 1 de cada 10 chunks. Confirmado (y coincide con `% 10`).
- En Bedrock aparecen de uno en uno, no en grupos de 4 como en Java. Informativo; la app no lo usa.

**Sin confirmar.** No comparamos contra el juego ni contra Chunkbase. Para revisarlo en el juego: el chunk (−1, 0) va de X −16 a −1 y de Z 0 a 15, y debajo de Y 40 deberían aparecer slimes aunque haya luz.

## Zonas

Una zona es un marcador con área ([ADR 0038](decisions/0038-zonas.md)). Se dibuja en el mapa con un círculo, un rectángulo o una forma libre, o se pone con una **medida del juego** de un toque. Lo que se calcula de una zona (superficie, chunks que toca, si algo queda adentro) está en [`core/zones/area.mjs`](../core/zones/area.mjs).

Las medidas están en [`ui/src/map/zone-templates.mjs`](../ui/src/map/zone-templates.mjs). Se ponen con el centro de lo dibujado o, si no hay nada, en medio del mapa; después se llevan a su lugar tocando el mapa, arrastrándolas o escribiendo X y Z. Las que van por chunks usan el chunk de ese punto. Los datos son de la Minecraft Wiki, de lo que dice de **Bedrock Edition**, leídos el 2026-12-28. Sin comparar dentro del juego.

| Medida | Qué se dibuja | De dónde sale |
|---|---|---|
| Dónde aparecen mobs: **No aparecen** | Círculo de radio 24 | [Mob spawning](https://minecraft.wiki/w/Mob_spawning): no aparecen a menos de 24 bloques de un jugador. |
| **Simulación 4** | Círculo de radio 44 | [Simulation distance](https://minecraft.wiki/w/Simulation_distance), *Spawning and despawning*: con simulación 4 aparecen entre 24 y 44 bloques, y desaparecen a más de 44. |
| **Simulación 6 o más** | Círculo de radio 128 | La misma página: entre 24 y 128 bloques, sin pasar de n − 1 chunks. Con simulación 6 y 8 ese otro límite queda más cerca que los 128; el texto lo avisa. |
| Distancia de simulación: **4, 6, 8, 10, 12** | Los chunks activos alrededor del tuyo, en escalones | [Chunk](https://minecraft.wiki/w/Chunk), *Bedrock Edition chunk loading*: hasta n + 1 chunks sumando los pasos de lado y de frente, sin pasar de n en línea recta. |
| Chunks: **1, 3 × 3, 5 × 5** | Chunks completos | Un chunk mide 16 × 16 bloques. |
| Nivel del Faro: **1 a 4** | Rectángulo | [Beacon](https://minecraft.wiki/w/Beacon), Bedrock Edition: 20, 30, 40 y 50 bloques al sur y al este; 21, 31, 41 y 51 al norte y al oeste. |
| Aldea: **Gólems** | 17 × 17 bloques | [Village mechanics](https://minecraft.wiki/w/Village_mechanics): los gólems de hierro aparecen en 17 × 13 × 17 bloques alrededor del centro de la aldea. |
| Aldea: **Aldea nueva** | 32 bloques a cada lado | La misma página: lo que abarca al empezar, contado desde la almohada de la primera cama. |
| Conducto: **Mínimo** y **Completo** | Círculos de radio 32 y 96 | [Conduit](https://minecraft.wiki/w/Conduit): 32 bloques con un marco de 16, y 96 con uno de 42. |
| Portal: **Búsqueda** | 128 bloques a cada lado | Lo mismo que usa el [atajo por el Nether](#atajo-por-el-nether-nethermjs) (`PORTAL_SEARCH_RADIUS`). |

- **Todo es a lo ancho.** Una zona no tiene altura: lo que en el juego es una esfera o una caja se dibuja como se ve desde arriba.
- **Las esquinas van sobre las líneas entre bloques.** «50 bloques al este» de un bloque termina 51 líneas después de su orilla oeste.
- **La orilla de la simulación va en escalones**, chunk por chunk: 28 esquinas con 4, 44 con 6, 60 con 8, 76 con 10 y 92 con 12. Por eso una zona puede tener hasta 96. Abarca justo los chunks activos: 57, 109, 177, 261 y 361.
- **Una medida solo se mueve.** No tiene esquinas para arrastrar: «Cambiarle la forma a mano» la convierte en una zona normal. Al abrir con «Cambiar forma» una guardada, se reconoce si mide lo mismo y conserva el nombre sugerido; la simulación, también con otro nombre.
- Sin una fuente que se pueda citar, no se agrega una medida.

## En el mapa

Las herramientas están en el mapa: todas en el botón de la llave y algunas también con clic derecho en un punto. Cómo se ven y se usan: [`design/README.md`](design/README.md#herramientas-en-el-mapa).

| Archivo | Qué tiene |
|---|---|
| [`ui/src/map/map-tools.mjs`](../ui/src/map/map-tools.mjs) | Las herramientas del mapa (`MAP_TOOLS`): en qué dimensión sirven, los puntos que piden, lo que agregan al menú del punto y cómo cambia la herramienta abierta con cada clic. |
| [`ui/src/map/nether-tool.mjs`](../ui/src/map/nether-tool.mjs) | `planShortcut` (el mismo portal, arriba), los portales para guardar, el texto para copiar y lo que se dibuja en la superficie y en el Nether. |
| [`ui/src/map/tool-views.mjs`](../ui/src/map/tool-views.mjs) | Lo que cada herramienta calcula, dibuja, resume y muestra en el mapa, con la misma forma para todas (`TOOL_VIEWS`). |
| [`ui/src/map/slime-tool.mjs`](../ui/src/map/slime-tool.mjs) | `slimeResult(origen)`: el chunk de `nearestSlimeChunk`, sus bloques (de `x0` a `x1`, bordes incluidos), el bloque más cercano, la distancia redondeada y el rumbo hasta él. |
| [`ui/src/map/nearest-tool.mjs`](../ui/src/map/nearest-tool.mjs) | "Lo más cercano": qué se puede buscar, qué cuenta según tus marcas ("no existe" nunca, las que corregiste en su lugar real, las huérfanas que sí revisaste), lo que se dibuja y los textos. |
| [`ui/src/map/base-tool.mjs`](../ui/src/map/base-tool.mjs) | "Dónde hacer mi base": las ideas para empezar, qué se puede pedir, tus marcas (igual que en "Lo más cercano"), lo que se dibuja, el marcador y los textos. La búsqueda está en `base-search.mjs` y lo que corre en el worker, en `base-scan.mjs`. |
| [`ui/src/map/nearest-search.mjs`](../ui/src/map/nearest-search.mjs) y [`biome-scan.mjs`](../ui/src/map/biome-scan.mjs) | La búsqueda por anillos y lo que el worker lee de los biomas. |
| [`ui/src/map/inside.mjs`](../ui/src/map/inside.mjs) | Qué hay adentro de una estructura: lo que se dice de cada dato del motor, sus lugares y las condiciones con las que se puede buscar (`WANTS`). |
| [`ui/src/map/here-tool.mjs`](../ui/src/map/here-tool.mjs) y [`here-memory.mjs`](../ui/src/map/here-memory.mjs) | "Estoy aquí": el camino al destino, el marcador de "Morí aquí" y lo que se recuerda de cada mundo en este equipo. |
| [`core/worlds/player.mjs`](../core/worlds/player.mjs) y [`HereFromGame.jsx`](../ui/src/screens/map/HereFromGame.jsx) | Dónde te quedaste en el juego y tu cama, leídos de un mundo de esta PC ([ADR 0033](decisions/0033-leer-la-posicion-del-jugador.md)). |
| [`ui/src/map/zone-tool.mjs`](../ui/src/map/zone-tool.mjs) | "Zonas": lo que pasa con cada trazo, arrastre, tecla y medida escrita, deshacer, y el marcador que se guarda. |
| [`ui/src/map/pick-tool.mjs`](../ui/src/map/pick-tool.mjs) | "Marcar varias": cuáles van elegidas, qué hace un recuadro y qué cambia de verdad al aplicar un estado. |
| [`ui/src/map/zone-shapes.mjs`](../ui/src/map/zone-shapes.mjs) | Cuáles zonas se dibujan y con qué fuerza, dónde va su nombre y cuál se elige al tocar adentro. |
| [`ui/src/map/marker-list.mjs`](../ui/src/map/marker-list.mjs) | "Mis marcadores": la lista por dimensión, cómo se filtra y se ordena, y lo que hace falta para deshacer un cambio en varios. |
| [`ui/src/map/route-tool.mjs`](../ui/src/map/route-tool.mjs) | "Ruta de exploración": los lugares en orden, lo que falta revisar de lo que se ve y lo que se dibuja. |
| [`ui/src/map/biome-cells.mjs`](../ui/src/map/biome-cells.mjs) | El bioma de un punto y el resaltado de uno solo. |
| [`ui/src/screens/map/HereCompass.jsx`](../ui/src/screens/map/HereCompass.jsx) | La brújula de "Estoy aquí": una rosa de los vientos con el norte arriba y la aguja hacia el destino. Solo es un apoyo: el rumbo también está escrito. |
| [`ui/src/map/portals-tool.mjs`](../ui/src/map/portals-tool.mjs) | "Revisar mis portales": los renglones del panel, las líneas del mapa y el marcador del portal que falta. Distingue los que se llaman igual. |
| [`ui/src/map/tool-memory.mjs`](../ui/src/map/tool-memory.mjs) | Lo elegido en "Lo más cercano" y "Dónde hacer mi base", por mundo y dimensión, mientras la app siga abierta. |
| [`ui/src/map/tool-labels.mjs`](../ui/src/map/tool-labels.mjs) | De qué lado de su punto va cada etiqueta, para que no se encimen ni queden debajo de los botones. |
| [`ui/src/screens/map/ToolPointFields.jsx`](../ui/src/screens/map/ToolPointFields.jsx) | Los campos X y Z de cada punto. Lo escrito se lee con `parseCoordinate`: en bloques de la superficie en el atajo y los slimes, y de la dimensión que se ve en "Lo más cercano". |

**Puntos del Nether.** El atajo guarda sus dos puntos en bloques de la superficie. Si eliges un punto en la vista del Nether, el bloque del Nether `(x, z)` se toma como `(x × 8 + 4, z × 8 + 4)` de la superficie, el centro de los 8 × 8 bloques que le tocan: así `toNether` devuelve el mismo bloque del Nether, y el resultado y el dibujo no se corren. Elegir un marcador del Nether hace lo mismo.

**Desde dónde empiezan.** Si dijiste dónde estás ("Estoy aquí"), "Lo más cercano", "Dónde hacer mi base", el atajo y los slimes empiezan en "Tú", que también sale primero en sus listas de lugares. El atajo sirve igual con "Tú" en el Nether (con la conversión de arriba); "Lo más cercano" solo si estás en la dimensión que se ve, y la base y los slimes solo si estás en la superficie. La base, si no, empieza en el spawn. Los portales que se guardan no llevan "Tú" en el nombre: ese lugar cambia.

**Portales cruzados en el atajo.** `planShortcut` revisa tus portales junto con los que faltan por construir (`auditPortals`) y avisa cuáles quedarían cruzados. Los que ya lo estaban y no son del viaje no se mencionan. Dice "puede" porque la altura de los nuevos no se sabe.

**"Morí aquí"** sale en Herramientas y en el menú del punto (`toolMenuItems` y `pointMenuItems`), pero no es una herramienta: abre el diálogo del marcador.

Un chunk de slimes en el mapa se resalta aunque la capa "Chunks de slimes" esté apagada, y el mapa se centra en él.
