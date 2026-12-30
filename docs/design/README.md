# Diseño

El prototipo vive en un lienzo de diseño (privado del dueño del repo). Aquí está la copia de cada pantalla, para que cualquiera pueda construir la app sin abrir el lienzo:

- [`canvas/`](canvas/): una pantalla por archivo `.dc.html` (HTML con una plantilla y un poco de lógica). Ábrelos como referencia de estructura, textos y comportamiento. Las imágenes apuntan a `/_blob/...` del lienzo y no cargan fuera de él: son mapas de ejemplo generados con el propio motor (seed 4242).
- [`../../ui/src/styles/tokens.css`](../../ui/src/styles/tokens.css): colores, tipografía y radios como variables CSS. Es la fuente única para la app.

| Pantalla | Archivo | Qué muestra |
|---|---|---|
| Mapa | `Main.dc.html` | Mapa de biomas, estructuras con su estado, mis marcadores, capas, panel de detalle con estado, posición real con cualquier estado y notas. Los filtros por tipo, la cuadrícula, el color e ícono de los marcadores, el menú del punto, "Medir" y las herramientas en el mapa se agregaron después (ver abajo) |
| Mis mundos | `Mundos.dc.html` | Tarjetas de mundos con versión fijada y progreso, aviso de generación nueva, mundos encontrados en la PC. La semilla con su botón de copiar, el menú "Más" (editar, exportar, borrar) y la primera vez en el teléfono se agregaron después (ADR 0016) |
| Herramientas | `Herramientas.dc.html` | Atajo por el Nether (dónde poner cada portal) y chunks de slimes. La pantalla ya no existe: todo está en el mapa (ADR 0013) |
| Respaldos | `Respaldos.dc.html` | Estado, carpeta, qué se guarda y qué no, historial, fotos del mapa |
| Ajustes | `Ajustes.dc.html` | Tema, opciones del mapa, respaldos, versión del motor, app |
| Agregar mundo | `AgregarXbox.dc.html` | Nombre, semilla y versión escritos a mano. El prototipo era para una sola consola; en la app primero se elige dónde juegas (ADR 0016) |
| Restaurar respaldo | `RestaurarRespaldo.dc.html` | Confirmación con lo que va a pasar |

## Estilo

- Tema oscuro por defecto, verde como acento. Tipos: **Space Grotesk** para títulos y números grandes, **Inter** para todo lo demás.
- Barra lateral fija con: Inicio, Mapa, Mis mundos, Respaldos, Guía, Ajustes y el estado del último respaldo. En el teléfono es una barra abajo con las mismas pantallas, también la Guía (ADR [0020](../decisions/0020-inicio-y-guia.md)); Respaldos solo sale en la PC. Con la letra grande del sistema los nombres crecen hasta un cuarto más, para que no choquen.
- Botones y campos de 44 px de alto como mínimo. Foco visible azul (`--info`).
- Íconos: todo es pixel art propio, con las formas y los colores del juego (ADR [0030](../decisions/0030-iconos-del-juego-y-que-se-ve-de-lejos.md)). Los lugares y las herramientas son objetos a color y los botones chicos, pixeles de un solo color, el del texto (`ui/src/map/ui-icons.mjs`; se usan con `Icon`). Nada de emoji ni texturas del juego.
- La marca es un bloque de pasto visto de esquina con un mapa encima (`LOGO` en `ui-icons.mjs`). De ahí sale también el ícono de la app (`npm run icon`).

## Estados de estructura

| Llave | Texto | Cómo se ve en el mapa |
|---|---|---|
| `unchecked` | Sin revisar | Filo claro y delgado, sin insignia |
| `found` | Encontrada | Filo azul con insignia ■ |
| `completed` | Completada | Filo verde con insignia ✓ |
| `missing` | No existe | Filo rojo con insignia ✕; el dibujo queda gris |
| `hidden` | Oculto | Filo gris con su insignia, translúcido; no se ve si no se prende en Filtros |

El color nunca es la única pista: todo estado revisado lleva su insignia y un filo más ancho, y el texto aparece en el panel y en la leyenda.

**Las esquinas del pin.** Cada seña tiene la suya, así ninguna tapa a otra:

| Esquina | Qué lleva |
|---|---|
| Arriba a la derecha | Su estado |
| Abajo a la derecha | Una sola: cuántas hay en ese punto; si es una, que la agregaste, que tiene barco o que está movida, en ese orden |
| Abajo a la izquierda | Una cámara, si tiene fotos |
| Arriba a la izquierda | La palomita de *Marcar varias* |

- **Movida no es un estado** (ADR [0041](../decisions/0041-movida-no-es-un-estado.md)): lleva una flecha ámbar y una línea desde donde se predijo, con el filo y la insignia del estado que tenga. En el panel y las listas se dice al lado: "Completada · Movida".
- **La cámara** (`photoBadge`, ADR [0042](../decisions/0042-fotos-en-las-estructuras.md)) es la misma en las estructuras y en mis marcadores, donde va en la esquina de abajo de su marco. De cerca mide 9 × 9 pixeles: con cuadritos de 2 px no se reconocía. En un ícono con número sale si alguna de las suyas tiene fotos.

## Íconos de estructuras

![Hoja de referencia de los íconos](structure-icons.png)

