# Guía de encantamientos

Eliges un objeto y lo que le quieres poner, y la guía dice qué choca con qué, en qué orden unir los libros en el yunque para gastar menos niveles y qué hay que juntar.

- Datos y cuentas: [`core/guides/enchanting/`](../../core/guides/enchanting/) (funciones puras, con pruebas).
- Pantalla: [`ui/src/screens/guides/enchanting/`](../../ui/src/screens/guides/enchanting/).
- Se abre con `{ item }`: `sword`, `axe`, `mace`, `spear`, `bow`, `crossbow`, `trident`, `pickaxe`, `shovel`, `hoe`, `fishing_rod`, `shears`, `helmet`, `chestplate`, `leggings`, `boots`, `shield`, `elytra`, `flint_and_steel`, `carrot_on_a_stick`, `warped_fungus_on_a_stick` o `brush`. Uno que no conoce se ignora.
- Lo elegido, los usos anotados y lo palomeado se guardan por mundo y por objeto (`choices.mjs`).

Revisado el 2026-12-23, con Bedrock 26.70.

## De dónde sale cada dato

| Qué | Fuente |
|---|---|
| Nombres de encantamientos, objetos y bloques | Textos del juego en español de México: [`es_MX.lang`](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/texts/es_MX.lang). Por eso Coraza, Musleras, Azadón, Toque sedoso, Protección de ráfagas, Estantería y Afiladora |
| Qué acepta cada objeto, nivel máximo y qué choca | [Enchanting](https://minecraft.wiki/w/Enchanting) y la página de cada encantamiento y objeto ([Mace](https://minecraft.wiki/w/Mace), [Spear](https://minecraft.wiki/w/Spear), [Shears](https://minecraft.wiki/w/Shears), [Brush](https://minecraft.wiki/w/Brush)…) |
| Costos del yunque, usos previos y límite | [Anvil mechanics](https://minecraft.wiki/w/Anvil_mechanics). Coincide con lo que Geyser calcula para mostrarle el costo a un jugador de Bedrock: [`AnvilInventoryUpdater.java`](https://github.com/GeyserMC/Geyser/blob/master/core/src/main/java/org/geysermc/geyser/inventory/updater/AnvilInventoryUpdater.java) |
| Libros en cofres, pesca e intercambios | Tablas del juego en [bedrock-samples](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack): `loot_tables/chests`, `loot_tables/gameplay/fishing/treasure.json`, `loot_tables/entities/piglin_barter.json` y `trading/economy_trades/librarian_trades.json` |
| Experimento de intercambios | [Villager Trade Rebalance](https://minecraft.wiki/w/Villager_Trade_Rebalance) y la historia de [Mending](https://minecraft.wiki/w/Mending). Ya no se venden los libros que solo van en ballesta, caña de pescar, tridente, maza y lanza |
| Desde cuándo se venden las maldiciones | Notas de la [1.19.40](https://minecraft.wiki/w/Bedrock_Edition_1.19.40) (MCPE-84906) |
| La mesa: estanterías, hueco y lo que gasta | [Enchanting table mechanics](https://minecraft.wiki/w/Enchanting_table_mechanics) y [Bookshelf](https://minecraft.wiki/w/Bookshelf) |
| Yunque y afiladora | [Anvil](https://minecraft.wiki/w/Anvil) y [Grindstone](https://minecraft.wiki/w/Grindstone) |

### En Bedrock no es igual que en Java

- El yunque cobra solo los **niveles que suben**, no el nivel final, y nada por los encantamientos que chocan.
- Protección de ráfagas no baja el empuje de las explosiones ([MCPE-97054](https://bugs.mojang.com/browse/MCPE-97054)).
- Empalamiento cuesta la mitad y sirve contra lo que esté en el agua o bajo la lluvia, no solo contra criaturas acuáticas.
- Las tijeras aceptan Toque sedoso. Sweeping Edge no existe.
- Los cascos, musleras y botas pueden recibir Espinas en la mesa; el hacha y la maza, los de daño.
- El hueco entre la mesa y las estanterías solo puede tener aire, alfombra o nieve, a la altura de la mesa y un bloque más arriba.

## El yunque

Unir dos cosas cuesta, en niveles:

> lo que suben los encantamientos de la izquierda (niveles × multiplicador) + cargo por usos de la izquierda + cargo por usos de la derecha

Lo que choca con algo que ya trae la izquierda no se pone ni se cobra. Si el libro trae algo más, eso sí se pone y lo que chocó se pierde; si no trae nada más, el yunque no deja unirlos.

El cargo por usos es 0, 1, 3, 7, 15, 31… (`2^usos − 1`). Lo que sale queda con los usos del que tenía más, y uno más. En supervivencia, un paso de más de 39 niveles no se puede: "¡Demasiado caro!".

`searchOrders` (`anvil.mjs`) no usa una regla a ojo: revisa todas las formas de unir los libros con programación dinámica sobre conjuntos, y para cada conjunto guarda lo más barato según los usos que lleva. Entre órdenes que cuestan lo mismo prefiere el que deja el objeto con menos usos y luego el del paso más barato. El objeto con más encantamientos a la vez son las botas, con 9 libros: unos 5 ms en una PC.

Cómo se probó:

- Contra una búsqueda que prueba todos los órdenes, uno por uno, en 160 casos de hasta 5 libros.
- Contra otra búsqueda que hace las uniones de verdad, con Ráfaga de viento II y III, otros encantamientos y usos previos.
- Con los cuatro ejemplos resueltos para Bedrock de Anvil mechanics (1, 8, 4 y 3 niveles).
- Contra los totales de Anvil mechanics y del [tutorial de los mejores encantamientos](https://minecraft.wiki/w/Tutorial:Best_enchantments_guide), en objetos con libros que Java y Bedrock cobran igual. Coinciden 8 de 10. Los otros dos: el casco con Espinas publicado cuesta 50 y hay un orden de 45; el hacha suma 29 porque un paso dice 8 donde las reglas dan 9 (el total es 30).

Lo que da por hecho: un libro por encantamiento, ya en el nivel elegido, y un objeto sin encantamientos que choquen (la pantalla lo avisa).

**Libros que se hicieron juntando iguales.** Cada unión le suma un uso al libro. La pantalla pregunta de qué nivel eran los que se juntaron, y de ahí salen los usos: un Filo V hecho desde el III lleva 2, sin importar cuántos fueron. Si nadie anota nada, se cuentan sin usos. El total no incluye lo que se gastó al armarlos.

**Ráfaga de viento.** Su libro solo se encuentra en nivel I (`bookMax`), así que para II o III hacen falta 2 o 4. Entran sueltos a la búsqueda (`copy`): como en Bedrock solo se cobra lo que sube, muchas veces conviene ponerlos por partes. La III sola en una maza nueva cuesta 13; armando antes el libro, 17.

## Sin confirmar

- **Encantamientos de tesoro en cofres.** Las tablas de la fortaleza, el templo de la selva y la mansión dicen de forma explícita que incluyen los de tesoro (Reparación, Paso helado y las maldiciones), y la de las cámaras de desafío nombra Reparación. Otras (templo del desierto, mina, mazmorra, puesto de saqueadores, ruinas oceánicas, ciudad antigua) dan libros al azar sin decirlo, y la documentación oficial no aclara qué pasa entonces. La guía solo manda a las primeras.
- **Hasta qué nivel da la mesa.** Carga rápida llega a II. Sobre Espinas III, dos páginas de la wiki se contradicen. La guía no promete niveles de la mesa: dice que se llega juntando iguales.
- **Los costos en el juego.** Salen de la wiki y del código de Geyser; no se comprobaron en una partida. [PowerNukkitX](https://github.com/PowerNukkitX/PowerNukkitX), otro programa que imita a Bedrock, no hace la misma cuenta: suma 1 por cada encantamiento que choca y cobra el doble por los libros de Densidad, Empalamiento y Paso helado.
- **Lealtad entre objetos.** Pasarla de un tridente a otro cuesta 1 por nivel según la wiki y 2 según Geyser y los datos de Java. Hoy no cambia nada porque la guía solo une libros, y con libro es 1 en todas.
- **Protección contra el fuego.** La wiki dice que también ardes menos tiempo, pero su historial solo habla de Java. La guía no lo dice.
- La fecha en que cada objeto viejo aceptó encantamientos no está: `since` solo marca lo que llegó desde la 1.16.

Fuera de la guía a propósito: las calabazas talladas, las cabezas y las brújulas (solo aceptan maldiciones; hay una línea que lo dice), los libros que sueltan los saqueadores en las invasiones y unir dos objetos encantados entre sí.

## Cuando salga otra versión

1. **Un encantamiento:** agrégalo en `ENCHANTMENTS` (`data.mjs`) con su nivel máximo, los multiplicadores de Anvil mechanics (`book` e `item`), de dónde sale el libro y `since`; ponlo en `accepts` de cada objeto y, si choca con otros, en `EXCLUSIVE`. Si su libro solo se encuentra en nivel I, `bookMax: 1`; solo puede haber uno así por objeto.
2. **Un objeto:** en `ITEMS` y en un grupo de `ITEM_GROUPS`, con al menos una combinación recomendada, y su dibujo de 16×16 en `ITEM_ICONS` (`icons.mjs`).
3. **Un lugar nuevo con libros:** en `BOOK_SOURCES` o `BOOK_CHESTS`, con el nombre del motor y `since` si llegó después.
4. Corre `node --test "core/guides/enchanting/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`: revisan que todo exista, que lo recomendado no choque y que los lugares estén en esa dimensión.

La versión aparece sola en el selector de la guía si algún dato la usa en `since`.
