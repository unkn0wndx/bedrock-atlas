# 0020. Inicio, la Guía y las guías del juego

Fecha: 2026-12-23. Estado: aceptada.

## Contexto

La app ya tenía muchas funciones, pero había que conocerlas para encontrarlas: están repartidas entre el menú de herramientas, los filtros, el panel de una estructura, el menú de un punto y Ajustes. Quien muere en el juego no piensa "Estoy aquí", piensa "me morí". Y al jugar hacen falta respuestas que no son de la app, como qué lleva una poción o a qué altura hay diamante.

Lo que no se podía romper:

- Una ayuda que se queda vieja es peor que no tener. Tiene que ser difícil cambiar algo y olvidar explicarlo.
- `core/` no sabe de pantallas ni de plataformas (AGENTS.md, regla 1).
- En el teléfono no hay respaldos en carpeta, archivos ni mundos de la PC: ahí la ayuda no puede mandar a un botón que no existe.
- La app no ve el juego. No sabe qué hiciste; solo lo que anotaste.

## Decisión

### Una sola lista

- **Cada función tiene una ficha en `core/guide/features.mjs`**: qué hace, pasos, cuándo sirve, palabras y situaciones con las que se busca, y a dónde lleva "Probar". De esa lista salen la Guía, el buscador y la barra de Inicio. Con los textos en cada pantalla habría tres versiones de lo mismo.
- **"Probar" abre justo eso** con la misma navegación de siempre: `intent` para lo que hace el mapa y `spot` para señalar un botón de otra pantalla. Regresa a la ficha.
- **Las guías del juego van en la misma lista**, con su propia categoría. Su registro (`core/guides/registry.mjs`) va aparte porque cada una tiene su propia pantalla y sus datos por versión.

### La portada de la Guía

Cambió el 2026-12-23. Antes eran 61 espacios iguales con un nombre corto, en diez categorías: para saber qué hacía cada uno había que abrirlo, y una guía para jugar se veía igual que un ajuste.

- **Primero lo que te pasó, luego las guías para jugar y al final la app.** Las situaciones se tocan sin escribir y abren la página que las resuelve.
- **Cinco temas en lugar de diez categorías** (`THEMES`): Encontrar y viajar, Usar el mapa, Anotar, Mundos y copias, La app. Van en pestañas, y cada cosa dice qué hace.
- **Un color por tema**, en la pestaña, el ícono y los pasos. Nunca es la única pista: el nombre siempre está escrito.
- **Al final de una ficha, la de antes y la que sigue en su tema**, en lugar de una lista de fichas parecidas elegida a mano (`related`), que había que mantener en cada una.
- **Lo que solo tiene la app de PC lo dice siempre**, no solo en el teléfono.

Se comparó con un índice fijo a un lado y la ficha al otro. Sirve para saltar rápido entre temas, pero supone que ya sabes qué buscas y en el teléfono no cabe.

### Las pruebas la mantienen viva

`ui/src/screens/guide/coverage.test.mjs` compara la lista con lo que la app tiene de verdad: herramientas (`MAP_TOOLS`), pantallas (`NAV_ITEMS`), menú de un punto (`pointMenuItems`), ajustes, capacidades y guías del juego. Falla si algo no tiene ficha, si una ficha explica algo que ya no existe, si nombra un botón que no está en la interfaz o si "Probar" no lleva a ningún lado. El mensaje dice qué falta y dónde agregarlo.

No puede saber si un paso está bien explicado ni si cambió lo que hace un botón con el mismo nombre. Para eso está la regla 11 de AGENTS.md: la ficha se cambia junto con la función.

### Inicio

- **El buscador toma el lugar de la pantalla mientras se escribe.** Junta situaciones, funciones, guías, marcadores, notas, estructuras, biomas y coordenadas. Usa lo que ya resolvía la búsqueda del mapa.
- **"Lo último que hiciste" sale de las fechas de marcas y marcadores.** No se guarda un historial: sería otra cosa que respaldar, sincronizar y borrar. Por eso de cada cosa se ve solo lo último, y lo borrado no aparece.
- **"Te falta completar" es lo que está en Encontrada**, del más cercano al más lejano, desde "Tú" o desde donde quedó el mapa.
- **Con mundos, la app sigue abriendo en el mapa.** Sin mundos, en Inicio: "Aquí va tu mundo" pide la semilla con el mismo formulario de siempre.
- **Las teclas 1 a 9 solo funcionan en Inicio** y nunca mientras se escribe o hay un diálogo abierto. En el mapa ya hay otras teclas.

### Lo anotado en las guías se queda en el equipo

Lo que palomeas en una guía del juego (ingredientes, encantamientos que ya tienes) se guarda por mundo en `localStorage` (`atlas.guides`), no en la base:

- Es una lista de pendientes del momento, no un dato del mundo como una marca o un marcador.
- En la base habría que migrar el esquema, respaldarlo y decidir cómo se une cuando dos dispositivos palomean cosas distintas (ADR 0014).
- Es lo mismo que ya se hace con "Tú" (ADR 0018) y con dónde quedó el mapa.

Los logros son la excepción (2026-12-24): van con la cuenta del juego y no con un mundo, así que se anotan una vez por dispositivo, en la misma llave. Solo los océanos de *Navega por los 7 mares* siguen por mundo, porque el logro los pide todos en uno. Ver [`docs/guides/achievements.md`](../guides/achievements.md).

## Consecuencias

- Agregar una herramienta, una pantalla o un ajuste sin su ficha hace fallar `npm test`.
- Cambiar el texto de un botón que nombra una ficha también. Es a propósito.
- Lo palomeado en la PC no se ve en el teléfono y no va en los respaldos. Si alguien lo pide, hay que pasarlo a la base.
- Las guías del juego dependen de datos que cambian con Minecraft. Cada dato dice desde qué versión vale y hay que revisarlos cuando sale una nueva.
- En el teléfono la Guía no está en la barra de abajo, donde no caben seis botones: se abre desde Inicio. (Cambió el 2026-12-28, ver abajo.)
- Con seis pantallas, en la ventana más chica la navegación va sin íconos para quedar en un renglón.

## Cambio del 2026-12-28: la Guía en la barra del teléfono

La cuenta de los seis botones estaba mal: en el teléfono no hay respaldos en carpeta, así que la barra tenía cuatro y caben cinco. Para abrirla había que saber que estaba en Inicio.

- **La Guía va entre Mis mundos y Ajustes**, y queda marcada también dentro de sus páginas. Tocarla estando en una página regresa a la portada.
- **Los nombres no se parten ni se enciman** en 320 px de ancho, en los cuatro idiomas. Con la letra grande del sistema crecen hasta 1.25 veces: más ya no cabe «Configurações» junto a los otros cuatro (`--text-scale` en `app.css`, que se mide en `components/text-scale.js`).
- **En una ventana de la PC con el tamaño de la app al 200 %** (720 px que se ven como 360) salen los seis, también Respaldos: miden justo, pero caben.
- **Atrás** desde la portada va al mapa, como en las demás pantallas. Si se abrió desde Inicio, regresa a Inicio.
- **En la barra rápida del teléfono, el espacio «Guía» pasa a ser «Mis marcadores»** (`PHONE_SLOTS`): con la Guía en la barra ese espacio sobraba, y la lista de tus lugares estaba a tres toques. En la PC siguen los mismos nueve, para no cambiar las teclas.