- Cada tipo es **una pieza que ya conoces del juego, vista de frente**: la cara de quien vive ahí (aldeano, saqueador, blaze, piglin), un bloque o un objeto. Dibujadas aquí ([`ui/src/map/pixel-icons.mjs`](../../ui/src/map/pixel-icons.mjs)): no son texturas ni sprites del juego ni de otros mapas.
- Van **sueltas, sin placa**. En el mapa las rodea un filo del color de su estado y un borde oscuro que las separa de los biomas claros (nieve, desierto).
- Formato (`art()` en `pixel-art.mjs`): los colores en orden y una fila de texto por renglón, donde la primera letra es el primer color y el punto es transparente. 16×16 con cuadritos de 2 px, u 8 de ancho con cuadritos de 3 px para las caras. Texturas con varios tonos cercanos y la luz desde arriba.
- Se ven nítidos cuando cada cuadrito mide un número entero de pixeles: 32 px en el mapa, los filtros, las listas y el panel. `Icon` y `PixelImage` aceptan `art` para dibujarlos a 32 px aunque su lugar en el texto mida menos.
- Todo el pin sale de una sola cuadrícula (`pinGrid` en `pin-sprites.mjs`): los botones y las listas la usan como imagen, y el lienzo y la foto del mapa la pintan. Así se ven igual en todos lados.
- Las capas que no son estructuras están en `LAYER_PIXEL_ICONS`, y los íconos de los marcadores, aparte (ver "Mis marcadores").
- Son decorativos (`aria-hidden`): el nombre lo dice el texto de al lado o el `aria-label` del pin.
- Para un tipo nuevo: agrega su dibujo en `PIXEL_ICONS` con el nombre del motor como llave, y cuántas hay en `structure-density.mjs`. `pixel-icons.test.mjs` revisa que todos los tipos tengan ícono, el tamaño y los colores. Mientras no tenga dibujo, sale con el genérico (un "?" sobre piedra).
- **Ciudad del End con barco:** una insignia clara con un velero en la esquina de abajo a la derecha (`shipBadge`). Es la única seña de lo que hay adentro que va en el mapa, porque decide si vale el viaje. No sale en las marcadas como "No existe" ni cuando hay varias en el mismo punto. El nombre del pin también lo dice: "con barco".

## Íconos sobre el mapa

- **De cerca** (hasta 2 bloques por pixel) cada estructura es un pin en su lugar. Las que caen en el mismo punto, como una fortaleza debajo de una aldea, se acomodan en fila.
- **De lejos** cada una se queda en su lugar aunque se encime con otra, como en otros mapas del juego. A más de 4 bloques por pixel los íconos miden la mitad.
- Solo las que caen casi en el mismo punto (a menos de 10 px) se ven como **una con un número** en la esquina: cuántas hay ahí. El lugar es el de una de ellas, nunca un punto intermedio. Lleva el filo de su estado si todas tienen el mismo; si no, el de sin revisar. Al pasar el cursor o llegar con el teclado, una etiqueta dice qué tiene: "Aldea (2), Naufragio y 3 más".
- **Tocar una con número acerca el mapa** hasta que sus estructuras se ven una por una. Si una herramienta espera un punto o se está midiendo, da su lugar, igual que un pin.
- **Los tipos que más hay se ocultan primero al alejarse** (`structure-density.mjs`), cuando con todo lo prendido el mapa ya no se vería: primero cámaras de desafío, ruinas oceánicas y portales; al último, templos, fortalezas y mansiones. Cuenta lo que está prendido: con solo las aldeas, se ven desde mucho más lejos. Lo que ya marcaste se ve siempre.
- La estructura elegida siempre se ve sola y en su lugar, aunque el mapa esté lejos. Los filtros se aplican antes: lo oculto no cuenta en el número.
- **Mis marcadores van siempre encima** y nunca se juntan con nada. De lejos, la estructura que quedaría detrás de uno se corre unos pixeles para que los dos se vean y se puedan tocar. Los que se taparían entre sí se abren como **abanico**: cada uno conserva la punta en su bloque y el ícono derecho. Si aun así uno queda tapado, otro clic en el mismo lugar pasa al siguiente.
- **Teclado:** todos los íconos son una sola parada de Tab. Las flechas pasan al más cercano hacia ese lado (el mapa se mueve si no se ve) y Enter lo elige o, si lleva número, acerca el mapa. El nombre de cada uno lleva sus coordenadas: "Portal en ruinas, X 136, Z -264, Sin revisar".
- Con muchos íconos a la vista se dibujan en un lienzo, con el mismo dibujo que los botones.

## Filtros del mapa

