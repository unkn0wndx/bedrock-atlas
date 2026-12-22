# Diseño

El prototipo vive en un lienzo de diseño (privado del dueño del repo). Aquí está la copia de cada pantalla, para que cualquiera pueda construir la app sin abrir el lienzo:

- [`canvas/`](canvas/): una pantalla por archivo `.dc.html` (HTML con una plantilla y un poco de lógica). Ábrelos como referencia de estructura, textos y comportamiento. Las imágenes apuntan a `/_blob/...` del lienzo y no cargan fuera de él: son mapas de ejemplo generados con el propio motor (seed 4242).
- [`../../ui/src/styles/tokens.css`](../../ui/src/styles/tokens.css): colores, tipografía y radios como variables CSS. Es la fuente única para la app.

| Pantalla | Archivo | Qué muestra |
|---|---|---|
| Mapa | `Main.dc.html` | Mapa de biomas, estructuras con su estado, mis marcadores, capas, panel de detalle con estado, coordenadas reales si está movida y notas |
| Mis mundos | `Mundos.dc.html` | Tarjetas de mundos con versión fijada y progreso, aviso de generación nueva, mundos encontrados en la PC |
| Herramientas | `Herramientas.dc.html` | Atajo por el Nether (dónde poner cada portal) y chunks de slimes |
| Respaldos | `Respaldos.dc.html` | Estado, carpeta, qué se guarda y qué no, historial, fotos del mapa |
| Ajustes | `Ajustes.dc.html` | Tema, opciones del mapa, respaldos, versión del motor, app |
| Agregar mundo de Xbox | `AgregarXbox.dc.html` | Nombre, seed y versión escritos a mano |
| Restaurar respaldo | `RestaurarRespaldo.dc.html` | Confirmación con lo que va a pasar |

## Estilo

- Tema oscuro por defecto, verde como acento. Tipos: **Space Grotesk** para títulos y números grandes, **Inter** para todo lo demás.
- Barra lateral fija con: Mapa, Mis mundos, Herramientas, Respaldos, Ajustes y el estado del último respaldo.
- Botones y campos de 44 px de alto como mínimo. Foco visible azul (`--info`).
- Íconos de la interfaz: trazos hechos aquí (SVG en línea). Estructuras: pixel art propio (ver abajo). Nada de emoji ni texturas del juego.

## Estados de estructura

| Llave | Texto | Cómo se ve en el mapa |
|---|---|---|
| `unchecked` | Sin revisar | Aro gris punteado |
| `found` | Encontrada | Aro azul |
| `completed` | Completada | Aro verde con insignia ✓ |
| `missing` | No existe | Aro rojo con insignia ✕; el ícono queda gris y tenue |
| `moved` | Movida | Aro ámbar con insignia →; se dibuja en la posición real y se guarda la predicha |

El color nunca es la única pista: cada estado cambia también el aro (sólido o punteado) o lleva una insignia, y el texto aparece en el panel y en la leyenda.

## Íconos de estructuras

![Hoja de referencia de los íconos](structure-icons.png)

- Cada tipo tiene un ícono en pixel art de 16×16 dibujado aquí ([`ui/src/map/pixel-icons.mjs`](../../ui/src/map/pixel-icons.mjs)). No son texturas ni sprites del juego ni de otros mapas: solo toman lo que hace reconocible a cada estructura (su silueta y su material: arenisca, prismarina, purpur, piedra negra con oro, obsidiana llorona…).
- Cada fila es un texto de 16 letras; cada letra es un color de la paleta común (`PALETTE`) y el punto es transparente. Contorno con `k` y luz desde arriba a la izquierda.
- Tamaños: nítidos en múltiplos de 16 px. En el pin del mapa van a 20 px dentro de la cara de 28 px; 32 px en el panel de detalle; 16 px en la lista de la zona.
- Como el ícono trae sus colores, el estado va en el pin: aro de color (sólido o punteado), fondo oscuro teñido de ese color e insignia en la esquina. Un halo oscuro alrededor del aro lo separa de los biomas claros (nieve, desierto).
- Son decorativos (`aria-hidden`): el nombre lo dice el texto de al lado o el `aria-label` del pin.
- Para un tipo nuevo: agrega sus 16 filas en `PIXEL_ICONS` con el nombre del motor como llave. `pixel-icons.test.mjs` revisa que todos los tipos tengan ícono, el tamaño y las letras. Mientras no tenga dibujo, sale con el genérico (bloque de piedra con "?").

## Textos

Español latinoamericano, frases cortas, en segunda persona ("tus marcadores"). Sin tecnicismos en la interfaz: "generación" en lugar de "versión del motor", "foto del mapa" en lugar de "snapshot".
