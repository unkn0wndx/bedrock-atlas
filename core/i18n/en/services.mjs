// Datos, respaldos, sincronización y mensajes del sistema. Lo ordena `npm run i18n -- --fix`.

export default {
  // app/electron/main.mjs
  "No existe dist-ui/index.html. Compila la interfaz con \"npm run build:ui\".": "dist-ui/index.html doesn’t exist. Build the interface with \"npm run build:ui\".",
  "La ventana de Bedrock Atlas dejó de funcionar": "The Bedrock Atlas window stopped working",
  "Lo que ya habías guardado está a salvo. Si vuelve a pasar, cierra otros programas o reinicia la PC.": "What you had already saved is safe. If it happens again, close other programs or restart the PC.",
  "Volver a cargar": "Reload",
  "Cerrar la app": "Close the app",
  "Origen no permitido.": "Origin not allowed.",
  "Algo falló en la app.": "Something went wrong in the app.",
  "Esta función todavía no está disponible ({name}).": "This feature isn’t available yet ({name}).",
  "Elige una carpeta": "Choose a folder",
  "Elegir carpeta": "Choose folder",
  "Abrir": "Open",
  "Falta la ruta del archivo": "The file path is missing",
  "No se pudo abrir Bedrock Atlas": "Couldn’t open Bedrock Atlas",

  // app/electron/path-guard.mjs
  "Elige otra vez el archivo o la carpeta: la app solo usa los que tú eliges.": "Choose the file or folder again: the app only uses the ones you pick.",

  // app/electron/recover-database.mjs
  "Último respaldo sano: {when}, con {worlds} y {markers}.": "Latest healthy backup: {when}, with {worlds} and {markers}.",
  "Es de esta PC.": "It’s from this PC.",
  "Es de otra PC («{name}»).": "It’s from another PC (“{name}”).",
  "Es de una versión anterior de la app, que no anotaba de qué PC era.": "It’s from an older version of the app, which didn’t record which PC it came from.",
  "Hay otro respaldo, del {when}, que ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja. Si prefieres ese, cierra la app, espera a que se pueda abrir y vuelve a entrar.": "There’s another backup, from {when}, that can’t be read right now: another program has it open or the cloud hasn’t downloaded it yet. If you’d rather use that one, close the app, wait until it can be opened and come back.",
  "No está el archivo donde se guardan tus mundos y marcadores:\n{dbPath}": "The file that stores your worlds and markers is missing:\n{dbPath}",
  "Puede pasar si un antivirus lo apartó, si alguien lo borró o si la PC se apagó de golpe. Si lo encuentras, cierra la app y vuelve a ponerlo ahí.": "This can happen if an antivirus set it aside, if someone deleted it or if the PC shut off suddenly. If you find it, close the app and put it back there.",
  "Una parte del archivo donde se guardan tus mundos y marcadores está dañada:\n{dbPath}": "Part of the file that stores your worlds and markers is damaged:\n{dbPath}",
  "El archivo donde se guardan tus mundos y marcadores está dañado:\n{dbPath}": "The file that stores your worlds and markers is damaged:\n{dbPath}",
  "Puede pasar si la PC se apagó de golpe o si falla el disco. No hemos cambiado ni borrado nada.": "This can happen if the PC shut off suddenly or the disk is failing. We haven’t changed or deleted anything.",
  "Si tienes respaldos en otra carpeta, elige «Empezar sin datos», pon esa carpeta en Ajustes y restaura uno desde Respaldos.": "If you have backups in another folder, choose “Start with no data”, set that folder in Settings and restore one from Backups.",
  "Si lo restauras, tus datos vuelven a como estaban ese día. Si sincronizas con otros dispositivos, vuelve a elegir la carpeta en Ajustes.": "If you restore it, your data goes back to how it was that day. If you sync with other devices, choose the folder again in Settings.",
  "Si lo restauras, tus datos vuelven a como estaban ese día.": "If you restore it, your data goes back to how it was that day.",
  "No encontramos tus datos": "We couldn’t find your data",
  "Una parte de tus datos está dañada": "Part of your data is damaged",
  "Tus datos están dañados y no se pueden abrir": "Your data is damaged and can’t be opened",
  "Restaurar ese respaldo": "Restore that backup",
  "Abrir así por ahora": "Open it as is for now",
  "Empezar sin datos": "Start with no data",
  "No encontramos ningún respaldo que se pueda abrir. Buscamos en:\n{folders}": "We couldn’t find any backup that can be opened. We looked in:\n{folders}",
  "Si restauras o empiezas sin datos, el archivo dañado no se borra: se guarda aparte en\n{aside}": "If you restore or start with no data, the damaged file isn’t deleted: it’s set aside in\n{aside}",

  // app/electron/updater.mjs
  "No se pudo abrir el instalador de la versión nueva. Vuelve a intentarlo más tarde.": "Couldn’t open the installer for the new version. Try again later.",
  "Se cortó la descarga de la versión nueva. Revisa tu conexión a internet y vuelve a buscar.": "The download of the new version was interrupted. Check your internet connection and check again.",
  "No se pudo descargar la versión nueva. Vuelve a intentarlo más tarde.": "Couldn’t download the new version. Try again later.",
  "No se pudo revisar si hay versiones nuevas: parece que no hay conexión a internet.": "Couldn’t check for new versions: it looks like there’s no internet connection.",
  "Esta instalación no puede buscar versiones nuevas sola. Descarga la última desde la página de versiones e instálala encima: tus datos se quedan.": "This installation can’t check for new versions on its own. Download the latest one from the releases page and install it on top: your data stays.",
  "No se pudo revisar si hay versiones nuevas: no se encontraron versiones publicadas. Puede que la página de versiones todavía no sea pública.": "Couldn’t check for new versions: no published versions were found. The releases page may not be public yet.",
  "No se pudo revisar si hay versiones nuevas. Vuelve a intentarlo más tarde.": "Couldn’t check for new versions. Try again later.",
  "Las actualizaciones solo funcionan en la app instalada.": "Updates only work in the installed app.",
  "Todavía no hay una versión nueva lista para instalar.": "There’s no new version ready to install yet.",

  // app/mobile/bridge.mjs
  "No se pudo iniciar la parte de la app que guarda tus datos.": "Couldn’t start the part of the app that saves your data.",
  "Algo falló en el teléfono.": "Something went wrong on the phone.",
  "No se pudo enviar el pedido ({name}): {message}": "Couldn’t send the request ({name}): {message}",

  // app/mobile/folder-access.mjs
  "Android no dejó guardar el permiso para esa carpeta. Elige otra.": "Android didn’t let the app save permission for that folder. Choose another one.",
  "No se pudo abrir el selector de carpetas: {message}": "Couldn’t open the folder picker: {message}",

  // app/mobile/google-access.mjs
  "Este teléfono no tiene los servicios de Google, o hay que actualizarlos. Puedes sincronizar con una carpeta compartida.": "This phone doesn’t have Google services, or they need an update. You can sync with a shared folder.",
  "No se pudo llegar a Google. Revisa tu conexión y vuelve a intentar.": "Couldn’t reach Google. Check your connection and try again.",
  "Google no dio el permiso. Vuelve a intentar y acepta que Bedrock Atlas guarde sus datos en tu Drive.": "Google didn’t grant permission. Try again and allow Bedrock Atlas to save its data in your Drive.",
  "La ventana de Google ya está abierta.": "The Google window is already open.",
  "Google no dio el permiso ({message}).": "Google didn’t grant permission ({message}).",
  "No se pudo conectar con Google.": "Couldn’t connect to Google.",

  // app/web/files.mjs
  "Ese archivo ya no está listo. Vuelve a exportar el mundo.": "That file is no longer ready. Export the world again.",
  "No se encontró el archivo. Elígelo otra vez.": "The file wasn’t found. Choose it again.",
  "No se pudo leer el archivo: {message}": "Couldn’t read the file: {message}",

  // app/web/updates.mjs
  "No se pudo guardar la app para usarla sin internet. Ábrela otra vez con conexión.": "Couldn’t save the app for offline use. Open it again while connected.",
  "No se pudo buscar una versión nueva. Revisa tu conexión a internet.": "Couldn’t check for a new version. Check your internet connection.",
  "No se pudo descargar completa la versión nueva. Se vuelve a intentar más tarde; mientras, sigues con la que tienes.": "The new version couldn’t be fully downloaded. The app will try again later; meanwhile, you keep the one you have.",
  "No se pudo abrir la versión nueva. Cierra la app por completo y ábrela otra vez.": "Couldn’t open the new version. Close the app completely and open it again.",

  // core/backup/naming.mjs
  "Id de dispositivo no válido": "Invalid device id",
  "Tipo de respaldo no válido: \"{kind}\"": "Invalid backup type: \"{kind}\"",
  "Fecha de respaldo no válida": "Invalid backup date",

  // core/db/markers.mjs
  "Nombre del marcador": "Marker name",
  "Marcador": "Marker",
  "Marcadores: falta la lista": "Markers: the list is missing",
  "Son demasiados marcadores juntos: se pueden {max} a la vez": "Too many markers at once: the limit is {max} at a time",
  "Cambios del marcador": "Marker changes",
  "No existe ese mundo": "That world doesn’t exist",
  "No existe ese marcador": "That marker doesn’t exist",

  // core/db/marks.mjs
  "X predicha": "Predicted X",
  "Z predicha": "Predicted Z",
  "Estructuras: falta la lista": "Structures: the list is missing",
  "Son demasiadas estructuras juntas: se pueden {max} a la vez": "Too many structures at once: the limit is {max} at a time",
  "X real": "Real X",
  "Y real": "Real Y",
  "Z real": "Real Z",
  "Para una estructura movida escribe las coordenadas X y Z reales": "For a moved structure, enter the real X and Z coordinates",

  // core/db/migrations.mjs
  "La base de datos es de una versión más nueva de la app (esquema {from}; esta versión llega hasta el {latest}). Actualiza la app.": "The database is from a newer version of the app (schema {from}; this version goes up to {latest}). Update the app.",

  // core/db/photos.mjs
  "Una foto del archivo está dañada.": "A photo in the file is damaged.",

  // core/db/real-maps.mjs
  "Ese mapa real ya no está en este dispositivo. Vuelve a leer la copia.": "That real map is no longer on this device. Read the copy again.",

  // core/db/settings.mjs
  "Falta la carpeta de respaldos": "The backup folder is missing",
  "La ruta de la carpeta de respaldos es demasiado larga": "The backup folder path is too long",
  "Las copias que se guardan deben ser entre 1 y 1000": "The number of copies to keep must be between 1 and 1000",
  "Falta la carpeta de sincronización": "The sync folder is missing",
  "La ruta de la carpeta de sincronización es demasiado larga": "The sync folder path is too long",
  "Escribe un nombre para este dispositivo": "Enter a name for this device",
  "El nombre del dispositivo es demasiado largo (máximo {max} letras)": "The device name is too long (max {max} characters)",
  "Ajuste desconocido: \"{key}\"": "Unknown setting: \"{key}\"",

  // core/db/snapshots.mjs
  "La foto del mapa debe ser una imagen PNG": "The map snapshot must be a PNG image",
  "La foto del mapa es demasiado grande (máximo 32 MB)": "The map snapshot is too big (max 32 MB)",
  "La escala de la foto debe ser un número mayor que cero": "The snapshot scale must be a number greater than zero",
  "No existe esa foto del mapa": "That map snapshot doesn’t exist",

  // core/db/sql.mjs
  "Otro programa está usando la base de datos de la app. Ciérralo y vuelve a intentarlo.": "Another program is using the app’s database. Close it and try again.",
  "Una parte de tus datos está dañada y no se puede leer.": "Part of your data is damaged and can’t be read.",
  "No queda espacio para guardar. Libera espacio y vuelve a intentarlo: lo que ya tenías sigue igual.": "There’s no space left to save. Free up some space and try again: what you already had is unchanged.",
  "El archivo de tus datos está dañado y no se puede leer.": "Your data file is damaged and can’t be read.",
  "transaction() no acepta funciones asíncronas": "transaction() doesn’t accept async functions",

  // core/db/transfer.mjs
  "Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo": "Choose whether to add the file as a new world or merge it with one of yours",
  "No existe el mundo con el que quieres unir el archivo": "The world you want to merge the file with doesn’t exist",
  "No se puede unir con «{name}»: tiene otra semilla. Solo se unen mundos con la misma semilla.": "Can’t merge with “{name}”: it has a different seed. Only worlds with the same seed can be merged.",

  // core/db/validate.mjs
  "{label}: faltan los datos": "{label}: the data is missing",
  "{label}: el campo \"{key}\" no se puede guardar": "{label}: the field \"{key}\" can’t be saved",
  "{label}: \"{value}\" no es una opción válida (puede ser: {allowed})": "{label}: \"{value}\" isn’t a valid option (it can be: {allowed})",
  "{label}: falta este dato": "{label}: this is missing",
  "{label}: hay demasiado texto (máximo {max} caracteres)": "{label}: there’s too much text (max {max} characters)",
  "{label}: debe ser texto": "{label}: must be text",
  "{label}: debe ser un número entero": "{label}: must be a whole number",
  "{label}: debe ser sí o no": "{label}: must be yes or no",
  "La semilla debe ser un número entero": "The seed must be a whole number",
  "La semilla no cabe en 64 bits": "The seed doesn’t fit in 64 bits",
  "Versión del juego no válida: \"{value}\". Ejemplo: 1.21.132": "Invalid game version: \"{value}\". Example: 1.21.132",
  "Falta la versión de generación": "The generation version is missing",
  "Versión de generación no válida: \"{value}\"": "Invalid generation version: \"{value}\"",
  "{label}: debe ser una fecha ISO 8601": "{label}: must be an ISO 8601 date",

  // core/db/world-files.mjs
  "Con las fotos de los marcadores, el archivo pesa demasiado. Expórtalo sin ellas.": "With the marker photos, the file is too large. Export it without them.",
  "Lo hizo una versión más nueva de la app: usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas para importarlo.": "It was made by a newer version of the app: it uses generation {unknown}, which this version doesn’t know yet. Update Bedrock Atlas to import it.",
  "No se pudo importar el archivo ({message}). Tus datos quedaron como estaban.": "Couldn’t import the file ({message}). Your data stayed as it was.",

  // core/db/worlds.mjs
  "Plataforma": "Platform",
  "Carpeta del mundo": "World folder",
  "Mapa descargado": "Downloaded map",
  "Fecha de apertura": "Date opened",
  "Cambios del mundo": "World changes",
  "Ese mundo de la PC ya está en tus mundos": "That world from this PC is already in your worlds",

  // core/photos/format.mjs
  "La foto debe ser una imagen WebP o JPEG": "The photo must be a WebP or JPEG image",
  "La foto pesa demasiado (máximo {max} MB)": "The photo is too large ({max} MB maximum)",
  "Fotos del marcador: los datos no son válidos": "Marker photos: the data isn’t valid",
  "Un marcador puede tener hasta {max} fotos": "A marker can have up to {max} photos",

  // core/real-map/build.mjs
  "Este mundo es demasiado grande para guardar su mapa real.": "This world is too big to save its real map.",
  "Esta copia no tiene nada construido ni explorado en la superficie.": "This copy has nothing built or explored on the surface.",

  // core/real-map/format.mjs
  "Este mapa real se guardó con una versión más nueva de la app. Actualízala para verlo.": "This real map was saved with a newer version of the app. Update the app to see it.",

  // core/real-map/leveldb.mjs
  "La copia del mundo está dañada o incompleta.": "The copy of the world is damaged or incomplete.",

  // core/sync/folder-port.mjs
  "Bedrock Atlas ya no tiene permiso para usar la carpeta de sincronización. Elígela otra vez en Ajustes.": "Bedrock Atlas no longer has permission to use the sync folder. Choose it again in Settings.",
  "No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez en Ajustes.": "The sync folder can’t be found. If you moved or renamed it, choose it again in Settings.",
  "La nube todavía está cargando la carpeta de sincronización. Se vuelve a intentar solo.": "The cloud is still loading the sync folder. It will retry on its own.",
  "La nube no pudo mostrar la carpeta de sincronización completa. Revisa tu conexión: se vuelve a intentar solo.": "The cloud couldn’t show the whole sync folder. Check your connection: it will retry on its own.",
  "La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.": "The sync folder took too long to respond. It will retry on its own.",
  "La carpeta no dejó guardar el archivo. Elige otra.": "The folder didn’t let the app save the file. Choose another one.",
  "La app donde está la carpeta no respondió bien. Se vuelve a intentar solo.": "The app that holds the folder didn’t respond properly. It will retry on its own.",
  "No se pudo usar la carpeta de sincronización.": "Couldn’t use the sync folder.",
  "El archivo desapareció mientras se leía. Se vuelve a intentar solo.": "The file disappeared while being read. It will retry on its own.",
  "El archivo tardó demasiado en abrirse (puede que la nube lo esté bajando). Se vuelve a intentar solo.": "The file took too long to open (the cloud may be downloading it). It will retry on its own.",
  "El archivo es demasiado grande.": "The file is too big.",
  "El archivo está dañado (no es texto).": "The file is damaged (it isn’t text).",
  "No se pudo leer el archivo.": "Couldn’t read the file.",
  "No se pudo leer la carpeta de sincronización.": "Couldn’t read the sync folder.",
  "Todavía no se pudo leer lo que este dispositivo había guardado. {problem}": "What this device had saved couldn’t be read yet. {problem}",
  "No se pudo guardar en la carpeta de sincronización.": "Couldn’t save to the sync folder.",

  // core/sync/format.mjs
  "El archivo es demasiado grande para ser de sincronización.": "The file is too big to be a sync file.",
  "El archivo está dañado.": "The file is damaged.",
  "El archivo está incompleto o dañado. Si todavía se está bajando, se arregla solo.": "The file is incomplete or damaged. If it’s still downloading, it fixes itself.",
  "El archivo no es de sincronización de Bedrock Atlas.": "The file isn’t a Bedrock Atlas sync file.",
  "Lo escribió una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas en este dispositivo.": "It was written by a newer version of the app (format {format}). Update Bedrock Atlas on this device.",
  "El archivo no dice de qué dispositivo es.": "The file doesn’t say which device it’s from.",
  "El archivo dice ser de otro dispositivo: puede ser una copia hecha a mano.": "The file says it’s from another device: it may be a copy made by hand.",
  "El archivo está incompleto: falta la lista de borrados (\"deleted\").": "The file is incomplete: the list of deletions (\"deleted\") is missing.",
  "El archivo tiene un error en el mundo {n} («{name}»)": "The file has an error in world {n} (“{name}”)",
  "El archivo tiene un error en el mundo {n}": "The file has an error in world {n}",
  "Hay dos mundos con el mismo id": "There are two worlds with the same id",
  "Id del mundo": "World id",
  "Hay dos marcas de la misma estructura": "There are two marks for the same structure",
  "Hay dos marcadores con el mismo id": "There are two markers with the same id",
  "Fecha de borrado": "Deletion date",
  "El archivo tiene un error en el mundo borrado {n}": "The file has an error in deleted world {n}",
  "Id del marcador": "Marker id",
  "El archivo tiene un error en el marcador borrado {n}": "The file has an error in deleted marker {n}",
  "El archivo tiene un error en la marca borrada {n}": "The file has an error in deleted mark {n}",
  "Fecha del archivo": "File date",
  "Los datos del archivo no son válidos": "The file’s data isn’t valid",
  "Los otros ids del mundo deben ser una lista": "The world’s other ids must be a list",
  "Otro id del mundo": "Another world id",
  "El mundo tiene demasiados ids": "The world has too many ids",
  "Fecha de la plataforma": "Platform date",
  "Fecha de creación": "Creation date",
  "Fecha de cambio": "Change date",
  "{label}: no es un id válido": "{label}: not a valid id",

  // core/sync/google-drive.mjs
  "Bedrock Atlas ya no tiene permiso para usar tu Google Drive. Toca «Conectar con Google» otra vez en Ajustes.": "Bedrock Atlas no longer has permission to use your Google Drive. Tap “Connect with Google” again in Settings.",
  "No se pudo llegar a Google Drive. Revisa tu conexión: se vuelve a intentar solo.": "Couldn’t reach Google Drive. Check your connection: it will retry on its own.",
  "Google Drive no está respondiendo bien. Se vuelve a intentar solo.": "Google Drive isn’t responding properly. It will retry on its own.",
  "Tu Google Drive está lleno. Libera espacio para que se guarden tus cambios.": "Your Google Drive is full. Free up space so your changes can be saved.",
  "La sincronización con Google no está disponible por ahora. Mientras tanto, puedes usar una carpeta compartida.": "Sync with Google isn’t available right now. In the meantime, you can use a shared folder.",
  "El archivo ya no está en Google Drive.": "The file is no longer in Google Drive.",

  // core/sync/photo-sync.mjs
  "Una foto llegó incompleta o dañada. Se vuelve a pedir sola.": "A photo arrived incomplete or damaged. It will be requested again on its own.",
  "Una foto se guardó con una versión más nueva de la app. Actualízala para verla.": "A photo was saved with a newer version of the app. Update the app to see it.",
  "No queda espacio en este dispositivo para guardar las fotos.": "There’s no space left on this device to save the photos.",
  "No se pudo guardar una foto en este dispositivo.": "A photo couldn’t be saved on this device.",
  "Una foto de este dispositivo está dañada y no se puede mandar.": "A photo on this device is damaged and can’t be sent.",
  "No hay espacio en tu Google Drive para las fotos. Libera espacio y se mandan solas.": "There’s no space in your Google Drive for the photos. Free up space and they will be sent on their own.",
  "No se pudieron pasar las fotos de tus marcadores.": "The photos of your markers couldn’t be transferred.",

  // core/sync/port-sync.mjs
  "Aquí solo se puede sincronizar con Google.": "Here you can only sync with Google.",
  "Elige la carpeta con el botón «Elegir carpeta…».": "Choose the folder with the “Choose folder…” button.",
  "No se pudo revisar la carpeta.": "Couldn’t check the folder.",
  "Bedrock Atlas no tiene permiso para usar esa carpeta. Elígela otra vez.": "Bedrock Atlas doesn’t have permission to use that folder. Choose it again.",
  "No se pudo revisar la carpeta de sincronización.": "Couldn’t check the sync folder.",
  "No se pudo hacer la copia de seguridad interna.": "Couldn’t make the internal safety copy.",
  "La sincronización está apagada: primero conecta Google o elige una carpeta.": "Sync is off: first connect Google or choose a folder.",

  // core/sync/real-map-sync.mjs
  "Un archivo del mapa real llegó incompleto o dañado. Se vuelve a pedir solo.": "A file of the real map arrived incomplete or damaged. It will be requested again on its own.",
  "No queda espacio en este dispositivo para guardar el mapa real.": "There’s no space left on this device to save the real map.",
  "No se pudo guardar el mapa real en este dispositivo.": "Couldn’t save the real map on this device.",
  "Al mapa real todavía le faltan archivos por llegar. Se vuelve a intentar solo.": "Some files of the real map haven’t arrived yet. It will retry on its own.",
  "No hay espacio en tu Google Drive para el mapa real. Libera espacio y se manda solo.": "There’s no space in your Google Drive for the real map. Free up space and it will be sent on its own.",
  "No se pudo pasar el mapa real.": "Couldn’t transfer the real map.",

  // core/sync/round.mjs
  "Usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas en este dispositivo.": "It uses generation {unknown}, which this version doesn’t know yet. Update Bedrock Atlas on this device.",
  "«{name}»": "“{name}”",
  "El mundo {name} no se unió: aquí ya hay uno con el mismo id y otra semilla. Lo demás sí se sincroniza.": "World {name} wasn’t merged: there’s already one here with the same id and a different seed. Everything else does sync.",
  "Los mundos {names} no se unieron: aquí ya hay otros con los mismos ids y otra semilla. Lo demás sí se sincroniza.": "Worlds {names} weren’t merged: there are already others here with the same ids and a different seed. Everything else does sync.",
  "No se pudo hacer la copia de seguridad.": "Couldn’t make the safety copy.",
  "No se sincronizó para no arriesgar tus datos. {problem}": "Didn’t sync, to avoid risking your data. {problem}",

  // core/worlds/atlas-file.mjs
  "Este archivo no es de Bedrock Atlas.": "This isn’t a Bedrock Atlas file.",
  "El archivo es demasiado grande para ser de Bedrock Atlas.": "The file is too big to be a Bedrock Atlas file.",
  "Este archivo no es de Bedrock Atlas. No se pudo leer: o es otro tipo de archivo o está incompleto.": "This file isn’t from Bedrock Atlas. Couldn’t read it: it’s either another kind of file or it’s incomplete.",
  "Lo hizo una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas para importarlo.": "It was made by a newer version of the app (format {format}). Update Bedrock Atlas to import it.",
  "Fecha de exportación": "Export date",
  "Los datos del mundo no son válidos": "The world data isn’t valid",
  "El archivo tiene un error en la foto {n}": "The file has an error in snapshot {n}",
  "El archivo tiene un error en la foto de marcador {n}": "The file has an error in marker photo {n}",
  "Hay dos fotos con el mismo id": "There are two photos with the same id",
  "El archivo tiene un error en la marca {n} ({type})": "The file has an error in mark {n} ({type})",
  "El archivo tiene un error en la marca {n}": "The file has an error in mark {n}",
  "El archivo tiene un error en el marcador {n} («{name}»)": "The file has an error in marker {n} (“{name}”)",
  "El archivo tiene un error en el marcador {n}": "The file has an error in marker {n}",
  "La semilla debe ser un número entero de 64 bits escrito como texto (por ejemplo \"-1835621934\").": "The seed must be a 64-bit whole number written as text (for example \"-1835621934\").",
  "La semilla no cabe en 64 bits.": "The seed doesn’t fit in 64 bits.",
  "Una estructura movida necesita sus coordenadas X y Z reales": "A moved structure needs its real X and Z coordinates",
  "El id del marcador no es válido": "The marker id isn’t valid",
  "El id de la foto no es válido": "The photo id isn’t valid",
  "La imagen de la foto está dañada": "The snapshot image is damaged",
  "Fecha de la foto": "Snapshot date",
  "El archivo está incompleto: falta la lista \"{key}\".": "The file is incomplete: the \"{key}\" list is missing.",
  "Faltan los datos": "The data is missing",
  "{label}: la fecha no es posible": "{label}: that date isn’t possible",
  "{name} (importado)": "{name} (imported)",
  "{name} (importado {n})": "{name} (imported {n})",

  // core/worlds/leveldat.mjs
  "level.dat truncado o dañado": "level.dat truncated or damaged",
  "level.dat con un largo negativo": "level.dat with a negative length",
  "level.dat tiene demasiados datos para ser de un mundo": "level.dat has too much data to belong to a world",
  "Tipo NBT desconocido: {type}": "Unknown NBT type: {type}",
  "level.dat no empieza con un compound NBT": "level.dat doesn’t start with an NBT compound",
  "level.dat sin RandomSeed": "level.dat has no RandomSeed",

  // core/worlds/player.mjs
  "No se entendió dónde te quedaste en este mundo.": "Couldn’t tell where you left off in this world.",

  // core/zones/area.mjs
  "El radio de una zona va de 1 a {max} bloques": "A zone’s radius goes from 1 to {max} blocks",
  "Zona: los datos no son válidos": "Zone: the data isn’t valid",
  "Una zona puede tener hasta {max} esquinas": "A zone can have up to {max} corners",
  "La zona es demasiado grande: cada esquina puede estar hasta a {max} bloques de su marcador": "The zone is too large: each corner can be up to {max} blocks away from its marker",
  "Una zona necesita al menos 3 esquinas distintas": "A zone needs at least 3 different corners",
  "La zona no encierra nada: mueve una de sus esquinas": "The zone doesn’t enclose anything: move one of its corners",

  // platform/desktop/backups.mjs
  "la copia quedó dañada": "the copy came out damaged",
  "Ese respaldo no es válido": "That backup isn’t valid",
  "Ese respaldo ya no está en la carpeta": "That backup is no longer in the folder",

  // platform/desktop/bedrock-worlds.mjs
  "El level.dat es demasiado grande para ser de un mundo.": "The level.dat is too large to belong to a world.",
  "No se pudo leer la carpeta de mundos del juego ({unreadable}). Revisa que tengas permiso para abrirla.": "Couldn’t read the game’s worlds folder ({unreadable}). Check that you have permission to open it.",

  // platform/desktop/database.mjs
  "El archivo de tus datos (atlas.db) está dañado.": "Your data file (atlas.db) is damaged.",
  "No se pudo abrir el respaldo: {message}": "Couldn’t open the backup: {message}",
  "El archivo no es un respaldo de Bedrock Atlas o está dañado": "The file isn’t a Bedrock Atlas backup or it’s damaged",
  "El respaldo está dañado": "The backup is damaged",
  "Ahora no se puede leer ese respaldo: otro programa lo tiene abierto o la nube todavía no lo baja. Inténtalo en un rato.": "That backup can’t be read right now: another program has it open or the cloud hasn’t downloaded it yet. Try again in a while.",

  // platform/desktop/folders.mjs
  "No guardamos archivos en la carpeta de mundos del juego. Elige otra, por ejemplo una de OneDrive o Documentos.": "We don’t save files in the game’s worlds folder. Choose another one, for example one in OneDrive or Documents.",

  // platform/desktop/google-auth.mjs
  "Falta el permiso: en la página de Google, deja marcada la casilla para que Bedrock Atlas guarde sus datos en tu Drive.": "Permission is missing: on Google’s page, leave the box checked so Bedrock Atlas can save its data in your Drive.",
  "Se acabó el tiempo para dar el permiso en el navegador. Vuelve a tocar «Conectar con Google».": "Time ran out to grant permission in the browser. Tap “Connect with Google” again.",
  "Google no aceptó la conexión. Vuelve a intentar en un rato.": "Google didn’t accept the connection. Try again in a bit.",
  "Tu sistema no puede guardar el permiso de forma segura, así que no se guardó. Puedes sincronizar con una carpeta compartida.": "Your system can’t store the permission securely, so it wasn’t saved. You can sync with a shared folder.",
  "No se conectó": "Not connected",
  "Puedes cerrar esta pestaña y volver a Bedrock Atlas.": "You can close this tab and go back to Bedrock Atlas.",
  "Ya puedes cerrar esta pestaña y volver a Bedrock Atlas.": "You can now close this tab and go back to Bedrock Atlas.",
  "No se pudo abrir el navegador. Vuelve a intentar.": "Couldn’t open the browser. Try again.",

  // platform/desktop/real-map/read.mjs
  "Se canceló la lectura de la copia.": "Reading the copy was canceled.",
  "No se pudo leer la copia del mundo.": "Couldn’t read the copy of the world.",
  "En esa carpeta hay varios mundos. Elige la carpeta de uno.": "There are several worlds in that folder. Choose the folder of just one.",
  "Esa carpeta no es de un mundo de Bedrock. Elige la que tiene adentro «db» y «level.dat».": "That folder isn’t from a Bedrock world. Choose the one that has “db” and “level.dat” inside.",
  "Este mundo se guardó con una versión muy vieja del juego. Ábrelo una vez en Minecraft para que se actualice y prueba otra vez.": "This world was saved with a very old version of the game. Open it once in Minecraft so it updates, then try again.",
  "No se pudo leer este mundo. Si lo tienes abierto en Minecraft, ciérralo y prueba otra vez.": "Couldn’t read this world. If you have it open in Minecraft, close it and try again.",

  // platform/desktop/real-map/reading.mjs
  "Falta la carpeta o el archivo del mundo": "The world’s folder or file is missing",
  "Ya se está leyendo otra copia. Espera a que termine.": "Another copy is already being read. Wait until it finishes.",

  // platform/desktop/real-map/world-db.mjs
  "No se pudo leer la copia: otro programa la está usando. Si tienes ese mundo abierto en Minecraft, ciérralo y prueba otra vez.": "Couldn’t read the copy: another program is using it. If you have that world open in Minecraft, close it and try again.",

  // platform/desktop/real-map/zip.mjs
  "Ese archivo no es una copia de un mundo de Bedrock, o está dañado. Elige un .mcworld.": "That file isn’t a copy of a Bedrock world, or it’s damaged. Choose an .mcworld file.",
  "No hay espacio en el disco para abrir ese archivo: hacen falta {size} GB libres por un momento.": "There’s not enough disk space to open that file: {size} GB free are needed for a moment.",

  // platform/desktop/recovery.mjs
  "Otro programa tiene abierto {dbPath}. Ciérralo y vuelve a abrir Bedrock Atlas. No se cambió nada.": "Another program has {dbPath} open. Close it and open Bedrock Atlas again. Nothing was changed.",
  "No se pudieron recuperar tus datos: {message}. No se cambió nada.": "Couldn’t recover your data: {message}. Nothing was changed.",

  // platform/desktop/services.mjs
  "Falta la carpeta de datos de la app": "The app’s data folder is missing",
  "La base de datos está cerrada": "The database is closed",
  "No se encuentra la carpeta de respaldos. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.": "The backup folder can’t be found. If you moved or renamed it, choose it again. If it’s in the cloud or on another drive, check that it’s connected.",
  "Una parte de tus datos está dañada y ya no se pueden respaldar. Cierra Bedrock Atlas y vuelve a abrirlo: te va a ofrecer restaurar el último respaldo sano.": "Part of your data is damaged and can no longer be backed up. Close Bedrock Atlas and open it again: it will offer to restore the latest healthy backup.",
  "No se pudo hacer el respaldo en {target}: {why}": "Couldn’t save the backup to {target}: {why}",
  "El respaldo se hizo, pero no se pudieron guardar todas las fotos de tus marcadores: {why}": "The backup was made, but not all the photos of your markers could be saved: {why}",
  "Ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja.": "It can’t be read right now: another program has it open or the cloud hasn’t downloaded it yet.",
  "El archivo está dañado y no se puede restaurar.": "The file is damaged and can’t be restored.",
  "Cierra Bedrock Atlas y vuelve a abrirlo. Hay una copia de todo como estaba en {path}.": "Close Bedrock Atlas and open it again. There’s a copy of everything as it was at {path}.",
  "Cierra Bedrock Atlas y vuelve a abrirlo.": "Close Bedrock Atlas and open it again.",
  "Tus datos quedaron como estaban.": "Your data stayed as it was.",
  "Lo que tenías antes está en el respaldo «Antes de restaurar».": "What you had before is in the “Before restoring” backup.",
  "Ese archivo no es un respaldo de Bedrock Atlas": "That file isn’t a Bedrock Atlas backup",
  "Ese respaldo es de una versión más nueva de la app. Actualízala para poder restaurarlo.": "That backup is from a newer version of the app. Update it to restore it.",
  "Ese respaldo usa la generación {unknown}, que esta versión de la app todavía no conoce. Actualiza Bedrock Atlas para poder restaurarlo.": "That backup uses generation {unknown}, which this version of the app doesn’t know yet. Update Bedrock Atlas to restore it.",
  "Otro programa tiene abierto el archivo de tus datos (atlas.db). Ciérralo y vuelve a intentarlo.": "Another program has your data file (atlas.db) open. Close it and try again.",
  "No se pudo restaurar el respaldo.": "Couldn’t restore the backup.",
  "No está el archivo de tus datos (atlas.db).": "Your data file (atlas.db) is missing.",
  "La generación \"{name}\" no existe. Elige una de la lista.": "Generation \"{name}\" doesn’t exist. Pick one from the list.",
  "Mundo: faltan los datos": "World: the data is missing",
  "Falta la semilla": "The seed is missing",
  "No se borró «{name}»: antes de borrar un mundo se guarda un respaldo y no se pudo. {message}": "“{name}” wasn’t deleted: a backup is saved before deleting a world and it couldn’t be. {message}",
  "Esta versión de la app no se puede conectar con Google. Usa una carpeta compartida.": "This version of the app can’t connect to Google. Use a shared folder.",
  "Elige una carpeta completa para los respaldos": "Choose a full folder path for backups",
  "No se pudo usar esa carpeta: {message}": "Couldn’t use that folder: {message}",
  "Falta dónde guardar el archivo": "Where to save the file is missing",
  "Elige la carpeta completa donde guardar el archivo": "Choose the full folder path where to save the file",
  "No existe la carpeta {target}": "The folder {target} doesn’t exist",
  "Elige una carpeta completa para sincronizar": "Choose a full folder path to sync",
  "Elige una carpeta fuera de los datos de la app, por ejemplo una de OneDrive o Google Drive.": "Choose a folder outside the app’s data, for example one in OneDrive or Google Drive.",
  "No se pudo usar esa carpeta. Elige otra donde puedas guardar archivos.": "Couldn’t use that folder. Choose another where you can save files.",
  "Falta el archivo": "The file is missing",
  "No se encontró el archivo. Puede que se haya movido o borrado.": "The file wasn’t found. It may have been moved or deleted.",
  "Eso no es un archivo": "That isn’t a file",

  // platform/desktop/sync-folder.mjs
  "No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.": "The sync folder can’t be found. If you moved or renamed it, choose it again. If it’s in the cloud or on another drive, check that it’s connected.",
  "El archivo está ocupado: puede que la nube lo esté subiendo o bajando. Se vuelve a intentar solo.": "The file is busy: the cloud may be uploading or downloading it. It will retry on its own.",
  "No se pudo leer la carpeta de sincronización. Se vuelve a intentar solo.": "Couldn’t read the sync folder. It will retry on its own.",
  "No se pudo guardar en la carpeta de sincronización. Se vuelve a intentar solo.": "Couldn’t save to the sync folder. It will retry on its own.",
  "No queda espacio para guardar en la carpeta de sincronización.": "There’s no space left to save in the sync folder.",
  "En la carpeta de sincronización no se puede guardar: es de solo lectura.": "Can’t save to the sync folder: it’s read-only.",
  "Windows no deja abrir la carpeta de sincronización. Revisa que tengas permiso o elige otra.": "Windows won’t let the sync folder open. Check that you have permission or choose another one.",
  "No se pudo guardar en la carpeta de sincronización: otro programa tiene ocupado el archivo (casi siempre es la nube mientras lo sube). Se vuelve a intentar solo.": "Couldn’t save to the sync folder: another program is using the file (almost always the cloud while uploading it). It will retry on its own.",
  "No se pudo guardar {target}: {message}": "Couldn’t save {target}: {message}",
  "No se pudo leer el archivo. Se vuelve a intentar solo.": "Couldn’t read the file. It will retry on its own.",
  "Todavía no se pudo leer lo que este dispositivo había guardado en la carpeta. {problem}": "What this device had saved in the folder couldn’t be read yet. {problem}",

  // platform/mobile/db-worker.mjs
  "Dentro de la app, en este teléfono": "Inside the app, on this phone",

  // platform/mobile/host.mjs
  "Operación desconocida: {op}": "Unknown operation: {op}",
  "El teléfono tardó demasiado en responder. Se vuelve a intentar solo.": "The phone took too long to respond. It will retry on its own.",
  "No se pudo enviar el pedido ({op}): {message}": "Couldn’t send the request ({op}): {message}",
  "La carpeta de sincronización solo se puede usar en la app del teléfono.": "The sync folder can only be used in the phone app.",

  // platform/mobile/services.mjs
  "En el teléfono no se buscan mundos de la PC. Agrega el mundo escribiendo su semilla.": "The phone app doesn’t search for PC worlds. Add the world by entering its seed.",
  "En el teléfono no se pueden leer copias de mundos. Lee la copia en la app de la PC: el mapa llega aquí con la sincronización.": "Copies of worlds can’t be read on the phone. Read the copy in the PC app: the map gets here through sync.",
  "Exportar e importar archivos .atlas.json todavía no está en el teléfono. Hazlo desde la app de la PC.": "Exporting and importing .atlas.json files isn’t on the phone yet. Do it from the PC app.",
  "Los respaldos en una carpeta solo están en la app de la PC. En el teléfono tus datos se guardan dentro de la app.": "Backups to a folder are only in the PC app. On the phone your data is saved inside the app.",
  "En el teléfono solo se elige la carpeta de sincronización (Ajustes → Sincronización).": "On the phone you can only choose the sync folder (Settings → Sync).",
  "En el teléfono no hay explorador de archivos.": "There’s no file explorer on the phone.",
  "Conectar con Google solo funciona en la app del teléfono.": "Connect with Google only works in the phone app.",
  "La app del teléfono se actualiza instalando la versión nueva.": "The phone app is updated by installing the new version.",
  "En el teléfono no hay ventana compañera. Ábrela en la app de la PC.": "The phone app doesn’t have a companion window. Open it in the PC app.",
  "Almacenamiento privado de la app": "App’s private storage",
  "Falta la base de datos": "The database is missing",
  "Esto no está en la versión web de la app.": "This isn’t in the web version of the app.",
  "Teléfono": "Phone",
  "Tus datos son de una versión más nueva de la app. Actualízala para abrirlos.": "Your data is from a newer version of the app. Update it to open it.",
  "No se borró «{name}»: antes de borrar un mundo se guarda una copia y no se pudo. {message}": "“{name}” wasn’t deleted: a copy is saved before deleting a world and it couldn’t be. {message}",
  "Esta función no está disponible ({name}).": "This feature isn’t available ({name}).",

  // platform/mobile/sqlite.mjs
  "No se puede guardar el valor {n} de la consulta ({type})": "Can’t save value {n} of the query ({type})",
  "Bedrock Atlas ya está abierta en otra ventana o pestaña. Ciérrala y toca «Reintentar». Si no ves otra, cierra la app por completo y vuelve a abrirla.": "Bedrock Atlas is already open in another window or tab. Close it and tap “Retry”. If you don’t see another one, close the app completely and open it again.",
  "No se pudo abrir el almacenamiento de la app: {message}": "Couldn’t open the app’s storage: {message}",
  "Este teléfono no permite guardar la base de datos (falta OPFS en el WebView). Actualiza \"Android System WebView\" desde la Play Store.": "This phone can’t save the database (the WebView is missing OPFS). Update \"Android System WebView\" from the Play Store.",
  "Copia de seguridad desconocida: \"{kind}\"": "Unknown safety copy: \"{kind}\"",
  "No se pudo hacer la copia de seguridad interna: {message}": "Couldn’t make the internal safety copy: {message}",

  // platform/mobile/sync-folder.mjs
  "Tarjeta SD": "SD card",
  "La sincronización solo funciona en la app del teléfono (aquí no está el selector de carpetas).": "Sync only works in the phone app (there’s no folder picker here).",

  // platform/web/db-worker.mjs
  "Dentro del navegador, en este dispositivo": "Inside the browser, on this device",

  // platform/web/storage.mjs
  "Bedrock Atlas ya está abierta en otra pestaña o ventana. Para no mezclar tus datos, solo se usa en una a la vez: cierra la otra y toca «Reintentar».": "Bedrock Atlas is already open in another tab or window. To keep your data from getting mixed up, it runs in one at a time: close the other one and tap “Retry”.",
  "Este navegador no deja guardar tus datos aquí. Si es una ventana privada, abre la página en una normal. Si no, actualiza el navegador: en el iPhone hace falta iOS 16.4 o más nuevo.": "This browser doesn’t allow saving your data here. If this is a private window, open the page in a regular one. Otherwise, update the browser: iPhone needs iOS 16.4 or newer.",
  "No queda espacio para guardar, así que esto no se guardó. Libera espacio en el dispositivo y vuelve a intentarlo: lo que ya tenías sigue igual.": "There’s no space left, so this wasn’t saved. Free up space on the device and try again: what you already had is unchanged.",
  "El dispositivo no tiene espacio, y la app necesita un poco para abrir tus datos. No se borró nada: libera espacio y toca «Reintentar».": "The device is out of space, and the app needs a little to open your data. Nothing was deleted: free up space and tap “Retry”.",
  "El navegador cerró el acceso a tus datos y no se pudieron volver a abrir. No se borró nada: cierra Bedrock Atlas por completo y ábrela otra vez.": "The browser closed access to your data and it couldn’t be reopened. Nothing was deleted: close Bedrock Atlas completely and open it again.",
  "El navegador cerró un momento el acceso a tus datos y esto quizá no se guardó. Ya se abrieron otra vez: revisa y vuelve a intentarlo.": "The browser briefly closed access to your data and this may not have been saved. It’s open again: check and try once more.",

  // ui/src/companion/CompanionApp.jsx
  "Opacidad": "Opacity",
  "Cambiar la opacidad": "Change the opacity",
  "Agrandar la ventana": "Make the window bigger",
  "Hacer chica la ventana": "Make the window small",
  "Cerrar la ventana compañera": "Close the companion window",
  "bloque||junto al número": "block",
  "bloques||junto al número": "blocks",
  "¡Llegaste!": "You’re here!",
  "Otro destino": "New destination",
  "Es aquí. Cruza un portal a la superficie.": "It’s here. Go through a portal to the Overworld.",
  "Es aquí. Cruza un portal al Nether.": "It’s here. Go through a portal to the Nether.",
  "Cuánto llevas del camino": "How far along you are",
  "Elige a dónde vas en «Estoy aquí», en el mapa.": "Choose where you’re going under “I’m here”, on the map.",
  "Los marcadores que hagas también salen aquí.": "Markers you create show up here too.",
  "Hasta {axis} {value}": "To {axis} {value}",
  "Aquí, en el Nether, es X {x}, Z {z}": "In the Nether, this spot is X {x}, Z {z}",
  "Aquí, en la superficie, es X {x}, Z {z}": "In the Overworld, this spot is X {x}, Z {z}",
  "Dejar de escribir": "Stop typing",
  "Lee dónde estás cuando el juego guarda": "Reads where you are when the game saves",
  "El juego está ocupado. {saved}": "The game is busy. {saved}",
  "No se pudo leer. Se intenta otra vez…": "Couldn’t read it. Trying again…",
  "Leyendo tu partida…": "Reading your game…",
  "El juego todavía no guarda dónde estás": "The game hasn’t saved where you are yet",
  "Seguir mi partida": "Follow my game",
  "Escribir dónde estoy": "Enter where I am",
  "Agrega un mundo en Bedrock Atlas para ver aquí hacia dónde caminar.": "Add a world in Bedrock Atlas to see which way to walk here.",
  "¿Dónde estás? Prende «Seguir mi partida» o escribe tu X y tu Z.": "Where are you? Turn on “Follow my game” or enter your X and Z.",
  "¿Dónde estás? Escribe la X y la Z que ves en el juego.": "Where are you? Enter the X and Z you see in the game.",

  // ui/src/companion/follow.mjs
  "Guardado hace {seconds} s": "Saved {seconds} s ago",
  "Guardado {when}": "Saved {when}",

  // ui/src/screens/seeds/IdeaCards.jsx
  "Toca una idea y la busco": "Tap an idea and I’ll look for it",

  // ui/src/screens/seeds/SeedFinder.jsx
  "Cualquiera||tamaño de isla": "Any",
  "Chica||tamaño de isla": "Small",
  "Empiezas en una isla chica": "You start on a small island",
  "Mediana||tamaño de isla": "Medium",
  "Empiezas en una isla mediana": "You start on a medium island",
  "Grande||tamaño de isla": "Large",
  "Empiezas en una isla grande": "You start on a large island",
  "Copiar la semilla {seed}": "Copy the seed {seed}",
  "Mide unos {distance} de largo": "About {distance} long",
  "En el mar": "In the sea",
  "En la isla": "On the island",
  "Agregar la semilla {seed} y ver su mapa": "Add the seed {seed} and see its map",
  "Buscando… {n} encontrada de {checked} revisadas.": "Searching… {n} found out of {checked} checked.",
  "Buscando… {n} encontradas de {checked} revisadas.": "Searching… {n} found out of {checked} checked.",
  "Buscando… {checked} semillas revisadas.": "Searching… {checked} seeds checked.",
  "{n} semilla encontrada de {checked} revisadas.": "{n} seed found out of {checked} checked.",
  "{n} semillas encontradas de {checked} revisadas.": "{n} seeds found out of {checked} checked.",
  "{n} semilla encontrada de {checked} revisadas. Primero, las que tienen todo más cerca.": "{n} seed found out of {checked} checked. The ones with everything closest come first.",
  "{n} semillas encontradas de {checked} revisadas. Primero, las que tienen todo más cerca.": "{n} seeds found out of {checked} checked. The ones with everything closest come first.",
  "Ninguna de {checked} semillas empieza en una isla así. Pide menos cosas, más lejos del spawn u otro tamaño de isla.": "None of {checked} seeds starts on an island like that. Ask for fewer things, farther from spawn, or another island size.",
  "Ninguna de {checked} semillas tiene todo eso tan cerca. Pide menos cosas, o más lejos del spawn.": "None of {checked} seeds has all of that so close. Ask for fewer things, or farther from spawn.",
  "Búsqueda detenida: {checked} semillas revisadas.": "Search stopped: {checked} seeds checked.",
  "Di qué quieres cerca del spawn, donde empieza tu mundo, y pruebo semillas hasta encontrar algunas. Todo se calcula en este dispositivo, sin internet.": "Say what you want near spawn, where your world starts, and I’ll try seeds until I find some. Everything is calculated on this device, without internet.",
  "Qué quieres cerca del spawn": "What you want near spawn",
  "Qué quieres en la isla": "What you want on the island",
  "Aquí solo sale lo de la superficie: prueba con otro nombre.": "Only what’s in the Overworld shows up here: try another name.",
  "Se pueden pedir hasta {max} cosas a la vez.": "You can ask for up to {max} things at once.",
  "Bloques desde el spawn, como mucho": "Blocks from spawn, at most",
  "Dónde empiezas": "Where you start",
  "Donde sea": "Anywhere",
  "En una isla": "On an island",
  "Tamaño de la isla": "Island size",
  "Una chica mide hasta unos {small} bloques de largo; una grande, más de {large}.": "A small one is up to about {small} blocks long; a large one, more than {large}.",
  "Todo sale en la misma isla. Lo del mar, como naufragios y monumentos, se busca alrededor.": "Everything is on the same island. Sea things, like shipwrecks and monuments, are searched for around it.",
  "Falta decir qué quieres cerca o que empiezas en una isla.": "Say what you want nearby, or that you start on an island.",
  "Detener": "Stop",
  "Buscar más": "Find more",
  "Semillas encontradas": "Seeds found",
  "Cambiaste lo que pides: toca «Buscar» para buscar otra vez.": "You changed what you’re asking for: tap “Search” to search again.",
  "Semilla {seed} copiada": "Seed {seed} copied",
  "El spawn y el terreno son aproximados: en el juego puedes aparecer a unos bloques de donde dice el mapa. Las semillas sirven para la versión {version}, a {near} o menos del spawn.": "Spawn and terrain are approximate: in the game you may appear a few blocks from where the map says. These seeds are for version {version}, within {near} of spawn.",
  "Aquí salen las semillas. Son números cortos, fáciles de escribir en cualquier plataforma.": "The seeds show up here. They’re short numbers, easy to type on any platform.",
};
