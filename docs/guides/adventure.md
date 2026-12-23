# Preparar una aventura

Eliges a dónde vas y la guía te arma la lista de lo que llevas, te dice cómo llegar (con el lugar más cercano en el mapa de tu mundo) y qué te espera. Todo es de Minecraft Bedrock, revisado el 2026-12-23.

## Qué cubre

- **En la superficie:** buscar un tesoro (naufragio y cofre enterrado), puesto de saqueadores y asalto, cámaras de desafío, monumento oceánico, mansión del bosque, ciudad antigua e invocar al Wither.
- **En el Nether:** el primer viaje, la fortaleza y el bastión.
- **En el End:** la dragona (con los ojos de Ender y la fortaleza como etapas) y la ciudad del End.

Se abre con `onOpenGuide('adventure', { trip })`, donde `trip` es el `id` de `core/guides/adventure/trips.mjs`. Sin `trip`, se elige.

## Dónde está cada cosa

| Archivo | Qué tiene |
|---|---|
| `core/guides/adventure/items.mjs` | Las cosas de las listas y qué guía abre cada una |
| `core/guides/adventure/trips.mjs` | Los destinos, con sus etapas |
| `core/guides/adventure/plan.mjs` | Arma un destino para una versión y según cuántos van |
| `core/guides/adventure/notes.mjs` | Lo palomeado; aguanta datos viejos o dañados |
| `ui/src/screens/guides/adventure/` | La pantalla y los dibujos |

## De dónde salen los datos

