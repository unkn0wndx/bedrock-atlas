# 0024. Qué hay adentro de cada estructura

Fecha: 2026-12-24. Estado: aceptada.

## Contexto

El mapa dice dónde hay una estructura, pero no si vale el viaje: si la ciudad del End tiene barco, si el iglú tiene sótano o de qué tipo es un bastión. Upstream ya calcula mucho de eso, aunque mezcla reglas de Bedrock con otras de Java o sin confirmar. Un dato equivocado aquí es peor que no tenerlo: manda al jugador a un viaje en vano.

## Decisión

`structureDetails(tipo, posiciones)` en `engine/index.mjs` recibe posiciones ya predichas y devuelve lo que hay en cada una, en el mismo orden. Se piden muchas en una sola llamada (`eng_structure_details` en `bridge.c`). Todo sale con nombres, nunca con ids del motor (regla 3).

Solo entra lo que usa el RNG de Bedrock y coincide con Chunkbase. La única excepción son las fortalezas del Nether, que Chunkbase no detalla: usan las reglas de Bedrock, pero nadie las ha comparado.

Devuelve `null` si no se sabe: otro tipo, otra dimensión, una posición que el motor no predice o una generación anterior a la 1.18, que no se comparó.

## Verificación

Contra las listas de búsqueda de Chunkbase, el 2026-12-24, con la semilla 4242 en 26.60 y la -899768065723880815 en 1.21.120 (generación 1.21.60). Cada búsqueda da hasta 99 resultados.

| Dato | 4242 | -899768065723880815 | Confianza |
|---|---|---|---|
| Barco de la ciudad del End | 99 de 99 | 99 de 99, y uno de más | Alta |
| Cofres del herrero de armas, por aldea | 99 de 99 | 99 de 99 | Alta |
| Edificios, en aldeas de 20 o más | 91 de 91 | 88 de 88 | Alta |
| Aldea de zombis | 34 de 34 | 28 de 28 | Alta |
| Iglú con sótano | 68 de 68 | 98 de 98 | Alta |
| Ojos en el portal, con 3 o más | 5 de 5 | 6 de 6 | Alta |
| Tipo de bastión | 49 de 49 | 97 de 97 | Alta |
| Armero y herrero de herramientas | Chunkbase no los da | | Media: salen de la misma lista de casas |
| Dónde queda el barco y cada casa | Chunkbase no lo da | | Media: mismas piezas que lo de arriba |
| Generadores de blazes | Chunkbase no los da | | Alta: 7 de 7 contra un mundo guardado de la 1.20 (2026-12-29, [ADR 0043](0043-mazmorras-en-el-mapa.md)) |
| Verrugas | Chunkbase no las da | | Sin comparar |

- **El de más** es la ciudad de -5384, 1976: el motor da barco y Chunkbase dice que no tiene. No se encontró la causa. En esa semilla fue la única diferencia entre las ciudades a menos de 5,900 bloques.
- **Bastiones**: se compararon las primeras 50 y 99 de la lista. Tres renglones (uno y dos) caen donde el motor no predice ningún bastión: no es un tipo distinto, es una diferencia de posición.
- **Ojos**: además se abrieron a mano cinco fortalezas con menos de 3 ojos. Coinciden las tres que el motor sabe; en las otras dos da `null`.
- **Portal**: en seis fortalezas, X, Y y Z de `structureY()` son las mismas que da Chunkbase.
- **Otras generaciones**: de la 1.18 a la 26.60, las estructuras que están en el mismo lugar dan el mismo contenido, salvo los ojos de las fortalezas. Solo la 1.21.60 y la 26.60 se compararon contra Chunkbase.
- Nada de esto se comparó dentro del juego.

De paso apareció que el motor predice algunas estructuras que Chunkbase no tiene (en 4242, la aldea de -3016, -3096 y el iglú de 4424, -9608; en la otra semilla, las aldeas de 4728, -888 y -1480, 5096). Es de las posiciones y ya pasaba antes.

### Detalles que costó encontrar

- **No toda casa del herrero de armas trae cofre.** `taiga_weaponsmith_2` y `savanna_weaponsmith_1` no lo tienen. Por eso cada una lleva `chest`.
- **Edificios** no cuenta granjas, corrales ni plazas, que el motor también llama "casa".
- **Ojos en `null`**: antes de la generación 26.50, si una aldea toca el chunk del portal, los ojos dependen de qué se generó primero. No se adivina. En las pruebas le pasa a 5 de 44.
- **Fortalezas sin portal**: en las generaciones 1.18 a 1.20 el motor arma algunas sin cuarto del portal (6 de 44 en las pruebas). Dan `null` completo, no `eyes: null`. No se comparó.

## En la app

- **Panel de la estructura.** Se calcula al elegirla, en el worker y después de los cuadros del mapa.
- **"Lo más cercano" con una condición.** Barco, herrero de armas con cofre, aldea de zombis, sótano, tipo de bastión y fortaleza con 3 ojos o más. Son 3 porque con menos no se comparó y con más casi no hay. Las que dan `null` no cuentan, y el panel dice cuántas fueron.
- **El velero del mapa.** Solo para el barco: es barato (0.6 ms por ciudad) y es lo que decide el viaje. Un herrero en cada aldea costaría 10 veces más por ícono y llenaría el mapa.
- **Generaciones viejas.** Antes de la 1.18 no se ofrecen condiciones. Si una guía abre una, se busca cualquiera y se avisa.
- Armeros y herreros de herramientas se muestran como lugares, sin prometer cofre.

## Lo que quedó fuera

- **Cofre secreto de los campamentos.** De 99 en Chunkbase, 11 dan otro resultado, 2 no tienen campamento del motor cerca y 46 del motor no salen allá. No es confiable.
- **Altura de los cuartos de verrugas.** No se comparó y no hace falta para llegar.
- **Lo que hay dentro de los cofres.** Upstream no lo calcula para Bedrock.

## Consecuencias

- El `.wasm` pasa de 822 a 871 KB. Pedir los detalles no hace crecer la memoria en las pruebas.
- Una aldea cuesta de 5 a 10 ms, porque hay que armarla entera; las demás, menos de 2 ms. La primera fortaleza de cada mundo puede tardar unos 25 ms, porque antes hay que ubicar las que van junto a aldeas. Las aldeas conviene pedirlas en un worker y solo las que se ven.
- La interfaz debe decir que es una predicción, mostrar `eyes: null` como "no se sabe" y separar al herrero con cofre del que no tiene.
- Al actualizar el motor, `engine/test/details.test.mjs` avisa si algo cambió, y se vuelve a comparar (`docs/engine-update.md`).
