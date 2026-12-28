# 0040. Las vistas guardadas quedan en el equipo

Fecha: 2026-12-28. Estado: aceptada. Usa los estados y lo oculto de la [0037](0037-estructuras-agregadas-y-ocultas.md) y los estilos del mapa de la [0031](0031-mapa-real-de-una-copia.md).

## Contexto

Para pasar de "qué cofres valen el viaje" a "qué me falta revisar" había que abrir los filtros y tocar diez o quince botones, y otra vez para regresar. Hacía falta ponerle nombre a una combinación y cambiar entre varias con un toque.

La duda era dónde guardarlas: en la base, con los mundos y los marcadores, o en el equipo, como ya se guardan los filtros sueltos.

## Decisión

**Las vistas se guardan en el equipo (`localStorage`, `atlas.map.filterViews`), para todos los mundos**

- Son una forma de mirar el mapa, no un dato del mundo. Los filtros que combinan ya vivían ahí.
- Lo que sirve en la computadora no siempre sirve en el teléfono: ahí se ve menos mapa a la vez.
- Cambiar de vista nunca toca los datos: ni estructuras, ni marcadores, ni notas.
- Caben 12 propias. De lo guardado que venga roto se conserva lo que se entienda.

**Qué guarda una vista**

- Tipos de estructura, estados, capas, estilo del mapa y bioma resaltado. No el lugar ni el acercamiento: para eso el mapa ya recuerda dónde estabas.
- De los tipos se guarda solo lo que se eligió, igual que en los filtros. Así, un tipo nuevo del motor sale también en una vista vieja en vez de desaparecer.

**Las de la app no se cambian, pero se pueden quitar de la lista**

- Quien no las usa solo quiere ver las suyas. No se borran: se guarda cuáles se quitaron (`gone`) y «Regresar las de la app» las trae otra vez. El nombre de una que se quitó queda libre.
- Tampoco dicen nada de la cuadrícula ni del estilo del mapa: son gusto de cada quien y se quedan como estén.
- **"Botín" sigue una regla, no una opinión:** entra la estructura que en un cofre o una bóveda da, al menos 1 de cada 20 veces, un tesoro que no se fabrica o una plantilla de herrería. Sale de las tablas de `core/guides/loot`, y una prueba hace la cuenta: si el juego cambia el botín, la prueba dice cuál sobra o falta.

**Una vista "cambió" cuando volver a ponerla haría algo**

- Se compara el resultado, no los botones que se tocaron. Si regresas todo a como estaba, deja de decir que cambió, y una vista con mapa real no sale cambiada en un mundo que no lo tiene.
- El cambio no se guarda solo: se elige entre actualizar la vista, guardar otra, dejarla como estaba o seguir sin vista.

**No hace falta usar una**

- «Sin vista» deja los filtros como estén, y se recuerda (`free`). Sin eso, la app reconocía sola la que fuera igual a lo que se veía, y después cada cambio decía «Cambió». Lo mismo pasa al borrar la que está puesta: no se pone otra en su lugar.

## Alternativas que descartamos

- **En la base, con respaldo y sincronización.** Pedía una tabla, lápidas para lo borrado, un lugar en el archivo de cada dispositivo y decidir qué pasa si la misma vista cambia en dos equipos. Es mucho para algo que se vuelve a hacer en un minuto.
- **Una lista por mundo.** Habría que volver a hacer "Botín" en cada mundo.
- **Guardar cada cambio en la vista puesta.** Apagar un tipo un momento la echaría a perder sin avisar.
- **Guardar la lista completa de tipos prendidos.** Los tipos nuevos saldrían apagados en las vistas viejas.

## Consecuencias

- Las vistas no van en los respaldos, ni al exportar un mundo, ni a otros equipos. En la web se pierden si se borran los datos del sitio.
- Lo que se le puede hacer a una vista (cambiarle el nombre, moverla, borrarla o quitarla) está en los tres puntos de su ficha y también en la lista que sale junto a «Filtros». En la 0.17.0 solo estaba en la ficha, y no se encontraba.
- Si un día hacen falta en varios equipos, la forma guardada ya sirve: cada una tiene su id y no depende de los números del motor.
- El mapa olvida al salir los tipos poco confiables y el bioma resaltado. Si la vista puesta los lleva y no había cambiado, regresan con ella.