De la [wiki de Minecraft](https://minecraft.wiki), siempre de lo que dice de Bedrock:

- **Tesoro:** [Shipwreck](https://minecraft.wiki/w/Shipwreck), [Buried Treasure](https://minecraft.wiki/w/Buried_Treasure), [Conduit](https://minecraft.wiki/w/Conduit), [Drowned](https://minecraft.wiki/w/Drowned), [Bedrock 1.21.130](https://minecraft.wiki/w/Bedrock_Edition_1.21.130).
- **Saqueadores y asalto:** [Pillager Outpost](https://minecraft.wiki/w/Pillager_Outpost), [Raid](https://minecraft.wiki/w/Raid), [Raid captain](https://minecraft.wiki/w/Raid_captain), [Bad Omen](https://minecraft.wiki/w/Bad_Omen), [Ominous Bottle](https://minecraft.wiki/w/Ominous_Bottle), [Hero of the Village](https://minecraft.wiki/w/Hero_of_the_Village).
- **Cámaras de desafío:** [Trial Chambers](https://minecraft.wiki/w/Trial_Chambers), [Trial Spawner](https://minecraft.wiki/w/Trial_Spawner), [Vault](https://minecraft.wiki/w/Vault), [Ominous Trial Key](https://minecraft.wiki/w/Ominous_Trial_Key), [Heavy Core](https://minecraft.wiki/w/Heavy_Core), [Breeze](https://minecraft.wiki/w/Breeze), [Bedrock 1.20.60](https://minecraft.wiki/w/Bedrock_Edition_1.20.60), [Bedrock 1.21.0](https://minecraft.wiki/w/Bedrock_Edition_1.21.0).
- **Monumento oceánico:** [Ocean Monument](https://minecraft.wiki/w/Ocean_Monument), [Guardian](https://minecraft.wiki/w/Guardian), [Elder Guardian](https://minecraft.wiki/w/Elder_Guardian), [Mining Fatigue](https://minecraft.wiki/w/Mining_Fatigue), [Bedrock 26.70](https://minecraft.wiki/w/Bedrock_Edition_26.70).
- **Mansión:** [Woodland Mansion](https://minecraft.wiki/w/Woodland_Mansion), [Evoker](https://minecraft.wiki/w/Evoker), [Vindicator](https://minecraft.wiki/w/Vindicator), [Totem of Undying](https://minecraft.wiki/w/Totem_of_Undying), [Shield](https://minecraft.wiki/w/Shield).
- **Ciudad antigua:** [Ancient City](https://minecraft.wiki/w/Ancient_City), [Warden](https://minecraft.wiki/w/Warden), [Sculk Shrieker](https://minecraft.wiki/w/Sculk_Shrieker), [Sculk Sensor](https://minecraft.wiki/w/Sculk_Sensor).
- **Wither:** [Wither](https://minecraft.wiki/w/Wither), [Defeating the wither](https://minecraft.wiki/w/Tutorial:Defeating_the_wither), [Wither Skeleton](https://minecraft.wiki/w/Wither_Skeleton), [Beacon](https://minecraft.wiki/w/Beacon).
- **Nether:** [Nether portal](https://minecraft.wiki/w/Nether_portal), [Ruined Portal](https://minecraft.wiki/w/Ruined_Portal), [Nether survival](https://minecraft.wiki/w/Tutorial:Nether_survival), [Ghast](https://minecraft.wiki/w/Ghast), [Piglin](https://minecraft.wiki/w/Piglin).
- **Fortaleza y bastión:** [Nether Fortress](https://minecraft.wiki/w/Nether_Fortress), [Blaze](https://minecraft.wiki/w/Blaze), [Bastion Remnant](https://minecraft.wiki/w/Bastion_Remnant), [Netherite Upgrade](https://minecraft.wiki/w/Netherite_Upgrade), [Piglin Brute](https://minecraft.wiki/w/Piglin_Brute), [Bartering](https://minecraft.wiki/w/Bartering).
- **End:** [Eye of Ender](https://minecraft.wiki/w/Eye_of_Ender), [Stronghold](https://minecraft.wiki/w/Stronghold), [Ender Dragon](https://minecraft.wiki/w/Ender_Dragon), [End Crystal](https://minecraft.wiki/w/End_Crystal), [Defeating the ender dragon](https://minecraft.wiki/w/Tutorial:Defeating_the_ender_dragon), [Bedrock 26.40](https://minecraft.wiki/w/Bedrock_Edition_26.40).
- **Ciudad del End:** [End City](https://minecraft.wiki/w/End_City), [End Gateway](https://minecraft.wiki/w/End_Gateway), [Shulker](https://minecraft.wiki/w/Shulker), [Elytra](https://minecraft.wiki/w/Elytra).

Los nombres son los del juego en español de México, del [archivo de textos oficial](https://github.com/Mojang/bedrock-samples/blob/main/resource_pack/texts/es_MX.lang). Los de las estructuras son los que ya usa el mapa (`ui/src/map/structure-types.mjs`).

Que el cofre enterrado queda en la X y la Z que da el mapa se comprobó solo contra el motor (en Bedrock sale en el bloque 8 de su chunk), no dentro del juego.

## Lo que es criterio nuestro

- **Las cantidades.** Son una recomendación, no un dato del juego. Las manzanas de oro para el Wither (6, 12 y 16) salen de la guía de la wiki.
- **La dificultad** y qué es indispensable o solo ayuda.
- **"Vamos varios"** cambia una cantidad solo si de verdad cambia algo: lo que se comparte va una vez y las flechas se reparten.

## Lo que falta confirmar

- Nombres que no encontramos en los textos oficiales y pusimos claros: "fragmentos de eco", "armadura para nautilos", "chillador" y "la mejora de netherita". Al Warden le dejamos ese nombre; los subtítulos del juego le dicen "Guardia".
- La lava en la sala del tesoro del bastión se dedujo de los nombres de sus piezas.
- No se puso, por no poder confirmarlo en Bedrock: qué sale en cada oleada del asalto, cuánta vida recupera el Wither, a cuántos bloques alcanza la fatiga del guardián ancestral y todo lo que puede caer en un desafío siniestro.
- En la 26.70 hay un experimento que cambia cómo se usa el escudo. La guía dice cómo funciona sin él: agachándote.

## Agregar algo de una versión nueva

1. **Un destino:** agrégalo a `TRIPS` con `since` (y `experiment` si antes salió como experimento), y su dibujo a `TRIP_ICONS`.
2. **Una cosa de la lista:** agrégala a `ITEMS` y su dibujo a `ITEM_ICONS`.
3. **Algo que cambió:** deja la línea vieja con `until` justo antes del cambio (`'26.39'` si cambió en la 26.40) y pon la nueva con `since`.
4. Si lo que muestra la guía cambia en esa versión, agrégala a `TRIP_VERSIONS` (`plan.mjs`) para poder elegirla.
5. Anota aquí de dónde salió y corre `node --test "core/guides/adventure/*.test.mjs" "ui/src/screens/guides/**/*.test.mjs"`. Las pruebas revisan que cada lugar exista en el motor y en su dimensión, que no falte ningún dibujo y que cada etapa siga siendo corta.
