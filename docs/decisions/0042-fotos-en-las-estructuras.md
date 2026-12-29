# 0042. Fotos en las estructuras

Fecha: 2026-12-28. Estado: aceptada. Lleva la [0036](0036-fotos-en-los-marcadores.md) a las estructuras.

## Contexto

Solo un marcador propio podía llevar fotos. Para ponerle una a una aldea que ya sale en el mapa había que crear un marcador encima. Y en el mapa nada decía qué lugares tenían fotos: había que abrirlos uno por uno.

## Decisión

**Las fotos de una estructura van en su marca**

- `structure_mark.photos` y `structure_mark.photos_at` (migración 9), con las mismas reglas que las de un marcador: hasta 3, la imagen en un archivo aparte, su propia fecha y 30 días antes de borrar una que ya nadie usa.
- **Son opcionales.** Una estructura puede tener fotos sin estado ni nota, y al revés. Ponerle una foto no la marca como encontrada.
- Valen igual para las que calcula el motor, las que agregó el usuario y las huérfanas (AGENTS.md, regla 5).
- **Se guardan al momento**, sin diálogo, como el estado y la nota en ese panel. Quitar una se puede deshacer por unos segundos.
- Al borrar la marca se van sus fotos, y la confirmación lo dice.

**En el mapa, una cámara**

- Lo que tiene fotos lleva una cámara en la esquina de abajo a la izquierda de su ícono: estructuras y marcadores, de cerca y de lejos, también en las listas y en la foto del mapa. El nombre del ícono lo dice para los lectores de pantalla: «con fotos».
- Esa esquina estaba libre. La de arriba a la derecha es del estado, así que una completada con fotos muestra las dos cosas.

**Entre versiones de la app**

- En los archivos, una marca lleva `photos` y `photosAt` solo si alguna vez tuvo una foto. Así los de quien no las usa quedan idénticos a los de antes, y ningún dispositivo los vuelve a escribir.
- Si faltan, quiere decir "no sé", no "sin fotos": una versión anterior no las quita aunque cambie el estado después.
- Una marca que se borra y se vuelve a hacer empieza sin fotos, con fecha. Sin ella, otro dispositivo le regresaría las de antes.

## Alternativas que descartamos

- **Una tabla de fotos aparte,** para marcadores y estructuras. Más limpia, pero obliga a mover las que ya hay y a cambiar los archivos, por algo que dos columnas resuelven.
- **Crear un marcador escondido junto a la estructura.** Duplica el lugar y se separa de ella al corregir la posición.
- **Cuántas fotos tiene, en la insignia.** A ese tamaño no se lee, y con tres como máximo no cambia nada.

## Consecuencias

- **Una versión anterior no sabe que una estructura usa una foto.** Al sincronizar puede quitar de la nube la imagen si lleva ahí más de 7 días. No se pierde: el dispositivo que la tiene la vuelve a mandar. Se acaba al actualizar todos.
- La lista de tablas con fotos está en `core/db/photos.mjs` (`PHOTO_TABLES`). Si otra llega a tenerlas y no se agrega ahí, sus imágenes se borrarían a los 30 días.
