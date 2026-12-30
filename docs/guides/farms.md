# Granjas

Eliges qué quieres conseguir (pólvora, hierro, bolas de slime, experiencia de un generador con caída o sin ella, lo que sueltan las arañas, o caña de azúcar) y te da los materiales, los pasos, los planos capa por capa, qué tan estable es entre versiones y qué revisar si no funciona.

- Datos, planos y pasos: [`core/guides/farms/`](../../core/guides/farms/) (puro, con pruebas).
- Pantalla: [`ui/src/screens/guides/farms/`](../../ui/src/screens/guides/farms/), con las piezas de los planos en `tiles.mjs` y los íconos en `icons.mjs`.

Revisado el 2026-12-30, con Bedrock 26.70 y las notas de la 26.71. **Ninguna se armó dentro del juego**: ver «Lo que falta confirmar».

| Archivo | Qué lleva |
|---|---|
| `data.mjs` | Las siete granjas, sus materiales, dónde van, las que se dejaron fuera y las versiones donde cambia algo |
| `plans.mjs` | Los planos: una letra por bloque, y los números de su regla |
| `advice.mjs` | Los pasos, los avisos según la versión del mundo y qué revisar si no funciona |
| `plan.mjs` | Lo que se recuerda y cómo se pasa de un plano a otro |

`params` entiende `{ farm }` (`gunpowder`, `iron`, `slime`, `xp`, `drop`, `spider` o `cane`).

## Qué granjas entran

Tienen que servir en Bedrock, con una fuente reciente que lo muestre, y apoyarse en reglas que no cambian seguido. Cada una lleva una marca:

- **Muy estable:** usa reglas básicas del juego.
- **Estable, con un riesgo:** depende de un detalle que ya cambió o que podría cambiar. La pantalla dice cuál.

No se promete que una versión futura no las descomponga.

