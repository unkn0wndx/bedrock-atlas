# 0034. Quitar las instalaciones anteriores del mismo dispositivo

Fecha: 2026-12-26. Estado: aceptada. Cambia en parte la [0009](0009-sincronizacion-por-carpeta.md): con Google Drive, un dispositivo ya puede borrar un archivo que no es el suyo, solo en este caso.

## Contexto

Cada instalación tiene un id al azar que se pierde al desinstalar la app o borrar sus datos. Al volver a conectarla estrena otro, y el archivo de la anterior se queda. El dispositivo sale repetido en Ajustes, en todos los demás, para siempre: la carpeta de Google Drive está oculta y ahí nadie puede borrar un solo archivo. Pasó en un teléfono de verdad, con dos instalaciones viejas en la lista.

Instalar una versión nueva encima no tiene que ver: conserva el id.

## Decisión

- **En cada vuelta con Google Drive se quitan las instalaciones anteriores de este dispositivo** (`oldInstalls` en `core/sync/round.mjs`). Cuenta como una el archivo que tiene el mismo nombre de dispositivo, se escribió antes de la primera vuelta de esta instalación y lleva un día sin cambios.
- **Primero se une y después se quita.** Se borra cuando lo suyo ya está en esta base y el archivo propio ya se escribió, con sus borrados y sus alias.
- **Lo que no se entendió no se quita:** un archivo o una copia que no se pudo leer, un mundo que no se pudo unir, una generación o un mapa real que esta versión no conoce.
- **Una sola vez por dispositivo.** Otro de verdad se puede llamar igual. Si era ese el caso no pierde nada: al abrir la app ve que falta su archivo y lo escribe otra vez. El que vuelve queda anotado (`sync.installs` en `meta`) y no se quita más.
- **En una carpeta compartida no se borra nada:** ahí los archivos se ven y borrarlos es decisión del usuario (ADR 0014).

## Alternativas que descartamos

- **Sacar el id del teléfono** (`ANDROID_ID`), para que sea el mismo al reinstalar. Es exacto, pero cambia un número al azar por uno que identifica al teléfono, y no arregla los repetidos que ya hay ni una PC formateada.
- **Un botón «Quitar» en cada dispositivo.** Deja el trabajo al usuario cada vez, y tendría que saber cuál de los dos renglones es el viejo.
- **Esconder los repetidos solo en la lista.** Los archivos se seguirían juntando, y esconder por nombre taparía a otro dispositivo de verdad.

## Consecuencias

- Después de reinstalar, el dispositivo puede salir repetido hasta un día.
- Si se le cambió el nombre entre una instalación y otra, el renglón viejo se queda hasta que se llamen igual.
- Otro dispositivo con el mismo nombre puede faltar en la lista hasta que se abra su app.
- Los repetidos se van de todos los dispositivos en cuanto uno con esta versión los quita, aunque los demás tengan una anterior.
