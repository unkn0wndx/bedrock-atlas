# 0038. Zonas: marcadores con área

Fecha: 2026-12-28. Estado: aceptada. Completa la [0006](0006-exportar-e-importar-mundos.md) (archivo de un mundo), la [0014](0014-sincronizacion-que-no-pierde-datos.md) (sincronización) y la [0037](0037-estructuras-agregadas-y-ocultas.md) (lo oculto).

## Contexto

Un marcador es un punto, y mucho de lo que alguien quiere anotar no lo es: el terreno de su base, una granja, hasta dónde llega un radio. Se guardaba un marcador en medio y lo demás iba en la nota.

## Decisión

**Una zona es un marcador con `area`**

- `null` en un marcador normal. Si no, `{ shape: 'circle', r }` o `{ shape: 'polygon', points: [[dx, dz], …] }`. Un rectángulo es un polígono de cuatro esquinas.
- Con eso, el nombre, el color, la nota, las fotos, la búsqueda, ocultar, deshacer, los respaldos, el archivo exportado y la sincronización sirven igual, sin otra tabla.
- **Las esquinas se cuentan desde el marcador.** Al mover el marcador se mueve la zona, también si lo mueve una versión de la app que no la conoce.
- **Van sobre las líneas entre bloques:** un rectángulo de 0 a 16 mide 16 bloques y es un chunk justo. Es lo mismo que hacen los límites del mapa real y de las fotos del mapa, donde el final ya no es parte.
- El marcador queda siempre adentro: en el centro o, si ahí queda afuera (una «U»), en un lugar amplio de adentro. Al cambiar una esquina no se mueve mientras siga adentro.
- Topes: radio de 10 000 bloques, 96 esquinas (la distancia de simulación más grande lleva 92) y hasta 30 000 bloques del marcador a cada una.
- Todo lo que se calcula de una zona está en `core/zones/area.mjs`: revisarla, armarla con puntos del mapa, moverle esquinas, si un punto está adentro, cuántos bloques mide y cuántos chunks toca.

**Entre versiones de la app**

- Migración 8: `marker.area`, en JSON.
- **No saber el área no es lo mismo que no tener.** En la base, NULL es "no se sabe" y `null` en JSON es "no tiene". En los archivos, si no se sabe, el campo no va.
- No se sabe cuando el marcador viene de una versión que no la conoce, cuando trae una forma que esta no entiende, y en los marcadores que ya estaban antes de la migración 8. La interfaz los muestra como marcadores normales.
- Al unir se queda el área del registro más nuevo que la sepa. Con la misma fecha, la del mismo registro que da la posición: el área se cuenta desde ahí, y mezclar dos la movería de lugar.
- Si aquí no se sabe y el archivo que se importa la trae, se toma la del archivo, aunque el marcador tenga la misma fecha. Así, quien importó un mundo antes de actualizar la app recibe las zonas al importarlo otra vez.
- Una forma que no se entiende no tira el archivo entero.
- El formato de los archivos no cambia de número.

**Marcar varias estructuras a la vez**

- `marks.setMany` hace lo mismo que `marks.set` con cada una, todas o ninguna.
- Se deshace con dos llamadas: `marks.setMany` con las marcas de antes, con todos sus campos, y `marks.clearMany` con las que no tenían.

## Alternativas que descartamos

- **Una tabla aparte para las zonas.** Habría que repetir nombre, color, nota, fotos, búsqueda, lápidas, exportación y sincronización, y juntar las dos en cada lista. Y una versión anterior no las vería.
- **Esquinas en coordenadas del mundo.** Una versión anterior que mueva el marcador dejaría la zona en el lugar de antes, lejos de él.
- **Solo círculos.** Alcanza para un radio, pero no para un terreno ni para una granja pegada a otra.
- **Una fecha propia para el área, como las fotos.** Con ella, un cambio de nombre en un dispositivo y otro del área en otro quedarían los dos. No hace falta para no perder zonas: para eso basta con distinguir "no se sabe".
- **Guardar "no tiene" en los marcadores que ya estaban.** Un teléfono que edita un marcador con la versión anterior y se actualiza antes de sincronizar diría que no tiene área, con la fecha más nueva, y borraría la que se dibujó en la PC.

## Consecuencias

- Una versión anterior muestra la zona como un marcador normal. Lo puede editar, mover y borrar: la zona no se pierde, y se mueve o se borra con él.
- Si se edita el mismo marcador en dos dispositivos sin conexión, se queda la edición más nueva entera, con su área, como ya pasaba con el nombre o la nota.
- Las esquinas son enteras: girar una zona o hacerla más grande las redondea.
- Un polígono puede cruzarse a sí mismo. Se guarda y se dibuja, pero su superficie es aproximada.
