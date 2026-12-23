# 0013. Sin pantalla Herramientas

Fecha: 2026-12-22. Estado: aceptada. Cambia una parte del ADR [0012](0012-herramientas-en-el-mapa.md).

## Contexto

Desde el ADR 0012 el atajo por el Nether y los chunks de slimes estaban en dos lugares: en el mapa y en la pantalla Herramientas. El mapa hacía lo mismo y más (dibuja la ruta, resalta el chunk, guarda los portales). La pantalla se quedó por una sola razón: era el único lugar donde se podían **escribir** las coordenadas, y en Xbox eso es lo más fácil porque se leen en la tele.

Opciones:

1. **Dejar las dos.** Dos lugares para lo mismo, y cada cambio se hace dos veces.
2. **Quitar la pantalla sin más.** En Xbox habría que crear un marcador o buscar el bloque a ojo.
3. **Pasar los campos X y Z a los paneles del mapa** y quitar la pantalla.

## Decisión

Opción 3.

- **`ToolPointFields.jsx`** pone los campos X y Z en `NetherToolPanel` y `SlimeToolPanel`. Se llenan con lo que se elige en el mapa o en la lista, y se pueden escribir o corregir. Son siempre bloques de la superficie, también en la vista del Nether.
- **Lo que está en los campos es lo que se usa.** Si no son dos enteros, la herramienta se queda sin ese punto y el resultado se quita, en lugar de dejar el anterior.
- **Se aplica al dejar de escribir** (0.4 s), con Enter o al salir del campo, para que el mapa no salte con cada número. Si lo escrito no se ve, el mapa se mueve hasta ahí.
- **Escribir no hace que la herramienta empiece a esperar un clic** (`typePoint` en `map-tools.mjs`): en el teléfono eso bajaría el panel a medio escribir.
- **En el teléfono el panel sube completo al escribir** (`MapSheet`), para que quepa con el teclado. `.map-body` usa `overflow: clip`: con `hidden`, enfocar un campo que quedó abajo de la pantalla desplazaba todo y el mapa se quedaba corrido.
- **Se quitan** `ToolsScreen.jsx`, sus dos tarjetas, "Ver en el mapa" (`tool-handoff.mjs`) y los `params` de `onNavigate`, que ya nadie usaba.

## Consecuencias

- La navegación queda con Mapa, Mis mundos, Respaldos y Ajustes (en el teléfono, sin Respaldos).
- La cuadrícula de chunks de la pantalla la reemplaza la capa "Chunks de slimes" de los filtros del mapa.
- Las herramientas ya no arrancan con tu base puesta: se elige en la lista o se toca su pin.
- `ui/src/screens/tools/` se queda con las partes que usan los paneles del mapa (campos, resultado, textos y estilos).
- La prueba de humo espera 4 pantallas en lugar de 5.
