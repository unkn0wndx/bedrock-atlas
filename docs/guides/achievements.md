# Logros de lugares

Los logros de Bedrock que piden encontrar un lugar: se palomean, la guía dice cuál sigue y abre "Lo más cercano" con ese lugar. No son los avances de Java, que se llaman parecido y piden otra cosa (*Adventuring Time* son todos los biomas en Java y 17 en Bedrock).

- Datos y cuentas: [`core/guides/achievements/`](../../core/guides/achievements/) (puro, con pruebas).
- Pantalla: [`ui/src/screens/guides/achievements/`](../../ui/src/screens/guides/achievements/).

Revisado el 2026-12-24, con Bedrock 26.70.

## Cómo está hecho

| Archivo | Qué lleva |
|---|---|
| `goals.mjs` | Los logros. `COLLECTIONS`: los que piden varios lugares; `SINGLES`: los que se cumplen en uno. |
| `progress.mjs` | Lo palomeado, qué sigue y qué hay en cada versión. |

Desde otra guía, `params` entiende `{ goal }`, el id de un logro: se abre ahí.

## Dónde se guarda

Un logro es de la cuenta, no de un mundo ([Achievement](https://minecraft.wiki/w/Achievement)). Por eso lo palomeado es **uno por dispositivo** y no uno por mundo, como en las demás guías: va en la misma llave (`atlas.guides`), en el espacio `DEVICE` de `core/guides/memory.mjs`, que no se borra por tener muchos mundos.

La excepción son las paradas de **Navega por los 7 mares**: ese pide los nueve océanos en un mismo mundo, así que se guardan en cada mundo. Al completar los nueve se palomea el logro en el dispositivo. La pantalla explica las dos cosas.

No se sincroniza ni va en los respaldos, igual que lo de las otras guías (ADR 0020).

## De dónde sale cada dato

- **Requisitos:** [Achievement](https://minecraft.wiki/w/Achievement) y [Tutorial:Achievement guide](https://minecraft.wiki/w/Tutorial:Achievement_guide), solo Bedrock. Mojang no publica la lista en sus archivos. Los textos son propios.
- **Biomas que cuentan** para *Adventuring Time*, y los 17 más fáciles: la guía de la wiki.
- **Dónde salen los animales:** `behavior_pack/spawn_rules` de [bedrock-samples](https://github.com/Mojang/bedrock-samples) (delfín, panda, ocelote, llama, cabra, ajolote, rana, cubo de azufre, zombi de escarcha).
- **Títulos:** en inglés, los de la wiki. *¿El End?* y *El fuego eterno* están en los textos del juego; los demás en español, portugués y francés son los de las wikis de cada idioma. Por eso la pantalla muestra también el nombre en inglés.

## Sin confirmar

- Los títulos traducidos contra el juego. *What goes around comes around* no tiene nombre en español ni en portugués en la wiki: se deja en inglés.
- Si el jardín pálido y el bosque moteado cuentan para *Adventuring Time*: la lista de la wiki no los nombra, así que no se ofrecen.
- La versión en que llegó cada logro es la de lo que pide (los pandas, las cámaras de desafío). La wiki dice que algunos logros nuevos también salen en versiones anteriores.

## Lo que no está

Los que no dependen de encontrar un lugar (fabricar, cocinar, comerciar) y los que se hacen en cualquier parte del mar o de una cueva.

## Cuando salga otra versión

1. Revisa la lista de [Achievement](https://minecraft.wiki/w/Achievement): si hay uno nuevo que pide un lugar, va en `goals.mjs` con `since`.
2. Un bioma nuevo de la Superficie va en las paradas de *Adventuring Time* si la wiki confirma que cuenta.
3. Agrega la versión a `GOAL_VERSIONS` en `AchievementsGuide.jsx`.