- Arriba a la izquierda del mapa va una sola pieza con dos botones: **Filtros · 14 de 18 tipos**, que abre el panel, y la **vista** que está puesta, que se cambia ahí mismo sin abrir nada. Si no caben, se corta el nombre de la vista.
- **El panel es una columna de 376 px a la izquierda y el mapa sigue vivo a su lado:** se mueve, se acerca y cambia con cada toque. El cuadro de las coordenadas y los avisos se corren a la derecha del panel. Se cierra con la X, con Esc o con Atrás en el teléfono; donde tapa más del 60 % del mapa, también tocando afuera. En el teléfono ocupa el ancho; acostado, también el lugar del botón, y las fichas de las vistas van sin dibujo.
- Va de lo que más se usa a lo que menos: las vistas guardadas, *Estructuras*, *Minas y tesoros* (son muchas: se ven solo de cerca), *Estado*, *En el mapa* (Mis marcadores, Mis estructuras, Spawn, Chunks de slimes, solo en la superficie, y Cuadrícula), *Estilo del mapa*, *Resaltar un bioma* y *Poco confiables* (con aviso; "Mostrar todas" no las prende). El título y la X se quedan arriba al deslizar.
- **Mostrar todas**, **Ocultar todas** y **Solo sin revisar** van en el renglón del título de su sección, no en uno aparte: en un teléfono de 390 × 844, al abrir se ven diez tipos. Cada tipo es un botón de 46 px con su ícono de 32 px y su nombre, en dos columnas.
- Cada botón es un interruptor (`aria-pressed`). Prendido: borde sólido de acento, fondo teñido y palomita en la esquina del ícono; las poco confiables prendidas van en ámbar. Apagado: borde punteado, texto tenue, ícono apagado y sin palomita. Así el color no es la única pista.
- Si un tipo prendido no se ve porque el mapa está muy lejos, su botón dice "Acércate para verlas" (depende de cuántas hay de ese tipo y de qué más está prendido: `structure-density.mjs`). Junto al botón Filtros aparece "Acércate para ver más estructuras".
- **Mazmorra** (`dungeon`) va en *Minas y tesoros*, apagada al inicio (ADR [0043](../decisions/0043-mazmorras-en-el-mapa.md)). Solo se ve a un bloque por pixel o más cerca, y va saliendo del centro a las orillas. Su ícono es la cara de su monstruo detrás de la reja; en los filtros, donde no es de ninguno, la jaula con fuego. Las que marcaste se ven también al inicio; al apagar el tipo en Filtros se esconden, como las demás.
- **Portal del End** (`end_gateway`) no sale en los filtros ni en la búsqueda: el motor no calcula dónde está (`UNLISTED_TYPES` en `structure-types.mjs`). Si ya hay una marca guardada de ese tipo, se sigue viendo.
- Si no hay ninguna estructura a la vista, junto al botón Filtros sale una pista. En el End, cerca del centro, dice que las ciudades están a más de 1 000 bloques.
- Lo elegido se recuerda en el equipo (`localStorage`: `atlas.map.typeChoices` y `atlas.map.layers`). Sin nada guardado, salen como su capa: minas y tesoros enterrados apagados; las poco confiables siguen el ajuste "Estructuras poco confiables" y lo que se elija en el mapa para ellas no se guarda. Un tipo nuevo del motor sale prendido.
- **Mis estructuras** muestra las que marcaste o agregaste aunque su tipo esté apagado. En la lista de la zona, el renglón de ese tipo dice "Solo las que marcaste", con el ojo apagado. Se prende sola al agregar una de un tipo apagado, en lugar de prender el tipo completo.
- **Chunks de slimes** es el mismo ajuste de Ajustes: cambiarlo en un lado lo cambia en el otro.
- **Vistas guardadas** (ADR [0040](../decisions/0040-vistas-guardadas.md)): una combinación de filtros con nombre. Guarda los tipos, los estados, las capas, el estilo del mapa y el bioma resaltado; nunca el lugar ni el acercamiento.
  - Arriba del panel, una tira de fichas que se desliza de lado: **Guardar esta vista**, **Sin vista**, las tuyas (hasta 12) y las de la app (**Lo principal**, **Todo**, **Lo que me falta**, **Botín** y **Aldeas y comercio**). Cada ficha lleva un pedacito de mapa inventado, siempre el mismo para esa vista y con los colores de la dimensión (`view-scenery.mjs`), con hasta tres pines de lo que muestra, y dice cuántos tipos son. Donde una no sirve, se apaga y lo dice: "No aplica en el End".
  - La puesta lleva borde de acento y palomita. Si después cambias algo, pasa a ámbar con un lápiz y dice "Cambió", y abajo del panel queda pegada una barra: **Actualizar** (si es tuya) o **Dejarla como estaba** (si es de la app), **Guardar como nueva** y **Sin vista**. La barra va abajo para no empujar lo que se está tocando.
  - Cada una lleva tres puntos, con fondo para que se note que son un botón. En las tuyas abren **Cambiar el nombre**, **Mover antes**, **Mover después** y **Borrar**; en las de la app, **Quitar de la lista**. Las dos se pueden deshacer, y si falta alguna de la app sale **Regresar las de la app** al final.
  - Los mismos tres puntos van en la lista que se abre junto a **Filtros**: ahí cambian la lista por las opciones de esa vista, con un regreso arriba. Esc también regresa antes de cerrar.
  - Teclado: la tira es una sola parada de Tab. Las flechas pasan de una ficha a otra y a sus tres puntos; Inicio y Fin van a las orillas.
  - Al ponerla, todo cambia de una vez: los ajustes (slimes y relieve) van en un solo guardado. Si falla, sale el mismo aviso que al cambiarlos a mano, con Reintentar.
  - Quedan en el equipo, para todos los mundos (`localStorage`: `atlas.map.filterViews`). La lógica está en `ui/src/map/filter-views.mjs`, con pruebas.

## En esta zona

- El panel de detalle dice cuántas estructuras y marcadores hay en lo que se ve, y abajo un renglón por tipo con su ícono, su nombre y cuántas hay. Tocarlo despliega sus estructuras, de la más cercana a la más lejana, con sus coordenadas, su estado y su distancia; tocar una abre su detalle. El **ojo** de la derecha oculta el tipo del mapa (el mismo filtro del panel): se queda en su lugar como "Oculto en el mapa" para poder prenderlo otra vez.
- Los marcadores van en pastillas ámbar por categoría, con el ícono de la categoría (Base 1, Granja 2). Los tipos que están muy lejos salen en "Acércate para ver" y los demás tipos ocultos en "Ocultos en el mapa", como botones chicos de 44 px que los vuelven a mostrar.
- Las distancias se miden desde **«Tú»** si dijiste dónde estás en esa dimensión; si no, desde el centro del mapa. Se dice una sola vez, arriba de la lista ("Distancias desde donde estás"), y vale también para el orden y para tus marcadores.
- La lista de una por una sigue en "Ver la lista". El filtro por estado de la leyenda también cuenta aquí ("con filtro").
- De lejos, los tipos que todavía no se calculan solo muestran las que ya marcaste, y así se dice: "15 estructuras que ya marcaste". Si no hay nada que contar, el progreso no sale (`ui/src/map/zone-text.mjs`).

