# 0043. Mazmorras en el mapa

Fecha: 2026-12-29. Estado: aceptada. Cambia una parte de la [0037](0037-estructuras-agregadas-y-ocultas.md) y agrega una comparación a la [0024](0024-que-hay-adentro.md).

## Contexto

El mapa no mostraba las mazmorras (los cuartos con un generador de zombis, esqueletos o arañas) y Chunkbase sí. La app decía que el motor no las calcula. No era cierto: la función general de estructuras siempre da cero para ese tipo, pero el motor trae otra, `getDungeons()`, que nunca se conectó.

Una mazmorra depende de las cuevas: el juego prueba varios lugares por chunk y solo la pone donde el cuarto toca una abertura. Para saberlo hay que calcular el terreno bloque por bloque. Por eso es lenta y por eso no puede ser exacta.

## Qué tan bien sale

**Contra un mundo guardado de la 1.20** (se leyó, no se cambió), en 10 106 chunks completos con 434 generadores:

| Dato | Resultado |
|---|---|
| Marcadas que existen, en el mismo X, Y y Z | 129 de 180 (72 %) |
| De esas, con el mismo monstruo | 128 de 129 |
| Generadores del mundo que el motor encuentra | 129 de 434 (30 %) |
| Cofres en su lugar | 206 de 211 |
| Generadores de Blazes de las fortalezas del Nether | 7 de 7 |

El mundo guarda muchos chunks sueltos, así que el 72 % puede estar inflado: donde también estaban guardados los cuatro chunks de al lado fueron 23 de 48.

**Contra Chunkbase** (Bedrock 26.70, semilla 4242, zombis a menos de 512 bloques del origen): el motor da 15 y 11 caen en el mismo X y Z. Chunkbase muestra al menos 33 y a todas les dice «Possible». Las 11 son la fixture de `engine/test/dungeons.test.mjs`.

De las que faltan, 196 de 434 se descartan por no tocar ninguna abertura. Creemos que es porque el motor no calcula los túneles tallados, solo las cuevas de ruido; no se comprobó. En otras 100 el azar ya se había desviado por una anterior.

## Decisión

- **Se muestran, y se dice que son posibles.** Al tocar una, en «Lo más cercano» y en la Guía: existían unas 7 de cada 10 y faltan muchas.
- **Empiezan apagadas,** en «Minas y tesoros». Las que marcaste o agregaste se siguen viendo mientras no apagues su tipo: quien ya tenía una no la pierde de vista al actualizar.
- **Cada una lleva la cara de su monstruo** y su nombre: «Mazmorra de esqueletos». El monstruo no se guarda: la marca sigue siendo `(dungeon, x, z)`.
- **El panel dice la altura del generador y dónde están los cofres.** Es lo que hace falta para llegar.
- **Solo desde la generación 1.18 y en la superficie.** Antes las cuevas eran otras y no se comparó.
- **Se calculan por pedacitos.** Un chunk tarda entre 1.2 y 1.9 ms: una pantalla entera de lejos serían minutos. Van en cuadros de 128 bloques, del centro a las orillas y después de todo lo demás; los que ya no se ven se quitan de la cola. Solo a un bloque por pixel o más cerca; al abrir una desde un enlace, el mapa se acerca hasta ahí (`placeBpp`).
- **«Lo más cercano» las busca hasta 1,000 bloques.** «Dónde hacer mi base» y «Buscar una semilla» no las ofrecen: revisan áreas que tardarían minutos.

## Alternativas que descartamos

- **Copiar la función al puente y corregirle dos detalles** (la piedra y el agua de los acuíferos no son aire). Acertaba 136 de 173 (79 %) y encontraba 31 %. Son unas 70 líneas del motor que habría que mantener por poca ganancia.
- **Dejarlas sin mostrar por no ser exactas.** Una de cada cuatro no existe, pero ir a buscar una sin ninguna pista es peor. Para la que no está ya hay un estado: «No existe».
- **Ponerlas en «Poco confiables».** De estas existe la mayoría, y ahí nadie las encontraría. El aviso va en cada una.

## Lo que quedó fuera

- **Arañas de cueva.** Sus generadores están en las minas y el motor no calcula qué hay adentro de una mina. Chunkbase tampoco las da.
- **Encontrar las que faltan.** Haría falta calcular los túneles tallados.
- **Comparar dentro del juego** y con más de un mundo.
