# 0039. Ventana compañera

Fecha: 2026-12-28. Estado: aceptada. Cambia en parte la [0033](0033-leer-la-posicion-del-jugador.md): con esta ventana abierta y si la persona lo prende, la app sí se entera de dónde estás mientras juegas.

## Contexto

«Estoy aquí» dice el rumbo y cuánto falta, pero hay que salir del juego para verlo y para actualizar la posición. En la PC cabe una ventana chica encima del juego.

## Decisión

**Una ventana, solo en la app de escritorio**

- La abre «Ventana compañera», en «Estoy aquí». Es una sola: si ya está abierta, pasa al frente. Es la capacidad `companion`, con `companion.open`, `close`, `state` y `update` en el contrato; los responde Electron.
- Sin marco y siempre encima, en el nivel más alto que da Electron. Es una ventana de herramientas: no sale en la barra de tareas ni en Alt+Tab. Con el teclado se llega con el mismo botón, que le da el foco.
- Al abrirse toma el foco; al actualizarse, nunca.
- Lugar, tamaño y opacidad se guardan en `companion.json`, en este equipo, como el tamaño de la app (`window.json`). No van en los ajustes, así que no viajan en los respaldos ni en la sincronización. Si ese monitor ya no está, vuelve a uno que se vea.
- Se cierra con la ventana principal. Si no, la app no saldría ni haría su respaldo.
- Lleva la misma seguridad que la principal: mismo preload, misma CSP, sin navegación, con aislamiento y sandbox.

**La misma página, con una marca**

- Carga el mismo `index.html` con `?ventana=companera`, y `ui/src/main.jsx` monta otra raíz. Las dos se cargan aparte: la compañera no trae el mapa ni el motor.
- Al ser del mismo origen comparten `localStorage`. «Tú» y el destino siguen donde estaban (`atlas.map.here`), y cada ventana se entera de lo que cambia la otra con el evento `storage`. No hay otro canal ni otra copia de los datos.
- Chromium usa el mismo zoom para todas las páginas de un origen. El de esta ventana va aislado, para que Ctrl + en la app no la deforme.

**«Seguir mi partida»**

- Apagado hasta que la persona lo prende, por mundo, y solo con la ventana abierta. Solo en mundos agregados desde su carpeta en esta PC.
- Cada 3 segundos se mira el tamaño y la fecha de unos pocos archivos del mundo. La base se lee solo si cambiaron, y a lo más cada 10 segundos si lo que cambia es su registro. Es el mismo registro de la 0033: posición, dimensión y punto de reaparición.
- Solo se lee: no se escribe ni se bloquea nada en la carpeta del juego. Si el juego la tiene ocupada, se intenta otra vez y se dice.
- Siempre dice hace cuánto guardó el juego, porque guarda cada tanto y no en cada paso.
- Cada guardado se aplica una sola vez: si después escribes otra posición, no te regresa.

**La brújula tiene el norte arriba**

El juego no guarda hacia dónde miras de una forma que sirva en vivo. La flecha apunta al destino con el norte arriba y el rumbo va escrito, con palabras y grados. No se promete que siga la vista.

**El dibujo**

Brújula, paisaje y cifras se calculan pixel por pixel en `ui/src/companion/`, sin texturas del juego. La aguja se dibuja otra vez en cada ángulo, para no romper la cuadrícula. Con todo quieto no se pinta nada.

## Alternativas que descartamos

- **Leer la memoria del juego o dibujar dentro de él.** Daría la posición en cada paso, pero así trabajan las trampas: un servidor puede sancionarlo y se rompe con cada versión.
- **Vigilar la carpeta con `fs.watch`.** El juego escribe en ella todo el tiempo; avisaría de más y sin decir si ya guardó al jugador.
- **Otra página aparte.** Sería otro archivo que compilar y proteger, con los mismos componentes.
- **Mandar los cambios por IPC.** Con `localStorage` ya hay un solo lugar con la verdad.
- **Hacerla parte de los ajustes.** El lugar de una ventana no sirve en otro equipo.

## Consecuencias

- Se abre desde el menú Herramientas, junto a «Estoy aquí», y también desde ese panel. En la 0.17.0 solo estaba al final del panel, y no se encontraba.
- En consola y en el teléfono no hay ventana: el teléfono junto a la consola ya hace ese papel. En la PC también sirve para un mundo de consola, escribiendo X y Z.
- La posición llega con el retraso del juego. Para algo que está a unos pasos, mandan las coordenadas en pantalla del propio juego.
- Se probó con un mundo armado. Falta verla con el juego abierto: si deja leer su base mientras juega y si la ventana se queda encima.