## Qué hay adentro

- Va en el panel de aldeas, iglús, fortalezas, bastiones y ciudades del End, antes del estado: ayuda a decidir si vale el viaje. Primero lo que se sabe, en frases ("Tiene barco: ahí está la Elytra"), y después los lugares, cada uno con **Ver en el mapa** y **Copiar coordenadas**. Se ven tres; los demás, con "Ver más".
- Una sola línea al final dice que sale del cálculo y no de la partida. No se repite en cada dato. En la fortaleza del Nether dice "Sin comprobar".
- Lo que no se sabe se dice así, nunca como "no tiene". Con generaciones anteriores a la 1.18, en una huérfana o si marcaste "No existe", la sección no sale.

## Buscar

- El campo de arriba encuentra tres cosas: **coordenadas** ("184 -96", "184, 70, -96" o "X 184 Z -96"; Enter va a ese punto), **tipos de estructura** por su nombre ("aldea", "naufragios": las que ya se ven en el mapa, de la más cercana a la más lejana, medidas desde "Tú" o, si no estás en esa dimensión, desde el centro del mapa) y tus **marcadores y notas** de todo el mundo.
- Si el tipo está oculto, ofrece **Mostrar**; si está muy lejos o no es de esa dimensión, lo dice; lo de otra dimensión se busca allá con un botón (**Buscar en el Nether**). También encuentra estructuras **por lo que tienen adentro** ("elytra", "herrero", "bastión del tesoro"), **biomas**, el **spawn**, las **herramientas** por su nombre y los temas de las **guías del juego**. En la PC, **Ctrl+F** lleva al campo, también en Inicio. Enter abre el primer resultado; las flechas se mueven entre ellos.
- **Errores de dedo.** Si lo escrito no da nada y se parece a algo que sí ("aldeaa", "naufrajio"), sale **Quizás buscabas «aldea»** con esos resultados, después de lo que sí coincide. Se perdona una letra de más, de menos, cambiada o volteada desde 4 letras, y dos desde 8. Es igual en el mapa, en Inicio y en la Guía (`fixTypos` en `core/guides/search-text.mjs` y `ui/src/screens/guide/typo-guess.mjs`). Un nombre bien escrito nunca lo da: `typo-guess.test.mjs` lo revisa con todas las estructuras y los biomas, en los cuatro idiomas.

## Cuando algo no se guarda

- El cambio se ve al momento, pero si no se pudo guardar el mapa vuelve a lo último guardado: nunca muestra como guardado algo que no lo está. Sale un aviso rojo entre el encabezado y el mapa, con lo que falló y **Reintentar**, que no se cierra solo.
- Lo que escribiste en la nota se queda en el campo, con "Esta nota todavía no se guarda". Los campos no dejan pasar de lo que cabe (nombre 100 letras, notas 5 000) y avisan cuando falta poco.

## Ventana chica y teléfono

- **Ventana de más de 900 px:** el detalle va al lado del mapa.
- **Ventana chica (hasta 900 × 720, por ejemplo la mínima de 720 × 520) y teléfono acostado:** el mapa ocupa el ancho y abajo queda una barra con lo elegido o lo de la zona. Al tocarla, o al elegir algo, el detalle se abre a la derecha y el mapa se hace más angosto: no tapa nada. El encabezado del mapa va en uno o dos renglones.
- **Teléfono parado y ventana angosta y alta:** el detalle sube desde abajo (cerrado, a la mitad o completo). Los botones del mapa, la leyenda y los avisos suben con él, también mientras lo arrastras, y quedan justo arriba. Si ahí ya no cabe la columna de botones (mapa de 520 px o menos de alto), va en una fila sobre la leyenda.
- La **manija es el título del panel**: el ícono y el nombre de lo elegido, su estado (cerrado) o dónde está (abierto), y la **X** que lo quita; con una herramienta, su nombre y lo que lleva; sin nada elegido, cuántas hay en la zona y cuántas llevas revisadas. Adentro no se repite: el panel empieza por el estado, la lista o los campos, y "Agregar una que falta" va al final.
- La **leyenda** es un renglón: bioma, coordenadas y escala, y el botón **Estados**, que despliega los estados hacia arriba. Se recuerda en ese equipo si la dejaste abierta. Con un estado apagado, el botón lleva una pastilla ámbar con cuántos son, también plegada ("Oculto" no cuenta: apagado es lo normal). En un mapa de más de 1160 px cabe todo en el mismo renglón y no hay botón. El cuadro no cambia de tamaño al mover el puntero: si el nombre del bioma no cabe, se corta.
- En un mapa angosto o bajito los estados se deslizan de lado, con una flecha en el borde mientras hay más; en uno bajito los botones pasan a una fila sobre la leyenda.
- Con el dedo, todo lo que se toca mide 44 px o más. En los diálogos, Guardar se queda abajo, siempre a la vista.
- Con el panel a media pantalla, el centro es el de la parte que se ve: ahí va la mira, y de ahí salen las coordenadas de "Agregar marcador" y lo que muestra Inicio. Los botones de acercar también lo dejan fijo.
- El mapa recuerda dónde estabas en cada mundo y dimensión, también al cerrar la app.

## Pantallas grandes

