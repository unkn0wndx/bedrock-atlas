# Mesa de pociones

Eliges un efecto y te dice qué juntar, dónde buscarlo y cómo prepararlo; o marcas lo que tienes y te dice qué puedes preparar. Todo es de Minecraft Bedrock y depende de la versión del mundo.

- Datos y cuentas: [`core/guides/potions/`](../../core/guides/potions/) (puro, con pruebas). Se importa desde `index.mjs`.
- Pantalla: [`ui/src/screens/guides/potions/`](../../ui/src/screens/guides/potions/).

Revisado el 2026-12-23, con Bedrock 26.70.

## Cómo está hecho

| Archivo | Qué lleva |
|---|---|
| `effects.mjs` | Los 20 efectos: nombre, para qué sirve, versión, variantes que existen (normal, larga, fuerte) y cuánto duran. |
| `recipes.mjs` | Las recetas como un grafo: `[base, ingrediente, lo que sale]`. `routesTo(poción, versión)` busca los caminos desde una botella de agua. |
| `ingredients.mjs` | De dónde sale cada ingrediente, cómo se arma y en qué lugar del mapa buscarlo. |
| `plan.mjs` | `potionNeeds(...)`: pasos, tandas, cantidades y la lista completa, sacadas del grafo. |
| `reverse.mjs` | `whatCanIBrew(ingredientes, versión)`: lo que ya se puede y a qué le falta una sola cosa. Usa el mismo grafo. |
| `memory.mjs` | Lo que se recuerda en cada mundo. Lo que tienes se anota con cantidad: palomear 1 no da por buena una lista que pide 9. |

Desde otra guía:

```js
potionInfo('slowness');  // { id, label, potion, use, since, experiment, strengths }
potionNeeds({ effect: 'slowness', strength: 'long', form: 'splash', bottles: 6, version: '1.21.132' });
// strength: 'normal' | 'long' | 'strong'   form: 'drink' | 'splash' | 'lingering'
// null si no existe o si no está en esa versión; `experiment: true` si pide el experimento
```

Se abre con un efecto elegido con `params: { effect }`; puede traer también `strength`, `form` y `bottles`.

**Las cuentas.** El puesto hace 3 botellas por tanda y cada paso gasta 1 ingrediente, haya 1 botella o 3. Un polvo de Blaze da 20 preparaciones. Cada aliento de dragón pide una botella vacía más. Si un efecto se puede de varias formas igual de cortas (Lentitud y Daño), se ofrecen todas; las que piden lo mismo y algo más no salen.

## De dónde sale cada dato

**Recetas (confirmado).** Los archivos `brew_*.json` que publica Mojang en [bedrock-samples](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/recipes), en la 26.70. Son 74: están todas menos la de la poción mundana larga, que no se consigue en Supervivencia. Se comparó la lista completa y se abrieron una por una las del ojo de araña fermentado, las de forma y las de Congelamiento. Con eso se resuelven dos dudas de la wiki:

- En Bedrock la Fuerza sí se vuelve Debilidad con ojo fermentado (la larga da la larga; la Fuerza II da la normal).
- El ojo fermentado también da Debilidad con una poción rara, mundana o gruesa. Con agua sola sale más barato, así que es la que se ofrece.

Lo que se arma en la mesa de trabajo (polvo de Blaze, botellas, sandía resplandeciente, zanahoria de oro, ojo fermentado, bloque de slime, caparazón, puesto) sale de la misma carpeta.

