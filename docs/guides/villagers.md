# Aldeanos

Qué oficio vende lo que buscas, quién te compra lo que te sobra, los 13 oficios y cómo tener al aldeano que quieres. Todo es de Minecraft Bedrock y depende de la versión del mundo.

- Datos y búsquedas: [`core/guides/villagers/`](../../core/guides/villagers/) (puro, con pruebas).
- Pantalla: [`ui/src/screens/guides/villagers/`](../../ui/src/screens/guides/villagers/).

Revisado el 2026-12-23, con Bedrock 26.70.

## Cómo está hecho

| Archivo | Qué lleva |
|---|---|
| `trades.mjs` | La única tabla de intercambios: oficio, nivel, qué das, qué recibes, a cuántos les toca y desde o hasta qué versión. |
| `items.mjs` | El nombre y el ícono de cada objeto. |
| `jobs.mjs` | Los oficios: bloque con su receta, ropa y los cinco niveles. |
| `search.mjs` | Las dos búsquedas y los intercambios por nivel. Todo sale de la tabla. |
| `text.mjs` | Cómo se dice un intercambio: precio, niveles, a cuántos les toca. |
| `how-to.mjs` | Los pasos, lo que hace falta, los descuentos y el experimento. |
| `memory.mjs` | Lo que se recuerda en cada mundo y con qué se abre la guía. |

Desde otra guía, `params` entiende:

- `{ want }`: el id de un objeto de `ITEMS` o de una meta de `GOALS` (`enchanted_book`, `ender_pearl`, `emerald`, `diamond_armor`…). Abre "¿Qué buscas?".
- `{ job }`: el oficio en inglés (`librarian`, `cartographer`, `armorer`…) o `wandering_trader`. Abre "Por oficio".

Lo que no conoce no lo toma en cuenta.

## De dónde sale cada dato