- Las páginas ocupan todo el ancho de la ventana (el tope de `.page`, 3600 px, solo cuenta en monitores más anchos que eso). Lo que crece es el número de columnas, no el largo de los renglones: una pantalla nueva no lleva `max-width` propio.
- Los cortes van por el ancho de la ventana, y son los mismos en todas: **1600 px** (dos columnas, márgenes más amplios), **2200 px** (tres) y **2900 px** (cuatro). Minar y Logros cambian desde 1800 px, y las fotos de Respaldos toman su columna desde 2600 px. Por debajo de 1600 px todo va como en una ventana normal.
- Las partes que se vuelven columnas van dentro de un `.page-group` (`styles/app.css`), que en angosto las separa igual que la página. Cada una tiene su lugar fijo: al abrir una ayuda, nada salta a otra columna. Las columnas de texto corrido (`columns`) solo se usan donde nada se abre ni se cierra (los logros por dimensión y Lo nuevo).
- Para revisarlo: 1280, 1920, 2560 y 3440 px de ancho.

## Listas para elegir

- Todas usan `Select` (`ui/src/components/Select.jsx`), nunca un `<select>` suelto. Por dentro es el del navegador: teclado, lector de pantalla y formularios funcionan como siempre.
- En la PC la lista es de la app: el mismo fondo y borde de los menús, renglones de 40 px y la elegida con fondo, negritas y palomita. Lleva dibujos cuando ayudan a reconocer la opción (marcadores, categorías, dimensiones, oficios).
- Con el dedo se abre la lista del sistema, que ahí es más cómoda y se cierra con Atrás; solo cambia el campo.
- Escape cierra la lista y no el diálogo donde está.

## Cuadrícula

- **Cuadrícula** (en Filtros) dibuja líneas con coordenadas: cada 16 · 2ⁿ bloques (16, 32, 64, …, siempre bordes de chunk), con el espacio que deje entre 60 y 120 px entre líneas. Arriba va la X de cada línea y a la izquierda la Z, en pastillas que cambian con el tema. Los ejes X = 0 y Z = 0 van más marcados. Sale también en la foto del mapa. Con la cuadrícula prendida, el botón Filtros se corre para no tapar las etiquetas.
- **Cuadrícula de chunks** (en Ajustes) es otra cosa: líneas finas cada 16 bloques que solo se ven muy de cerca. Pueden ir juntas; entonces las de chunks quedan como líneas menores.
- El cálculo está en `ui/src/map/grid-lines.mjs` (con pruebas) y los colores en las variables `--grid-*` de `ui/src/screens/map/map-filters.css`.

## Mis marcadores: color e ícono

- Cada marcador puede tener un **color** (12 de una paleta: ámbar, naranja, rojo, rosa, morado, índigo, azul, turquesa, verde, lima, café y blanco) y un **ícono** (20 en pixel art: casa, cofre, cama, puerta, portal, trigo, árbol, pico, espada, escudo, corazón, estrella, bandera, peligro, montaña, barco, vista, llave, gema y antorcha). Los íconos se dibujaron aquí, con las formas del juego; no son sus texturas.
- También se puede elegir el ícono de **cualquier estructura** (las 28, hasta las que el motor no calcula, como el portal del End), el del spawn y el de los chunks de slimes: son los mismos dibujos de los filtros, cada grupo con su título. Las caras (aldeano, saqueador, blaze, piglin, bruja) son un poco más grandes que el marco y se recortan en su orilla, sin taparla. Un tipo nuevo entra solo.
- **Automático** (lo de siempre) usa lo de la categoría: todas en ámbar, con casa (Base), cofre (Almacén), portal (Portal), trigo (Granja) y bandera (Otro).
- Se eligen en el diálogo del marcador (al crear y al editar), al final: van plegados en un renglón, **Color e ícono**, con el pin como va a quedar. Al tocarlo se abren ahí mismo y el renglón sigue a la vista; en una ventana de 980 px o más salen al lado. El color también se cambia desde el panel del marcador.
- Pin del mapa: un marco cuadrado de pixeles del color elegido con la punta abajo, en su bloque, y el ícono sobre un fondo oscuro teñido de ese color (`marker-pin.mjs`). Así se lee igual con cualquier color y sobre cualquier bioma. La etiqueta del pin elegido lleva una raya del mismo color.
- Donde no cabe un pin (panel, búsqueda, listas de la zona, herramientas) va el mismo marco sin la punta.
- Se guardan llaves estables (`"blue"`, `"chest"`, `"structure:village"`, `"layer:spawn"`), nunca colores ni dibujos. Una llave que esta versión no conoce (de una versión más nueva, por la sincronización) se ve como Automático, pero no se borra: el diálogo solo manda lo que cambiaste. El código está en `ui/src/map/marker-style.mjs`, `marker-icons.mjs` y `MarkerBadge.jsx`. Llaves propias nuevas, siempre al final; las que existen no se renombran.

## Zonas

Una zona es un marcador con área: tiene su pin, su nombre, su color y todo lo demás ([ADR 0038](../decisions/0038-zonas.md)).