Fuera, con su razón en la pantalla: cultivos con un granjero, arañas de cueva, el hierro con un zombi, los matadores de tridentes y los slimes de pantano. Los cultivos se descompusieron tres veces: [MCPE-80084](https://mojira.dev/MCPE-80084), [MCPE-166344](https://mojira.dev/MCPE-166344) y [MCPE-237708](https://mojira.dev/MCPE-237708).

## Lo que comprueban las pruebas

`farms.test.mjs` revisa los planos contra las reglas, no solo su forma:

- Lo que se dibuja es lo que pide la lista de materiales.
- El agua corre 7 bloques: llega a donde se dibuja y se detiene antes de la tolva o del pozo.
- **Pólvora:** ningún bloque libre queda a más de uno de una trampilla, y los dos pisos quedan de 24 a 44 bloques de quien juega.
- **Slimes:** el cuarto mide 16 × 16, está a la altura correcta, queda de 24 a 44 bloques si esperas entre Y 61 y Y 79, y las cuatro antorchas llegan a todos los rincones.
- **Sin caída:** quien pega queda a menos de 16 bloques del generador, y los que caen ya salieron de la zona que cuenta.
- **Con caída:** del piso del pasillo a la losa hay 21.5 bloques, y junto a la tolva se está a menos de 16 del generador.
- **Arañas:** el agua deja secos 25 bloques y su borde son 9, y quien pega queda a menos de 16 del generador.
- **La regla:** en el pozo de hierro, el número de cada renglón es lo hondo que dice cada plano.

## De dónde salen los datos

### Pólvora

- **Cómo separa a los creepers.** Miden 1.8 de alto; el zombi, el esqueleto y la bruja, 1.9 ([archivos oficiales](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/entities)). Con botones en el techo quedan 1.875 libres (cuenta propia). Las trampillas del piso estorban a las arañas.
- **Que el techo bajo sirve en Bedrock:** notas de la [1.11.0](https://minecraft.wiki/w/Bedrock_Edition_1.11.0) y la [1.13.0](https://minecraft.wiki/w/Bedrock_Edition_1.13.0), y los reportes MCPE-237758 (26.30) y MCPE-245630 (26.71).
- **El plano:** de [este video](https://www.youtube.com/watch?v=CUDThU-RPnA), el único que da todas las medidas; parece grabado en Java. El techo de botones se ve en [este de Bedrock](https://www.youtube.com/watch?v=H0R7PfkN7kU). La lista de materiales [de otro de octubre de 2026](https://www.youtube.com/watch?v=WtO41v5NYkg) da los mismos números por piso.
- **Altura de la torre según la simulación:** [video de mayo de 2026](https://www.youtube.com/watch?v=TnMvxA5lbUg).
- **Biomas:** [`spawn_rules`](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/spawn_rules) y [`biomes`](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/biomes).

### Hierro

- **Reglas:** [Village mechanics](https://minecraft.wiki/w/Village_mechanics) y [Iron golem farming](https://minecraft.wiki/w/Tutorial:Iron_golem_farming).
- **El pozo:** un [video de Bedrock](https://www.youtube.com/watch?v=1pDUJwxortc) de septiembre de 2026, revisado cuadro por cuadro.
- **Cuánto da:** el rango de la wiki para granjas de este tipo.
- **El riesgo:** [MCPE-50441](https://mojira.dev/MCPE-50441), los aldeanos toman camas a las que no llegan. Que corregirlo descompondría la granja es deducción nuestra.
- **Tolvas en el borde de un chunk:** [MCPE-99462](https://mojira.dev/MCPE-99462), corregido en la 26.50.

### Slimes

- **Reglas:** [Slime](https://minecraft.wiki/w/Slime), [Mob spawning](https://minecraft.wiki/w/Mob_spawning) y las [notas de la 1.19.60](https://feedback.minecraft.net/hc/en-us/articles/12708273043341-Minecraft-1-19-60-Bedrock).
- **El cuarto, el gólem y las 224 bolas en 10 minutos (16 con las cuevas a oscuras):** [damun-craft](https://damun-craft.com/slime-trap-bedrock/), con la 26.71.
- **El foso con fogatas:** [kazihirablog](https://kazihirablog.com/minecraft-slime-trap/) y [bacchigames](https://bacchigames.club/mc/simpleslimefarm.html). Se eligió porque no lleva agua, magma ni lava.

### Zombis o esqueletos, sin caída

- **El diseño y los 320 esqueletos por hora:** [damun-craft](https://damun-craft.com/skeleton-spawner-trap/), con la 26.52. Los puntos son cuenta propia: 5 por esqueleto. Allá se midió con lava; a mano depende de quien pega.
- **Un cambio nuestro:** el cuarto de abajo queda del lado del generador y no del contrario. Así quien pega está a unos 14 bloques y no en el límite de 16.
- **Generadores apagados de la 1.17.30 a la 1.18.2:** [MCPE-142285](https://mojira.dev/MCPE-142285) y las [notas de la 1.18.10](https://feedback.minecraft.net/hc/en-us/articles/4422385469837-Minecraft-1-18-10-Bedrock).

### Zombis o esqueletos, con caída

- **La altura.** [MCPE-158581](https://mojira.dev/MCPE-158581), probado por un moderador de la 1.19.2 a la 1.20.62 y cerrado como «no se arreglará»: con 22 bloques el zombi y el esqueleto viven y con 23 mueren. En Java aguantan 23. [MCPE-178994](https://mojira.dev/MCPE-178994) midió 21. Aquí se usan 21.5, entre las dos medidas que los dejan con un corazón, por si algo cuenta de más.
- **De dónde a dónde se cuenta:** de la cara de arriba del piso del pasillo a la cara de arriba de la losa. Muchas guías dicen 22 o 23 porque cuentan hasta la tolva o desde el agua.
- **El plano:** un [video de Bedrock](https://www.youtube.com/watch?v=OAqaklntbYc) de octubre de 2026, con la 26.52 y zombis. Las cantidades y los largos los dice; el lugar exacto de cada bloque se leyó de sus imágenes. La tolva y el cofre los agregamos nosotros.
- **Con esqueletos:** el mismo elevador se ve en [este video](https://www.youtube.com/watch?v=nXZ8I9WlseI) (1.21) y en [este en español](https://www.youtube.com/watch?v=0ltP2-Xitlc) (26.0). No encontramos nada que muestre que en Bedrock suban distinto.
- **45 segundos bajo el agua para volverse ahogado:** archivos oficiales del zombi, 30 y luego 15 temblando.
- **El alga no se siembra sobre arena de almas en Bedrock:** [MCPE-159882](https://mojira.dev/MCPE-159882).

### Arañas

- **Medidas:** [`spider.json`](https://github.com/Mojang/bedrock-samples/blob/main/behavior_pack/entities/spider.json), 1.4 de ancho y 0.9 de alto. Por eso no caben en un pozo de 1 × 1.
- **El plano:** un [video de Bedrock](https://www.youtube.com/watch?v=CAm8ZvNZrWo) de octubre de 2026, que muestra las coordenadas. Hacia dónde apunta cada tolva se dedujo.
- **Que sirve:** otros diez videos muestran túneles parecidos, de 2023 a 2026, entre ellos [este](https://www.youtube.com/watch?v=9TtQsgzSZQY), con mucha gente que lo confirma en consola.
- **Por qué no con caída:** trepan las paredes de un pozo de 2 × 2 y se quedan arriba.
- **Las de cueva:** miden 0.5 de alto y pasan por el hueco. Con más losas, tolvas y fogatas apagadas se puede, pero solo se ve bien en un video.

### Caña de azúcar

- **El diseño:** un [video de Bedrock](https://www.youtube.com/watch?v=qWMkn40hxSg) de octubre de 2026, con la 26.60.
- **El lodo sobre la tolva:** [Mud](https://minecraft.wiki/w/Mud) y [Sugar cane farming](https://minecraft.wiki/w/Tutorial:Sugar_cane_farming).
- **54 minutos por bloque en Bedrock (18 en Java):** [Sugar Cane](https://minecraft.wiki/w/Sugar_Cane).

## Lo que falta confirmar

- **Nada se armó ni se midió dentro del juego.** Lo primero que conviene probar es un solo piso de la de pólvora, 10 minutos.
- **El filtro de la pólvora.** La wiki, en [Creeper farming](https://minecraft.wiki/w/Tutorial:Creeper_farming), dice que las trampillas del techo no sirven en Bedrock. Contradice las notas oficiales, los reportes recientes y los videos de arriba. Aquí se siguió a los segundos.
- **Techo de botones y muerte a mano, juntos.** Cada parte se ve en un video distinto. Las alturas exactas del tubo se dedujeron de las medidas, y la caída deja con vida según la cuenta.
- **Cuánto da la de pólvora con 2 pisos y el pozo de hierro.** Nadie lo publicó, y la pantalla lo dice.
- **El centro de la aldea** se puede mover al salir y volver a entrar: [MCPE-54183](https://mojira.dev/MCPE-54183).
- **El foso con fogatas** no se midió junto con este cuarto de slimes.
- **El generador sin caída, con zombis:** la fuente solo midió esqueletos.
- **La caída en la 26.x.** Las pruebas con números llegan a la 1.20.62. En la 26.52 se ve que mueren de un golpe.
- **El plano con caída, completo.** Las partes se ven funcionando, pero nadie mostró esta combinación exacta, y con esqueletos no hay video de la 26.70.
- **Cuánto dan la de caída y la de arañas.** Nadie las midió.
- **La de arañas se atora** con jinetes (1 de cada 100 arañas trae un esqueleto) y ahogados. Nadie muestra cómo evitarlo del todo.
- **La zona donde un generador cuenta a los que tiene cerca** (16 × 10 × 16): solo la da la wiki.
- **El observador y la caña:** la wiki se contradice sobre si la ve crecer en Bedrock; en el video sí funciona.

## Agregar una granja

1. Agrégala a `FARMS()` y a `FarmId` en `data.mjs`, con su fuente aquí.
2. Dibuja sus planos en `plans.mjs`. Si hace falta una pieza nueva, va en `PIECES` y su dibujo, en `tiles.mjs`.
3. Escribe sus pasos y fallas en `advice.mjs`, y sus íconos en `icons.mjs`.
4. Agrega a `farms.test.mjs` las reglas que tiene que cumplir su plano.

## Cuando salga una versión nueva

Busca en las notas: creeper, golem, slime, spider, spawner, fall damage, bubble column, kelp, villager, bed, hopper, trapdoor, observer, sugar cane y mob spawning. Si algo cambia, actualiza `since`, los avisos de `versionWarnings` y `FARM_MILESTONES`.
