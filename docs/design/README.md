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
- Iconos de trazo hechos aquí (SVG en línea), nada de emoji ni arte del juego.

## Estados de estructura

| Llave | Texto | Cómo se ve en el mapa |
|---|---|---|
| `unchecked` | Sin revisar | Borde gris punteado |
| `found` | Encontrada | Azul |
| `completed` | Completada | Verde lleno |
| `missing` | No existe | Rojo, medio transparente |
| `moved` | Movida | Ámbar; se dibuja en la posición real y se guarda la predicha |

El color nunca es la única pista: cada estado cambia también el borde o el relleno, y el texto aparece en el panel y en la leyenda.

## Textos

Español latinoamericano, frases cortas, en segunda persona ("tus marcadores"). Sin tecnicismos en la interfaz: "generación" en lugar de "versión del motor", "foto del mapa" en lugar de "snapshot".