- **En el mapa.** Relleno tenue del color del marcador, un brillo hacia adentro y un borde de ese color sobre otro oscuro, para que se lea en nieve, océano o Nether. Va debajo de los pines. Son colores fijos, iguales con el tema claro y el oscuro.
- **El nombre va adentro**, con la letra del tamaño que toque, y su medida abajo si hay lugar. No tapa pines; si no cabe, no se dibuja: está en el detalle.
- **De lejos** el relleno se apaga y queda el contorno; la que mide unos pocos pixeles no se dibuja y queda su pin. Si llena toda la pantalla, tampoco se rellena. Solo se dibuja lo que se ve.
- **Elegir.** Se toca por dentro. Un pin siempre gana; entre zonas encimadas gana la más chica, y otro toque en el mismo lugar pasa a la que sigue. Al pasar el puntero o elegirla, brilla.
- **Dibujar** (herramienta **Zonas**, o **Dibujar una zona aquí** en el menú del punto). Círculo y rectángulo, de un arrastre; libre, un toque por esquina hasta volver a la primera, o doble clic. Junto al puntero se ve lo que mide; con el dedo, arriba, donde la mano no lo tapa.
- **Con el dedo**, uno dibuja y dos mueven y acercan el mapa: el segundo dedo cancela el trazo. Con el ratón, el mapa se mueve con el botón de en medio.
- **Ajustar.** Esquinas de 44 px para tocar, el centro para moverla entera y, en la libre, la mitad de cada lado para agregar una esquina. Si las esquinas quedan tan juntas que se enciman, se esconden hasta acercarse. Las flechas mueven de a un bloque, o de a un chunk con **Cuadrarla con los chunks**.
- **El panel empieza con dos caminos**, y cada uno enseña solo lo suyo:
  - **Dibujar la mía.** Las tres formas y un ejemplo animado de cómo se dibuja la elegida, con su gesto en dos renglones. Ya dibujada, el ejemplo se va y quedan sus medidas para escribirlas.
  - **Medida del juego.** Una tarjeta por cosa, con su ícono. Al elegirla se pliegan las demás y queda una pregunta que se contesta sin hacer cuentas («¿Cuántos pisos tiene su pirámide?»), qué es lo que se ve y dónde va: tocando el mapa, con X y Z o donde estás. No tiene esquinas que arrastrar, solo el punto para moverla; **Cambiarle la forma a mano** las da. De dónde sale cada una: [`tools.md`](../tools.md#zonas).
- **Después**, lo mismo en los dos: lo que mide y tiene adentro en un recuadro chico, el nombre, y el color y la categoría plegados. Abajo quedan pegados **Deshacer**, **Quitar lo dibujado** y **Guardar zona**.
- **Lo que no se ha guardado no se pierde.** Al cambiar de dimensión se queda en la suya, y el panel lo dice con un botón para volver. Al cerrar la herramienta sale un aviso con **Deshacer**. Si te vas a otra pantalla, sigue ahí al abrir **Zonas** otra vez.
- **En el teléfono** el panel se abre a media pantalla para elegir. Al tocar una forma baja para dejar ver el mapa, y sube otra vez con la zona ya dibujada. Con una medida del juego no baja.
- **El detalle** es el del marcador, con sus medidas, **Ver completa en el mapa**, **Cambiar forma**, qué hay adentro (se toca para ir) y **Quitar la zona y dejar solo el marcador**. Guardar, cambiar y quitar se deshacen desde el aviso.
- Al guardarla hace un destello corto. Con *menos movimiento* en el sistema no hay destello ni borde que camina.

## Marcar varias

Para anotar de una vez lo que ya visitaste en una zona (herramienta **Marcar varias**, o **Elegir varias** en «En esta zona» y en el menú del punto).

- **Un pin elegido va en una casilla**, como lo que tienes en la mano en el juego: orilla color diamante, fondo oscuro y una palomita arriba a la izquierda (`ui/src/map/pick-mark.mjs`). Es cuadrada para no confundirse con el contorno blanco del pin seleccionado ni con el filo del estado, y la insignia del estado sigue a la derecha. De un ícono con número del que solo elegiste algunas, la orilla va a rayas y el signo es una raya.
- **Elegir.** Un clic o un toque en el pin lo elige o lo suelta; en uno con número, todas las suyas, sin acercar el mapa. **Mayús y arrastrar** encierra varias, y también abre la herramienta. Con el dedo, un botón sobre el mapa cambia entre **Mover** y **Elegir**. Si todo lo de adentro ya estaba elegido, el recuadro lo suelta y se pinta de blanco.
- **Mientras se arrastra**, los pines ya se ven como van a quedar y la etiqueta dice cuántos son y de qué tipo. Un segundo dedo o Esc lo cancelan.
- **El panel**: cuántas llevas en grande, una casilla por tipo (tocarla lo suelta), lo que se puede agregar de lo que se ve, y abajo, pegados, los cinco estados con cuántas cambiarían. El lugar no se corrige aquí: cada una necesita sus coordenadas.
- **Lo elegido no se pierde** al mover el mapa, cambiar los filtros o pasar a otra dimensión: el panel dice cuántas no se ven y por qué. Caben 1000.
- **Al ponerles un estado** se sueltan, para que el siguiente no se les ponga sin querer. El aviso dice cuántas cambiaron y **Deshacer** las regresa y las vuelve a elegir.
- **Esc** suelta las elegidas y otra vez cierra la herramienta. Con *menos movimiento* en el sistema, ni el recuadro ni el dibujo del panel se mueven.

## Menú del punto

- **Clic derecho** en el mapa (en el teléfono, **mantener el dedo quieto** medio segundo) abre un menú chico en ese punto, con una mira mientras está abierto. Va en grupos con su título: **Anotar** (**Agregar marcador aquí**, con X y Z ya puestas y la Y vacía; agregar estructura, Morí aquí, **Dibujar una zona aquí** y **Elegir varias**), **Ver** (los slimes y **Resaltar este bioma**), **Moverte** (lo de cada herramienta que sirve en esa dimensión, ver abajo, y **Medir desde aquí**) y **Copiar y compartir**. Con lugar, los grupos van en dos columnas; en ese orden quedan parejas. Arriba dice el nombre del bioma. Sobre una estructura sale también **Marcar como**, con los cinco estados. Sobre un pin, el punto es el de la estructura o el marcador; sobre un ícono con número, el de la estructura que le da el lugar.
- Un clic normal sigue igual: elige estructuras y marcadores, y en un lugar vacío quita la selección. El botón **Agregar marcador** de arriba usa el centro de la vista, y el diálogo lo dice debajo de X y Z.
- Se cierra con Esc, con Atrás en el teléfono, tocando afuera, moviendo el mapa o con la rueda. El primer clic afuera solo lo cierra. Las flechas de arriba y abajo, Inicio y Fin recorren todas las opciones, de un grupo al otro; las de los lados pasan a la otra columna.

## Colores de los biomas

- Es un mapa de biomas, no una foto: cada bioma lleva un solo color, que recuerda lo que se ve desde arriba en el juego (arena clara, hojas de cerezo, micelio) y se distingue del de sus vecinos. Salen de la tabla del motor, suavizada (`ui/src/map/palette.mjs`), menos los que engañaban, que llevan el suyo por nombre en `ui/src/map/biome-colors.mjs`. En la superficie el mapa lee el bioma de arriba (Y 256): a la altura del mar, las montañas salían del café de las cuevas que tienen adentro. `biome-colors.test.mjs` revisa que los que hacen frontera no se confundan, también con las sombras del relieve.

## Resaltar un bioma

- En **Filtros** o en el menú del punto. Los demás biomas se apagan casi a gris y ese conserva su color. Los que solo están bajo tierra se leen a su altura y lo dicen en la lista.
- El nombre del bioma bajo el puntero va siempre en la barra de abajo, junto a X y Z.

## Cambiar de mundo

- El nombre del mundo abierto, en la barra lateral o arriba de Inicio, abre la lista de los demás. Se cambia sin salir de la pantalla. Al final de la lista, **Ir a Mis mundos**.
- En el botón, el nombre y la versión van en un renglón cada uno y se cortan con «…»: con un nombre largo la barra no crece. El nombre completo está en la lista y al pasar el puntero.

## Buscar una semilla

- Es una página dentro de Mis mundos: a la izquierda lo que se pide y a la derecha las semillas; en una ventana angosta, una cosa abajo de la otra.
- Se pregunta en el orden en que se piensa: qué quieres cerca, a cuántos bloques, dónde empiezas y, al final, la versión, que casi siempre ya está bien.
- **Buscar** siempre está a la vista, pegado abajo. Si está apagado, arriba dice qué falta.
- Antes de buscar, la derecha lleva las **ideas** como tarjetas, cada una con un mapa inventado de lo que promete (`seeds/idea-art.mjs`), con los colores de biomas del mapa. En una ventana angosta son botones chicos, arriba de la lista.
- Con una idea se busca de inmediato. Cada tarjeta lleva el pedazo de mapa alrededor del spawn (la brújula), con todo lo pedido señalado, la semilla y a cuántos bloques queda cada cosa.

## La primera vez

- Sin mundos, Inicio es una hoja de mapa en blanco: "Aquí va tu mundo".
- En la PC, si el juego tiene mundos guardados, van primero, en tarjetas grandes con su mapa y el botón principal: agregarlos es un clic. Escribir la semilla a mano es la segunda opción, plegada a un lado. El de un mundo hecho a mano se queda en blanco, porque su mapa no sale de la semilla.
- Si no hay ninguno, y siempre en el teléfono, lo principal es el formulario.

## Ajustes

- Un interruptor va siempre a la derecha de su texto, también en el teléfono. Las listas y los botones sí pueden bajar a otro renglón.
- El amarillo es para algo que te afecta. Hasta qué versión del juego llega la app se dice como texto normal; el aviso amarillo solo sale si uno de tus mundos es de una versión más nueva, y dice cuál.

## Medir

- El botón de la regla (con los del acercamiento) prende **Medir**: cada clic o toque agrega un punto y se unen con una línea punteada, con los bloques de cada tramo encima. Tocar un pin pone el punto justo en esa estructura o marcador. Arrastrar el mapa lo sigue moviendo; arrastrar un punto lo mueve.
- El panel (abajo en el teléfono) dice el total, el equivalente **por el Nether** (total ÷ 8) o **en la superficie** si mides en el Nether (total × 8), y cada punto con su tramo. Tiene **Quitar el último punto**, **Borrar todo** y **Terminar** (también Esc o el botón de la regla).
- La distancia es en línea recta entre los puntos, sin la altura, en bloques enteros; el total es la suma de los tramos que se ven. La ruta sale en la foto del mapa. El cálculo está en `ui/src/map/measure.mjs` (con pruebas).

## Herramientas en el mapa

- Junto a la regla hay un botón con una **llave**: **Herramientas**. Abre un menú con las que sirven en la dimensión que ves, con la abierta marcada y en grupos: **Buscar** (Lo más cercano, Dónde hacer mi base, solo en la superficie, y Chunk de slimes más cercano), **Anotar** (Mis marcadores, Zonas, Marcar varias, Agregar estructura y Morí aquí, que abre el marcador) y **Moverte** (Estoy aquí, Ruta de exploración, Medir distancia, Atajo por el Nether y Revisar mis portales) (en el Nether, sin la base ni los slimes; en el End, solo Lo más cercano, Estoy aquí, Morí aquí, Mis marcadores, Marcar varias, la ruta y Medir distancia). Tocar el mapa lo cierra sin quitar la selección.
- Hay **una herramienta abierta a la vez**. Su panel va en lugar del detalle (abajo en el teléfono, a media pantalla cuando ya tiene resultado) y lo que dibuja va sobre el mapa sin tapar los pines: se siguen tocando.
- Mientras una herramienta **espera un punto** (el botón de la mira, o **Elegir en el mapa**, se ve apretado y el cursor es una mira), un clic o toque en el mapa da ese punto; sobre un pin, su lugar exacto. Si no espera nada, un clic elige como siempre: el detalle del pin sale con **Volver a «…»** arriba y la herramienta sigue dibujada.
- **Esc**, **Atrás** en el teléfono, la **X** del panel o **Terminar** cierran la herramienta. Si encima se ve el detalle de un pin, primero se vuelve a ella. En el teléfono, al cerrarla el panel queda como estaba antes de abrirla.
- **Lo más cercano** y **Dónde hacer mi base** recuerdan qué buscabas en cada mundo y dimensión hasta que se cierra la app. "Desde" también sigue al volver de otra dimensión o pantalla; si la cierras tú, empieza de nuevo.
- **Las etiquetas** van a la derecha de su punto; si ahí taparían otra, otro punto o quedarían debajo de los botones, pasan al otro lado, abajo o arriba. La que no cabe no se dibuja: está en el panel (`ui/src/map/tool-labels.mjs`).
- **Dónde hacer mi base** (solo superficie). Se abre con cinco **ideas** para tocar ("Aldea junto al mar") y, abajo, la lista para elegir. Con lo primero que se elige ya busca, desde "Tú" o el spawn. El resultado va arriba: "Lugar 1 de 5" con sus flechas, X y Z, distancia, rumbo y si todo queda cerca o qué le falta. Después, **Guardar marcador** (con **Deshacer**), lo que se pidió con su distancia y su rumbo (cada cosa se quita, y una estructura abre su detalle) y, al final, a cuántos bloques y desde dónde. En el mapa, el lugar es una casa verde con una línea a cada cosa, punteada en ámbar si queda más lejos de lo pedido; los demás lugares llevan su número y se tocan para verlos.
- **Lo más cercano.** Primero se elige qué buscar en una lista con buscador (estructuras, estructuras con una condición como "Iglú con sótano", y biomas) y el resultado aparece arriba: nombre, X y Z, distancia, rumbo, **Anterior** y **Siguiente**. Mientras busca, dice hasta dónde va y se puede **Cancelar**. En el mapa, un aro verde alrededor de lo encontrado, sin tapar su ícono, y una línea punteada desde el punto de partida. De una estructura se abre el detalle; de un bioma se guarda un marcador.
- **Estoy aquí.** X, Z, dimensión y Enter. **"Tú"** es un círculo azul con una flecha blanca, sigue en el mapa al cerrar la herramienta y tocarlo la vuelve a abrir. Con un destino, el panel dice bloques, rumbo y tiempo, y el mapa lleva una línea punteada. **Morí aquí** deja un marcador rojo con una calavera, que se dibuja encima de "Tú".
- **Mis marcadores.** Todos los del mundo, por dimensión, con filtro de categoría y orden. Tocar uno lleva el mapa a él. **Elegir varios** cambia la categoría o el color, o los borra después de preguntar; todo con **Deshacer**.
- **Ruta de exploración.** Se eligen lugares en el mapa o con **Agregar lo que falta revisar**. El mapa los numera en el orden en que se camina menos y los une con una línea. El primero lleva **Cómo llegar** y **Ya fui** con texto; los demás, solo el ícono, para que la lista no crezca. Lo visitado baja al final y se puede regresar.
- **Revisar mis portales** (superficie y Nether). Su ícono es un mechero, con lo que se prende un portal; el portal morado es del atajo. Un renglón por par o por portal con un problema, los problemas primero, con ícono y palabra (Bien, Probable, Por arreglar). En el mapa, una línea por conexión con el mismo significado; los portales de la otra dimensión se dibujan donde les toca en la que ves, y el que falta, con "Falta uno: …". Si dos se llaman igual, su nombre lleva la dimensión o, en la misma dimensión, también X y Z.
- **Atajo por el Nether** (superficie y Nether; en el End no está). En el menú del punto: **Ir por el Nether desde aquí** e **Ir por el Nether hasta aquí**. El panel tiene arriba el resultado y **Guardar los portales** (solo los que faltan, categoría Portal; el aviso trae **Deshacer**); después Desde y Hasta (un marcador de la lista, **X y Z escritas** o la mira para elegir en el mapa, con el nombre del marcador o la estructura elegida), los pasos y **Copiar coordenadas**. El lugar del resultado mide lo mismo antes de tenerlo, para que los campos no se muevan. En la superficie se ven el punto de salida (portal), el destino (punto azul), por dónde sales (portal, "Sales aquí") y la ruta directa punteada con sus bloques. En el Nether, dónde apareces y dónde construyes (portales naranjas) y el camino entre ellos, en línea continua.
- **Chunk de slimes más cercano** (solo superficie). Desde el menú del punto, escribiendo X y Z o eligiendo un punto. El mapa se centra en el chunk y lo resalta con borde verde aunque la capa de slimes esté apagada; una línea punteada verde va del punto hasta su borde. El panel dice los bloques del chunk, cuánto caminar y hacia dónde, y que los slimes salen debajo de Y 40. Al cerrar, se quita el resaltado.
- **X y Z se pueden escribir** en los paneles: en bloques de la superficie en el atajo y los slimes, y de la dimensión que ves en los demás. Los campos se llenan solos con lo que se elige. El resultado cambia al dejar de escribir y, si el punto no se ve, el mapa se mueve hasta ahí. Un campo que no es un entero se marca en rojo y el resultado se quita. En el teléfono el panel sube completo mientras se escribe.
- Colores fijos sobre el mapa, como "Medir": blanco para la superficie, `--nether` para el Nether, verde para los slimes, morado para los portales.

## Textos

Español latinoamericano, frases cortas, en segunda persona ("tus marcadores"). Sin tecnicismos en la interfaz: "generación" en lugar de "versión del motor", "foto del mapa" en lugar de "snapshot".
