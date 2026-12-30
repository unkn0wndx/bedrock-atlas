# Caballos

Eliges cómo son dos caballos y ves cómo puede salir su cría, o eliges la cría que buscas y te dice cuántas hacen falta. En otra pestaña anotas los corazones, la velocidad y el salto que mediste, y te dice qué tan buenos son y qué esperar de la cría. Las otras dos explican cómo domarlos y cuidarlos, y en qué son distintos el burro, la mula, el caballo esqueleto y el caballo zombi.

- Datos y cuentas: [`core/guides/horses/`](../../core/guides/horses/) (puro, con pruebas).
- Pantalla: [`ui/src/screens/guides/horses/`](../../ui/src/screens/guides/horses/), con los dibujos en `icons.mjs`.

Revisado el 2026-12-30, con Bedrock 26.70.

| Archivo | Qué lleva |
|---|---|
| `data.mjs` | Colores, manchas, rangos, comida, armaduras, parientes y las versiones donde cambia algo |
| `plan.mjs` | Cómo sale la cría, cuántas hacen falta, qué tan bueno es un caballo por lo que mediste, y lo que se recuerda |
| `advice.mjs` | Los pasos para domar y criar, cómo medir y lo que hay que saber de cada pariente |

`params` entiende `{ view }` (`cross`, `stats`, `care` o `kin`), `{ color }` (el de la cría que se busca) y `{ kin }` (`donkey`, `mule`, `skeleton` o `zombie`).

## Las cuentas

**Color y manchas.** Se sortean aparte. El color sale al azar 11.1 % de las veces y las manchas, 20 %; si no, la cría copia a uno de sus padres, mitad y mitad. Al azar puede volver a tocar el de un padre. Los colores no se mezclan. Antes de la 1.19.70 siempre copiaba.

**Cuántas crías.** Para tener la mitad de probabilidad o 9 de cada 10: `log(1 − seguridad) ÷ log(1 − probabilidad)`, hacia arriba.

**De lo que se mide a lo que guarda el juego.**

| Se mide | Se guarda | Cuenta |
|---|---|---|
| Corazones | Vida, de 15 a 30 | Corazones × 2 |
| Segundos en 100 bloques | Velocidad, de 0.1125 a 0.3375 | 100 ÷ segundos ÷ 43.17 |
| Bloques que salta | Fuerza, de 0.4 a 1 | Tic por tic: sube `v`, y luego `v = (v − 0.08) × 0.98` |

Qué tan bueno es va de 0 (el peor posible) a 1 (el mejor), según en qué parte del rango cae.

**Qué esperar de la cría.** El promedio de los padres, más o menos la mitad de `diferencia entre ellos + 30 % del rango`, repartido como el promedio de tres números al azar. Lo que se pasa del máximo se le resta. Es la cuenta que se conoce de Java (la pantalla lo dice) y solo se usa desde la 1.19.70.

## De dónde salen los datos

- **Colores, manchas, rangos, herencia, comida, crecimiento y confianza:** [`horse.json`](https://github.com/Mojang/bedrock-samples/blob/v1.26.70.3/behavior_pack/entities/horse.json) de los archivos oficiales de Bedrock. Se compararon las 36 versiones publicadas, de la 1.19.30 a la 26.70.
- **Burro, mula, caballo esqueleto y caballo zombi:** su archivo en [la misma carpeta](https://github.com/Mojang/bedrock-samples/tree/v1.26.70.3/behavior_pack/entities) y las páginas de la wiki de [Donkey](https://minecraft.wiki/w/Donkey), [Mule](https://minecraft.wiki/w/Mule), [Skeleton Horse](https://minecraft.wiki/w/Skeleton_Horse) y [Zombie Horse](https://minecraft.wiki/w/Zombie_Horse).
- **Dónde aparecen:** [`spawn_rules`](https://github.com/Mojang/bedrock-samples/tree/v1.26.70.3/behavior_pack/spawn_rules).
- **Conversiones, cómo medir y la herencia de antes de la 1.19.70:** [Horse](https://minecraft.wiki/w/Horse) y [Tutorials/Horses](https://minecraft.wiki/w/Tutorials/Horses).
- **Cambio de la 1.19.70:** el archivo de esa versión y [sus notas](https://minecraft.wiki/w/Bedrock_Edition_1.19.70).
- **Armaduras:** [Horse Armor](https://minecraft.wiki/w/Horse_Armor). Dónde salen se busca en la [guía de botín](loot.md).
- **Un minuto entre crías:** es el valor de fábrica de Bedrock según su [documentación](https://learn.microsoft.com/en-us/minecraft/creator/reference/content/entityreference/examples/entitycomponents/minecraftcomponent_breedable); `horse.json` no lo cambia.

Muchas páginas dan 14.23 bloques por segundo y 5.3 o 5.5 bloques de salto como máximo. Vienen de cuentas viejas: hoy son 14.57 y 5.92.

El juego no les pone nombre a los colores: los de la app son nuestros, con las palabras que se usan para caballos en cada idioma.

## Lo que falta confirmar

- **Nada se midió dentro del juego.**
- **La cuenta exacta de Bedrock para la cría.** Sus archivos dicen que se centra en los padres, no con qué números.
- **Si la mula hereda la velocidad del caballo.** La wiki dice que sí; el reporte [MCPE-148978](https://bugs.mojang.com/browse/MCPE/issues/MCPE-148978), que no. La pantalla lo dice y explica cómo medirlo.
- **Que cada padre pese justo la mitad** al heredar color y manchas. Lo dice la wiki sin aclarar la edición.
- **El 43.17 y los 5.92 bloques.** No hay una medición publicada de Bedrock para la velocidad; para el salto, solo la de un jugador (entre 5.81 y 5.88).
- **La probabilidad de la trampa de caballos esqueleto.** Los números que hay son de Java, y por eso no se dan.

## Agregar algo

1. Una comida, en `FOODS`; una armadura, en `ARMORS`; un pariente, en `KIN`. Cada uno con su dibujo en `icons.mjs`, con el mismo id.
2. Si llega en una versión nueva, ponle `since` y agrega la versión a `HORSE_MILESTONES`.
3. Al salir una versión, compara `horse.json`, `donkey.json`, `mule.json`, `skeleton_horse.json` y `zombie_horse.json` con los de la 26.70.
4. Corre `node --test "core/guides/horses/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`.