**Puesto y caldero.** El ingrediente arriba, tres botellas por tanda, y que en el caldero se ponen pociones y se mojan flechas: lo dice la ayuda del juego (`howtoplay.brewingStand` y `howtoplay.cauldron` en [`es_MX.lang`](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/texts/es_MX.lang)). Los 20 usos por polvo y los 20 segundos: [wiki, Brewing Stand](https://minecraft.wiki/w/Brewing_Stand). Las 3 pociones por caldero y las 64 flechas: [Cauldron](https://minecraft.wiki/w/Cauldron) y [Tipped Arrow](https://minecraft.wiki/w/Tipped_Arrow).

**Duraciones.** [Potion](https://minecraft.wiki/w/Potion), [Poison](https://minecraft.wiki/w/Poison), [Regeneration](https://minecraft.wiki/w/Regeneration), [Slowness](https://minecraft.wiki/w/Slowness), [Weakness](https://minecraft.wiki/w/Weakness), [Slow Falling](https://minecraft.wiki/w/Slow_Falling), [Speed](https://minecraft.wiki/w/Speed) y [Resistance](https://minecraft.wiki/w/Resistance).

- Veneno y Regeneración largas duran 2:00 en Bedrock (1:30 en Java).
- La persistente da la cuarta parte y la flecha la octava.
- La arrojadiza dura lo mismo que la tomable desde la 1.21; antes, tres cuartas partes ([Splash Potion, historia](https://minecraft.wiki/w/Splash_Potion)).

**Versiones** (historia de [Potion](https://minecraft.wiki/w/Potion) y [Brewing](https://minecraft.wiki/w/Brewing)): Maestro tortuga 1.5, Caída lenta 1.6, Lentitud IV 1.16, Vendaval, Tejedura, Exudación e Infestación 1.21. Congelamiento salió con el experimento "Drop 4 of 2026" en la [26.60](https://minecraft.wiki/w/Bedrock_Edition_Preview_26.60.29) y sin él en la [26.70](https://minecraft.wiki/w/Bedrock_Edition_26.70). La larga no se podía preparar hasta la 26.70 (error MCPE-243361, corregido en la [26.70.21](https://minecraft.wiki/w/Bedrock_Edition_Preview_26.70.21)).

**De dónde sale cada ingrediente.** Los biomas de conejos, slimes, Ghast, cubos de magma, tortugas, peces globo y zombis de escarcha, de las reglas de aparición de [bedrock-samples](https://github.com/Mojang/bedrock-samples/tree/main/behavior_pack/spawn_rules). Lo demás, de la página de cada uno en la wiki: [Nether Wart](https://minecraft.wiki/w/Nether_Wart), [Blaze](https://minecraft.wiki/w/Blaze), [Breeze Rod](https://minecraft.wiki/w/Breeze_Rod), [Rabbit's Foot](https://minecraft.wiki/w/Rabbit%27s_Foot), [Ghast Tear](https://minecraft.wiki/w/Ghast_Tear), [Magma Cream](https://minecraft.wiki/w/Magma_Cream), [Pufferfish](https://minecraft.wiki/w/Pufferfish_(item)), [Turtle Scute](https://minecraft.wiki/w/Turtle_Scute), [Turtle](https://minecraft.wiki/w/Turtle), [Phantom](https://minecraft.wiki/w/Phantom), [Cobweb](https://minecraft.wiki/w/Cobweb), [Melon](https://minecraft.wiki/w/Melon), [Carrot](https://minecraft.wiki/w/Carrot), [Sugar Cane](https://minecraft.wiki/w/Sugar_Cane), [Spider Eye](https://minecraft.wiki/w/Spider_Eye), [Brown Mushroom](https://minecraft.wiki/w/Brown_Mushroom), [Gunpowder](https://minecraft.wiki/w/Gunpowder), [Glowstone Dust](https://minecraft.wiki/w/Glowstone_Dust), [Dragon's Breath](https://minecraft.wiki/w/Dragon%27s_Breath), [Ice Ball](https://minecraft.wiki/w/Ice_Ball). En Bedrock la telaraña solo se recoge con tijeras: la espada con Toque sedoso no sirve.

**Zanahorias.** Solo salen en huertos de aldeas de llanura (3 de cada 10 cultivos) y de nieve (1 de cada 10): [Village](https://minecraft.wiki/w/Village#Farm_crops).

**A quién no le hacen nada.** Congelamiento: no-muertos, osos polares y gólems de nieve (`minecraft:freezing_immune` en los archivos de Mojang). Veneno: no-muertos y arañas ([Poison](https://minecraft.wiki/w/Poison)).

**Nombres.** Los del juego en `es_MX.lang`. Por eso dice "Poción rara" (no "burda"), "Poción gruesa", "Puesto de destilado", "Vara de vorágine", "Vendaval", "Tejedura" o "Exudación". El juego mezcla "arrojadiza" y "de salpicadura" para lo mismo; aquí siempre es "arrojadiza".

## Sin confirmar

- **Cuánto dura Congelamiento larga en Bedrock.** La [wiki](https://minecraft.wiki/w/Freezing) dice 1:30 sin separar ediciones, y las otras dos pociones de 0:45 duran distinto en Bedrock. La pantalla lo avisa.
- Lentitud IV: una página de la wiki dice 0:20 y otra 0:22 en Bedrock. Se usa 0:20.
- Si en Bedrock se recupera la botella del aliento de dragón al usarlo. La lista la cuenta como gastada.
- Si la persistente ya daba la cuarta parte antes de la 1.21. No aparece ningún cambio.
- Las probabilidades ("1 de cada 10", "la mitad") son las de la wiki sin Saqueo, y van como aproximadas.
- "Adoquín", "vidrio" y "pasto marino" no se pudieron revisar en `es_MX.lang`.
- Las notas de la 26.70 y la 26.60 en minecraft.net no respondieron; lo de esas versiones sale de la wiki y de los archivos de Mojang.

## Fuera de la guía

La poción de deterioro (solo sale en calderos de cabañas de bruja, no se prepara) y las medicinas de Education (antídoto, elixir, tónico y gotas), que piden prender esas funciones.

## Cuando salga otra versión

1. Compara los `brew_*.json` de bedrock-samples con `RECIPES` y agrega lo nuevo. La prueba cuenta las recetas: ajusta el número solo después de revisar cuál cambió.
2. Un efecto nuevo va en `EFFECTS` con su `since` (y `experiment`, si primero salió así) y las variantes que existan. Redstone y piedra luminosa salen solas de las variantes.
3. Un ingrediente nuevo va en `INGREDIENTS`, con lugares que existan en `structure-types.mjs` o `biomes.mjs`, y su dibujo en `icons.mjs`.
4. Corre `node --test "core/guides/potions/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`: revisa que todo se prepare desde agua, que las cantidades cuadren y que haya dibujo y lugar para todo.

Ya anunciado para la 27.0 (sin salir): la bola de hielo con agua dará una poción mundana ([Ice Ball](https://minecraft.wiki/w/Ice_Ball)). No cambia nada de esta guía.