**Intercambios (confirmado).** Los archivos que publica Mojang en [bedrock-samples, `economy_trades`](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/trading/economy_trades), uno por oficio. Se comparó toda la tabla con los de 32 versiones, de la 1.19.30 a la 26.70 (nivel, cantidades, precio, opciones que se sortean y tipo de aldeano): sin diferencias. Hay dos excepciones: del comerciante errante solo está lo que aporta, no todo lo que ofrece, y del cartógrafo desde la 1.21.70 no se dice a cuántos les toca cada mapa ni el marco, porque depende de dónde es: la pantalla dice "Puede venderlo" y "No les toca a todos". La [wiki, Trading](https://minecraft.wiki/w/Trading) sirvió para entenderlos; si no coinciden, manda el archivo.

- Los precios son los de base. Suben con la demanda y bajan con los descuentos.
- Lo que ya viene encantado cuesta el precio de base más 5 a 19 esmeraldas, así que va como rango.
- Los libros van de 5 a 64: dependen del encantamiento y su nivel, y los de tesoro (Reparación) cuestan el doble ([Trading](https://minecraft.wiki/w/Trading)).

**Qué cambió por versión** (comparando los archivos de cada una):

| Versión | Cambio |
|---|---|
| 1.11 | Llegan los oficios con bloque de trabajo ([Villager, historia](https://minecraft.wiki/w/Villager)). Antes la guía no aplica y lo dice. |
| 1.18.30 | Últimos ajustes de precios ([Trading, historia](https://minecraft.wiki/w/Trading)). Entre la 1.11 y esta, la pantalla avisa que algunos eran otros. |
| 1.21 | El cartógrafo vende el mapa de cámaras de desafío. |
| 1.21.70 | Cartógrafo y comerciante errante nuevos: mapas según dónde es el aldeano, y el errante también compra. |
| 26.10 | El bibliotecario Maestro vende velas en lugar de la etiqueta de nombre, que pasa al comerciante errante por 1 esmeralda. |

**Bloques de trabajo.** Las recetas, de [bedrock-samples, `recipes`](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/recipes).

**Nombres.** Los del juego, de [`es_MX.lang`](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/texts/es_MX.lang). La poción se dice "arrojadiza", como en la guía de pociones; el juego a esa le dice "de salpicadura", y la guía lo aclara. La ropa está descrita con palabras propias.

**Cómo tener al aldeano.** [Villager](https://minecraft.wiki/w/Villager), [Village mechanics](https://minecraft.wiki/w/Village/Mechanics) y los datos de [`villager_v2.json`](https://github.com/Mojang/bedrock-samples/blob/main/behavior_pack/entities/villager_v2.json): el bloque a 16 bloques o menos y casi a su altura (4 arriba o abajo), una cama para tomar oficio y reponer, hasta 2 reposiciones al día, y la experiencia de cada nivel (10, 70, 150 y 250).

**Curar a un aldeano zombi.** [Zombie Villager](https://minecraft.wiki/w/Zombie_Villager) y [`zombie_villager_v2.json`](https://github.com/Mojang/bedrock-samples/blob/main/behavior_pack/entities/zombie_villager_v2.json). Desde la 1.20.40 tarda de 3 a 5 minutos; antes, 100 segundos. Desde la 1.20.30 solo cuenta la primera cura. Lo del sótano del iglú, de [Igloo](https://minecraft.wiki/w/Igloo).

**Héroe de la aldea.** [Hero of the Village](https://minecraft.wiki/w/Hero_of_the_Village): 40 minutos y 30 % menos. En Bedrock no hay regalos.

**Comerciante errante.** [Wandering Trader](https://minecraft.wiki/w/Wandering_Trader) y su archivo de intercambios.

**Datos sueltos.** Lana por oveja ([Sheep](https://minecraft.wiki/w/Sheep)), bolas de arcilla por bloque ([Clay](https://minecraft.wiki/w/Clay)), caparazones de un conducto ([Conduit](https://minecraft.wiki/w/Conduit)), con qué se crían los ajolotes ([Axolotl](https://minecraft.wiki/w/Axolotl)), zanahoria de oro ([Golden Carrot](https://minecraft.wiki/w/Golden_Carrot)) y el tallo de la calabaza ([Pumpkin](https://minecraft.wiki/w/Pumpkin)).

## El experimento de los intercambios

"Reequilibrio de intercambios de los aldeanos" sigue siendo un experimento en la 26.70: el interruptor está en los textos del juego de esa versión y la wiki lo tiene como vigente ([Experiments](https://minecraft.wiki/w/Experiments), [Villager Trade Rebalance](https://minecraft.wiki/w/Villager_Trade_Rebalance)). Por eso no está en la tabla: sale aparte, plegado, y solo donde cambia algo.

- Bibliotecario y comerciante errante entraron en la 1.20.30; cartógrafo y armero, en la 1.20.40.
- El cartógrafo y el comerciante errante salieron de él en la 1.21.70: desde ahí son así para todos.
- Qué libro vende cada lugar sale de la wiki. Mojang no publica aparte los intercambios del experimento (revisado en la 1.20.40 y la 26.70).

## Sin confirmar

- Los precios exactos entre la 1.11 y la 1.18.30: no hay archivos oficiales de esas versiones. La pantalla lo avisa.
- Si pegarle a un aldeano sube los precios en Bedrock: la wiki se contradice. No se menciona.
- Las cantidades del experimento antes de la 1.21.70. Se dice qué cambia, sin números.
- Las notas oficiales de la 26.10 no se pudieron abrir. El cambio de las velas y la etiqueta sale de comparar los archivos de la 26.0 y la 26.10.

## Cuando salga otra versión

1. Compara los `economy_trades/*.json` de la etiqueta nueva con los de la anterior. En cada archivo, `tiers` son los niveles, `groups` los espacios, `num_to_select` cuántas opciones se sortean, y `quantity` con `min` y `max` es un rango.
2. Lo que cambió va en `trades.mjs`: al renglón viejo ponle `until` y agrega el nuevo con `since`.
3. Si hay un objeto nuevo, ponle nombre e ícono en `items.mjs` (el nombre, de `es_MX.lang`) y su dibujo en `icons.mjs` de la pantalla. Las pruebas avisan si falta.
4. Si el cambio se nota, agrega la versión a `MILESTONES` en `search.mjs` y a la tabla de arriba.
5. Si el experimento pasa al juego normal, pasa sus cambios a la tabla con `since` y ponle tope a `experimentNote`.
