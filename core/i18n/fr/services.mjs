// Datos, respaldos, sincronización y mensajes del sistema. Lo ordena `npm run i18n -- --fix`.

export default {
  // app/electron/main.mjs
  "No existe dist-ui/index.html. Compila la interfaz con \"npm run build:ui\".": "dist-ui/index.html n’existe pas. Compilez l’interface avec \"npm run build:ui\".",
  "La ventana de Bedrock Atlas dejó de funcionar": "La fenêtre de Bedrock Atlas a cessé de fonctionner",
  "Lo que ya habías guardado está a salvo. Si vuelve a pasar, cierra otros programas o reinicia la PC.": "Ce que vous aviez déjà enregistré est à l’abri. Si ça se reproduit, fermez d’autres programmes ou redémarrez le PC.",
  "Volver a cargar": "Recharger",
  "Cerrar la app": "Fermer l’appli",
  "Origen no permitido.": "Origine non autorisée.",
  "Algo falló en la app.": "Un problème est survenu dans l’appli.",
  "Esta función todavía no está disponible ({name}).": "Cette fonction n’est pas encore disponible ({name}).",
  "Elige una carpeta": "Choisissez un dossier",
  "Elegir carpeta": "Choisir un dossier",
  "Abrir": "Ouvrir",
  "Falta la ruta del archivo": "Il manque le chemin du fichier",
  "No se pudo abrir Bedrock Atlas": "Impossible d’ouvrir Bedrock Atlas",

  // app/electron/path-guard.mjs
  "Elige otra vez el archivo o la carpeta: la app solo usa los que tú eliges.": "Choisissez à nouveau le fichier ou le dossier : l’appli n’utilise que ceux que vous choisissez.",

  // app/electron/recover-database.mjs
  "Último respaldo sano: {when}, con {worlds} y {markers}.": "Dernière sauvegarde saine : {when}, avec {worlds} et {markers}.",
  "Es de esta PC.": "Elle vient de ce PC.",
  "Es de otra PC («{name}»).": "Elle vient d’un autre PC (« {name} »).",
  "Es de una versión anterior de la app, que no anotaba de qué PC era.": "Elle vient d’une ancienne version de l’appli, qui ne notait pas de quel PC elle venait.",
  "Hay otro respaldo, del {when}, que ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja. Si prefieres ese, cierra la app, espera a que se pueda abrir y vuelve a entrar.": "Il existe une autre sauvegarde, du {when}, illisible pour le moment : un autre programme l’a ouverte ou le cloud ne l’a pas encore téléchargée. Si vous préférez celle-là, fermez l’appli, attendez qu’elle puisse s’ouvrir et revenez.",
  "No está el archivo donde se guardan tus mundos y marcadores:\n{dbPath}": "Le fichier qui contient vos mondes et vos repères est introuvable :\n{dbPath}",
  "Puede pasar si un antivirus lo apartó, si alguien lo borró o si la PC se apagó de golpe. Si lo encuentras, cierra la app y vuelve a ponerlo ahí.": "Cela peut arriver si un antivirus l’a mis à l’écart, si quelqu’un l’a supprimé ou si le PC s’est éteint brusquement. Si vous le retrouvez, fermez l’appli et remettez-le là.",
  "Una parte del archivo donde se guardan tus mundos y marcadores está dañada:\n{dbPath}": "Une partie du fichier qui contient vos mondes et vos repères est endommagée :\n{dbPath}",
  "El archivo donde se guardan tus mundos y marcadores está dañado:\n{dbPath}": "Le fichier qui contient vos mondes et vos repères est endommagé :\n{dbPath}",
  "Puede pasar si la PC se apagó de golpe o si falla el disco. No hemos cambiado ni borrado nada.": "Cela peut arriver si le PC s’est éteint brusquement ou si le disque est défaillant. Nous n’avons rien modifié ni supprimé.",
  "Si tienes respaldos en otra carpeta, elige «Empezar sin datos», pon esa carpeta en Ajustes y restaura uno desde Respaldos.": "Si vous avez des sauvegardes dans un autre dossier, choisissez « Démarrer sans données », indiquez ce dossier dans Paramètres et restaurez-en une depuis Sauvegardes.",
  "Si lo restauras, tus datos vuelven a como estaban ese día. Si sincronizas con otros dispositivos, vuelve a elegir la carpeta en Ajustes.": "Si vous la restaurez, vos données reviennent à leur état de ce jour-là. Si vous synchronisez avec d’autres appareils, choisissez à nouveau le dossier dans Paramètres.",
  "Si lo restauras, tus datos vuelven a como estaban ese día.": "Si vous la restaurez, vos données reviennent à leur état de ce jour-là.",
  "No encontramos tus datos": "Vos données sont introuvables",
  "Una parte de tus datos está dañada": "Une partie de vos données est endommagée",
  "Tus datos están dañados y no se pueden abrir": "Vos données sont endommagées et ne peuvent pas être ouvertes",
  "Restaurar ese respaldo": "Restaurer cette sauvegarde",
  "Abrir así por ahora": "Ouvrir comme ça pour l’instant",
  "Empezar sin datos": "Démarrer sans données",
  "No encontramos ningún respaldo que se pueda abrir. Buscamos en:\n{folders}": "Nous n’avons trouvé aucune sauvegarde qui puisse s’ouvrir. Nous avons cherché dans :\n{folders}",
  "Si restauras o empiezas sin datos, el archivo dañado no se borra: se guarda aparte en\n{aside}": "Si vous restaurez ou démarrez sans données, le fichier endommagé n’est pas supprimé : il est mis de côté dans\n{aside}",

  // app/electron/updater.mjs
  "No se pudo abrir el instalador de la versión nueva. Vuelve a intentarlo más tarde.": "Impossible d’ouvrir l’installateur de la nouvelle version. Réessayez plus tard.",
  "Se cortó la descarga de la versión nueva. Revisa tu conexión a internet y vuelve a buscar.": "Le téléchargement de la nouvelle version a été coupé. Vérifiez votre connexion internet et relancez la recherche.",
  "No se pudo descargar la versión nueva. Vuelve a intentarlo más tarde.": "Impossible de télécharger la nouvelle version. Réessayez plus tard.",
  "No se pudo revisar si hay versiones nuevas: parece que no hay conexión a internet.": "Impossible de vérifier s’il y a une nouvelle version : il semble qu’il n’y ait pas de connexion internet.",
  "Esta instalación no puede buscar versiones nuevas sola. Descarga la última desde la página de versiones e instálala encima: tus datos se quedan.": "Cette installation ne peut pas chercher les nouvelles versions toute seule. Téléchargez la dernière depuis la page des versions et installez-la par-dessus : vos données restent.",
  "No se pudo revisar si hay versiones nuevas: no se encontraron versiones publicadas. Puede que la página de versiones todavía no sea pública.": "Impossible de vérifier s’il y a une nouvelle version : aucune version publiée n’a été trouvée. La page des versions n’est peut-être pas encore publique.",
  "No se pudo revisar si hay versiones nuevas. Vuelve a intentarlo más tarde.": "Impossible de vérifier s’il y a une nouvelle version. Réessayez plus tard.",
  "Las actualizaciones solo funcionan en la app instalada.": "Les mises à jour ne fonctionnent que dans l’appli installée.",
  "Todavía no hay una versión nueva lista para instalar.": "Il n’y a pas encore de nouvelle version prête à installer.",

  // app/mobile/bridge.mjs
  "No se pudo iniciar la parte de la app que guarda tus datos.": "Impossible de démarrer la partie de l’appli qui enregistre vos données.",
  "Algo falló en el teléfono.": "Un problème est survenu sur le téléphone.",
  "No se pudo enviar el pedido ({name}): {message}": "Impossible d’envoyer la demande ({name}) : {message}",

  // app/mobile/folder-access.mjs
  "Android no dejó guardar el permiso para esa carpeta. Elige otra.": "Android n’a pas permis d’enregistrer l’autorisation pour ce dossier. Choisissez-en un autre.",
  "No se pudo abrir el selector de carpetas: {message}": "Impossible d’ouvrir le sélecteur de dossiers : {message}",

  // app/mobile/google-access.mjs
  "Este teléfono no tiene los servicios de Google, o hay que actualizarlos. Puedes sincronizar con una carpeta compartida.": "Ce téléphone n’a pas les services Google, ou ils doivent être mis à jour. Vous pouvez synchroniser avec un dossier partagé.",
  "No se pudo llegar a Google. Revisa tu conexión y vuelve a intentar.": "Impossible de joindre Google. Vérifiez votre connexion et réessayez.",
  "Google no dio el permiso. Vuelve a intentar y acepta que Bedrock Atlas guarde sus datos en tu Drive.": "Google n’a pas donné l’autorisation. Réessayez et acceptez que Bedrock Atlas enregistre ses données sur votre Drive.",
  "La ventana de Google ya está abierta.": "La fenêtre de Google est déjà ouverte.",
  "Google no dio el permiso ({message}).": "Google n’a pas donné l’autorisation ({message}).",
  "No se pudo conectar con Google.": "Impossible de se connecter à Google.",

  // app/web/files.mjs
  "Ese archivo ya no está listo. Vuelve a exportar el mundo.": "Ce fichier n’est plus prêt. Exportez de nouveau le monde.",
  "No se encontró el archivo. Elígelo otra vez.": "Fichier introuvable. Choisissez-le de nouveau.",
  "No se pudo leer el archivo: {message}": "Impossible de lire le fichier : {message}",

  // app/web/updates.mjs
  "No se pudo guardar la app para usarla sin internet. Ábrela otra vez con conexión.": "Impossible d’enregistrer l’appli pour l’utiliser sans internet. Rouvrez-la avec une connexion.",
  "No se pudo buscar una versión nueva. Revisa tu conexión a internet.": "Impossible de rechercher une nouvelle version. Vérifiez votre connexion internet.",
  "No se pudo descargar completa la versión nueva. Se vuelve a intentar más tarde; mientras, sigues con la que tienes.": "La nouvelle version n’a pas pu être téléchargée en entier. L’appli réessaiera plus tard ; en attendant, vous gardez la vôtre.",
  "No se pudo abrir la versión nueva. Cierra la app por completo y ábrela otra vez.": "Impossible d’ouvrir la nouvelle version. Fermez complètement l’appli et rouvrez-la.",

  // core/backup/naming.mjs
  "Id de dispositivo no válido": "Identifiant d’appareil non valide",
  "Tipo de respaldo no válido: \"{kind}\"": "Type de sauvegarde non valide : \"{kind}\"",
  "Fecha de respaldo no válida": "Date de sauvegarde non valide",

  // core/db/markers.mjs
  "Nombre del marcador": "Nom du repère",
  "Marcador": "Repère",
  "Marcadores: falta la lista": "Repères : il manque la liste",
  "Son demasiados marcadores juntos: se pueden {max} a la vez": "Trop de repères à la fois : la limite est de {max}",
  "Cambios del marcador": "Modifications du repère",
  "No existe ese mundo": "Ce monde n’existe pas",
  "No existe ese marcador": "Ce repère n’existe pas",

  // core/db/marks.mjs
  "X predicha": "X prévu",
  "Z predicha": "Z prévu",
  "Estructuras: falta la lista": "Structures : il manque la liste",
  "Son demasiadas estructuras juntas: se pueden {max} a la vez": "Trop de structures à la fois : la limite est de {max}",
  "X real": "X réel",
  "Y real": "Y réel",
  "Z real": "Z réel",
  "Para una estructura movida escribe las coordenadas X y Z reales": "Pour une structure déplacée, écrivez les coordonnées X et Z réelles",

  // core/db/migrations.mjs
  "La base de datos es de una versión más nueva de la app (esquema {from}; esta versión llega hasta el {latest}). Actualiza la app.": "La base de données vient d’une version plus récente de l’appli (schéma {from} ; cette version va jusqu’au {latest}). Mettez l’appli à jour.",

  // core/db/photos.mjs
  "Una foto del archivo está dañada.": "Une photo du fichier est endommagée.",

  // core/db/real-maps.mjs
  "Ese mapa real ya no está en este dispositivo. Vuelve a leer la copia.": "Cette carte réelle n’est plus sur cet appareil. Relisez la copie.",

  // core/db/settings.mjs
  "Falta la carpeta de respaldos": "Il manque le dossier des sauvegardes",
  "La ruta de la carpeta de respaldos es demasiado larga": "Le chemin du dossier des sauvegardes est trop long",
  "Las copias que se guardan deben ser entre 1 y 1000": "Le nombre de copies conservées doit être entre 1 et 1000",
  "Falta la carpeta de sincronización": "Il manque le dossier de synchronisation",
  "La ruta de la carpeta de sincronización es demasiado larga": "Le chemin du dossier de synchronisation est trop long",
  "Escribe un nombre para este dispositivo": "Écrivez un nom pour cet appareil",
  "El nombre del dispositivo es demasiado largo (máximo {max} letras)": "Le nom de l’appareil est trop long (maximum {max} caractères)",
  "Ajuste desconocido: \"{key}\"": "Paramètre inconnu : \"{key}\"",

  // core/db/snapshots.mjs
  "La foto del mapa debe ser una imagen PNG": "La photo de la carte doit être une image PNG",
  "La foto del mapa es demasiado grande (máximo 32 MB)": "La photo de la carte est trop grande (maximum 32 Mo)",
  "La escala de la foto debe ser un número mayor que cero": "L’échelle de la photo doit être un nombre supérieur à zéro",
  "No existe esa foto del mapa": "Cette photo de la carte n’existe pas",

  // core/db/sql.mjs
  "Otro programa está usando la base de datos de la app. Ciérralo y vuelve a intentarlo.": "Un autre programme utilise la base de données de l’appli. Fermez-le et réessayez.",
  "Una parte de tus datos está dañada y no se puede leer.": "Une partie de vos données est endommagée et ne peut pas être lue.",
  "No queda espacio para guardar. Libera espacio y vuelve a intentarlo: lo que ya tenías sigue igual.": "Il n’y a plus de place pour enregistrer. Libérez de l’espace et réessayez : ce que vous aviez reste intact.",
  "El archivo de tus datos está dañado y no se puede leer.": "Le fichier de vos données est endommagé et ne peut pas être lu.",
  "transaction() no acepta funciones asíncronas": "transaction() n’accepte pas les fonctions asynchrones",

  // core/db/transfer.mjs
  "Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo": "Choisissez si le fichier est ajouté comme nouveau monde ou fusionné avec l’un des vôtres",
  "No existe el mundo con el que quieres unir el archivo": "Le monde avec lequel vous voulez fusionner le fichier n’existe pas",
  "No se puede unir con «{name}»: tiene otra semilla. Solo se unen mundos con la misma semilla.": "Impossible de fusionner avec « {name} » : sa graine est différente. Seuls les mondes avec la même graine peuvent être fusionnés.",

  // core/db/validate.mjs
  "{label}: faltan los datos": "{label} : données manquantes",
  "{label}: el campo \"{key}\" no se puede guardar": "{label} : le champ \"{key}\" ne peut pas être enregistré",
  "{label}: \"{value}\" no es una opción válida (puede ser: {allowed})": "{label} : \"{value}\" n’est pas une option valide (possibles : {allowed})",
  "{label}: falta este dato": "{label} : donnée manquante",
  "{label}: hay demasiado texto (máximo {max} caracteres)": "{label} : trop de texte (maximum {max} caractères)",
  "{label}: debe ser texto": "{label} : doit être du texte",
  "{label}: debe ser un número entero": "{label} : doit être un nombre entier",
  "{label}: debe ser sí o no": "{label} : doit être oui ou non",
  "La semilla debe ser un número entero": "La graine doit être un nombre entier",
  "La semilla no cabe en 64 bits": "La graine ne tient pas sur 64 bits",
  "Versión del juego no válida: \"{value}\". Ejemplo: 1.21.132": "Version du jeu non valide : \"{value}\". Exemple : 1.21.132",
  "Falta la versión de generación": "Il manque la version de génération",
  "Versión de generación no válida: \"{value}\"": "Version de génération non valide : \"{value}\"",
  "{label}: debe ser una fecha ISO 8601": "{label} : doit être une date ISO 8601",

  // core/db/world-files.mjs
  "Con las fotos de los marcadores, el archivo pesa demasiado. Expórtalo sin ellas.": "Avec les photos des repères, le fichier est trop lourd. Exportez-le sans elles.",
  "Lo hizo una versión más nueva de la app: usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas para importarlo.": "Il a été créé par une version plus récente de l’appli : il utilise la génération {unknown}, que cette version ne connaît pas encore. Mettez à jour Bedrock Atlas pour l’importer.",
  "No se pudo importar el archivo ({message}). Tus datos quedaron como estaban.": "Impossible d’importer le fichier ({message}). Vos données sont restées telles quelles.",

  // core/db/worlds.mjs
  "Plataforma": "Plateforme",
  "Carpeta del mundo": "Dossier du monde",
  "Mapa descargado": "Carte téléchargée",
  "Fecha de apertura": "Date d’ouverture",
  "Cambios del mundo": "Modifications du monde",
  "Ese mundo de la PC ya está en tus mundos": "Ce monde du PC est déjà dans vos mondes",

  // core/photos/format.mjs
  "La foto debe ser una imagen WebP o JPEG": "La photo doit être une image WebP ou JPEG",
  "La foto pesa demasiado (máximo {max} MB)": "La photo est trop lourde ({max} Mo maximum)",
  "Fotos del marcador: los datos no son válidos": "Photos du repère : les données ne sont pas valides",
  "Un marcador puede tener hasta {max} fotos": "Un repère peut avoir jusqu’à {max} photos",

  // core/real-map/build.mjs
  "Este mundo es demasiado grande para guardar su mapa real.": "Ce monde est trop grand pour enregistrer sa carte réelle.",
  "Esta copia no tiene nada construido ni explorado en la superficie.": "Cette copie n’a rien de construit ni d’exploré en surface.",

  // core/real-map/format.mjs
  "Este mapa real se guardó con una versión más nueva de la app. Actualízala para verlo.": "Cette carte réelle a été enregistrée avec une version plus récente de l’appli. Mettez l’appli à jour pour la voir.",

  // core/real-map/leveldb.mjs
  "La copia del mundo está dañada o incompleta.": "La copie du monde est endommagée ou incomplète.",

  // core/sync/folder-port.mjs
  "Bedrock Atlas ya no tiene permiso para usar la carpeta de sincronización. Elígela otra vez en Ajustes.": "Bedrock Atlas n’a plus l’autorisation d’utiliser le dossier de synchronisation. Choisissez-le de nouveau dans Paramètres.",
  "No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez en Ajustes.": "Le dossier de synchronisation est introuvable. Si vous l’avez déplacé ou renommé, choisissez-le de nouveau dans Paramètres.",
  "La nube todavía está cargando la carpeta de sincronización. Se vuelve a intentar solo.": "Le cloud charge encore le dossier de synchronisation. Nouvelle tentative automatique.",
  "La nube no pudo mostrar la carpeta de sincronización completa. Revisa tu conexión: se vuelve a intentar solo.": "Le cloud n’a pas pu afficher le dossier de synchronisation en entier. Vérifiez votre connexion : nouvelle tentative automatique.",
  "La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.": "Le dossier de synchronisation a mis trop de temps à répondre. Nouvelle tentative automatique.",
  "La carpeta no dejó guardar el archivo. Elige otra.": "Le dossier n’a pas permis d’enregistrer le fichier. Choisissez-en un autre.",
  "La app donde está la carpeta no respondió bien. Se vuelve a intentar solo.": "L’appli où se trouve le dossier n’a pas bien répondu. Nouvelle tentative automatique.",
  "No se pudo usar la carpeta de sincronización.": "Impossible d’utiliser le dossier de synchronisation.",
  "El archivo desapareció mientras se leía. Se vuelve a intentar solo.": "Le fichier a disparu pendant la lecture. Nouvelle tentative automatique.",
  "El archivo tardó demasiado en abrirse (puede que la nube lo esté bajando). Se vuelve a intentar solo.": "Le fichier a mis trop de temps à s’ouvrir (le cloud est peut-être en train de le télécharger). Nouvelle tentative automatique.",
  "El archivo es demasiado grande.": "Le fichier est trop grand.",
  "El archivo está dañado (no es texto).": "Le fichier est endommagé (ce n’est pas du texte).",
  "No se pudo leer el archivo.": "Impossible de lire le fichier.",
  "No se pudo leer la carpeta de sincronización.": "Impossible de lire le dossier de synchronisation.",
  "Todavía no se pudo leer lo que este dispositivo había guardado. {problem}": "Ce que cet appareil avait enregistré n’a pas encore pu être lu. {problem}",
  "No se pudo guardar en la carpeta de sincronización.": "Impossible d’enregistrer dans le dossier de synchronisation.",

  // core/sync/format.mjs
  "El archivo es demasiado grande para ser de sincronización.": "Le fichier est trop grand pour un fichier de synchronisation.",
  "El archivo está dañado.": "Le fichier est endommagé.",
  "El archivo está incompleto o dañado. Si todavía se está bajando, se arregla solo.": "Le fichier est incomplet ou endommagé. S’il est encore en téléchargement, cela s’arrangera tout seul.",
  "El archivo no es de sincronización de Bedrock Atlas.": "Ce n’est pas un fichier de synchronisation de Bedrock Atlas.",
  "Lo escribió una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas en este dispositivo.": "Il a été écrit par une version plus récente de l’appli (format {format}). Mettez à jour Bedrock Atlas sur cet appareil.",
  "El archivo no dice de qué dispositivo es.": "Le fichier n’indique pas de quel appareil il vient.",
  "El archivo dice ser de otro dispositivo: puede ser una copia hecha a mano.": "Le fichier dit venir d’un autre appareil : c’est peut-être une copie faite à la main.",
  "El archivo está incompleto: falta la lista de borrados (\"deleted\").": "Le fichier est incomplet : la liste des suppressions (\"deleted\") manque.",
  "El archivo tiene un error en el mundo {n} («{name}»)": "Le fichier contient une erreur dans le monde {n} (« {name} »)",
  "El archivo tiene un error en el mundo {n}": "Le fichier contient une erreur dans le monde {n}",
  "Hay dos mundos con el mismo id": "Deux mondes ont le même id",
  "Id del mundo": "Id du monde",
  "Hay dos marcas de la misma estructura": "Deux marquages portent sur la même structure",
  "Hay dos marcadores con el mismo id": "Deux repères ont le même id",
  "Fecha de borrado": "Date de suppression",
  "El archivo tiene un error en el mundo borrado {n}": "Le fichier contient une erreur dans le monde supprimé {n}",
  "Id del marcador": "Id du repère",
  "El archivo tiene un error en el marcador borrado {n}": "Le fichier contient une erreur dans le repère supprimé {n}",
  "El archivo tiene un error en la marca borrada {n}": "Le fichier contient une erreur dans le marquage supprimé {n}",
  "Fecha del archivo": "Date du fichier",
  "Los datos del archivo no son válidos": "Les données du fichier ne sont pas valides",
  "Los otros ids del mundo deben ser una lista": "Les autres ids du monde doivent être une liste",
  "Otro id del mundo": "Autre id du monde",
  "El mundo tiene demasiados ids": "Le monde a trop d’ids",
  "Fecha de la plataforma": "Date de la plateforme",
  "Fecha de creación": "Date de création",
  "Fecha de cambio": "Date de modification",
  "{label}: no es un id válido": "{label} : id non valide",

  // core/sync/google-drive.mjs
  "Bedrock Atlas ya no tiene permiso para usar tu Google Drive. Toca «Conectar con Google» otra vez en Ajustes.": "Bedrock Atlas n’a plus l’autorisation d’utiliser votre Google Drive. Touchez de nouveau « Connecter à Google » dans Paramètres.",
  "No se pudo llegar a Google Drive. Revisa tu conexión: se vuelve a intentar solo.": "Impossible de joindre Google Drive. Vérifiez votre connexion : nouvelle tentative automatique.",
  "Google Drive no está respondiendo bien. Se vuelve a intentar solo.": "Google Drive répond mal. Nouvelle tentative automatique.",
  "Tu Google Drive está lleno. Libera espacio para que se guarden tus cambios.": "Votre Google Drive est plein. Libérez de l’espace pour que vos changements soient enregistrés.",
  "La sincronización con Google no está disponible por ahora. Mientras tanto, puedes usar una carpeta compartida.": "La synchronisation avec Google n’est pas disponible pour le moment. En attendant, vous pouvez utiliser un dossier partagé.",
  "El archivo ya no está en Google Drive.": "Le fichier n’est plus sur Google Drive.",

  // core/sync/photo-sync.mjs
  "Una foto llegó incompleta o dañada. Se vuelve a pedir sola.": "Une photo est arrivée incomplète ou endommagée. Elle sera redemandée automatiquement.",
  "Una foto se guardó con una versión más nueva de la app. Actualízala para verla.": "Une photo a été enregistrée avec une version plus récente de l’appli. Mettez l’appli à jour pour la voir.",
  "No queda espacio en este dispositivo para guardar las fotos.": "Il n’y a plus d’espace sur cet appareil pour enregistrer les photos.",
  "No se pudo guardar una foto en este dispositivo.": "Une photo n’a pas pu être enregistrée sur cet appareil.",
  "Una foto de este dispositivo está dañada y no se puede mandar.": "Une photo de cet appareil est endommagée et ne peut pas être envoyée.",
  "No hay espacio en tu Google Drive para las fotos. Libera espacio y se mandan solas.": "Il n’y a pas d’espace dans votre Google Drive pour les photos. Libérez de l’espace et elles seront envoyées toutes seules.",
  "No se pudieron pasar las fotos de tus marcadores.": "Les photos de vos repères n’ont pas pu être transmises.",

  // core/sync/port-sync.mjs
  "Aquí solo se puede sincronizar con Google.": "Ici, on ne peut synchroniser qu’avec Google.",
  "Elige la carpeta con el botón «Elegir carpeta…».": "Choisissez le dossier avec le bouton « Choisir un dossier… ».",
  "No se pudo revisar la carpeta.": "Impossible de vérifier le dossier.",
  "Bedrock Atlas no tiene permiso para usar esa carpeta. Elígela otra vez.": "Bedrock Atlas n’a pas l’autorisation d’utiliser ce dossier. Choisissez-le de nouveau.",
  "No se pudo revisar la carpeta de sincronización.": "Impossible de vérifier le dossier de synchronisation.",
  "No se pudo hacer la copia de seguridad interna.": "Impossible de faire la copie de sécurité interne.",
  "La sincronización está apagada: primero conecta Google o elige una carpeta.": "La synchronisation est désactivée : connectez d’abord Google ou choisissez un dossier.",

  // core/sync/real-map-sync.mjs
  "Un archivo del mapa real llegó incompleto o dañado. Se vuelve a pedir solo.": "Un fichier de la carte réelle est arrivé incomplet ou endommagé. Il sera redemandé automatiquement.",
  "No queda espacio en este dispositivo para guardar el mapa real.": "Il n’y a plus d’espace sur cet appareil pour enregistrer la carte réelle.",
  "No se pudo guardar el mapa real en este dispositivo.": "Impossible d’enregistrer la carte réelle sur cet appareil.",
  "Al mapa real todavía le faltan archivos por llegar. Se vuelve a intentar solo.": "Des fichiers de la carte réelle ne sont pas encore arrivés. Nouvelle tentative automatique.",
  "No hay espacio en tu Google Drive para el mapa real. Libera espacio y se manda solo.": "Il n’y a pas d’espace dans votre Google Drive pour la carte réelle. Libérez de l’espace et elle sera envoyée toute seule.",
  "No se pudo pasar el mapa real.": "Impossible de transmettre la carte réelle.",

  // core/sync/round.mjs
  "Usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas en este dispositivo.": "Utilise la génération {unknown}, que cette version ne connaît pas encore. Mettez à jour Bedrock Atlas sur cet appareil.",
  "«{name}»": "« {name} »",
  "El mundo {name} no se unió: aquí ya hay uno con el mismo id y otra semilla. Lo demás sí se sincroniza.": "Le monde {name} n’a pas été fusionné : un monde avec le même id et une autre graine existe déjà ici. Le reste est bien synchronisé.",
  "Los mundos {names} no se unieron: aquí ya hay otros con los mismos ids y otra semilla. Lo demás sí se sincroniza.": "Les mondes {names} n’ont pas été fusionnés : d’autres mondes avec les mêmes ids et une autre graine existent déjà ici. Le reste est bien synchronisé.",
  "No se pudo hacer la copia de seguridad.": "Impossible de faire la copie de sécurité.",
  "No se sincronizó para no arriesgar tus datos. {problem}": "Synchronisation annulée pour ne pas risquer vos données. {problem}",

  // core/worlds/atlas-file.mjs
  "Este archivo no es de Bedrock Atlas.": "Ce fichier ne vient pas de Bedrock Atlas.",
  "El archivo es demasiado grande para ser de Bedrock Atlas.": "Le fichier est trop grand pour venir de Bedrock Atlas.",
  "Este archivo no es de Bedrock Atlas. No se pudo leer: o es otro tipo de archivo o está incompleto.": "Ce fichier ne vient pas de Bedrock Atlas. Lecture impossible : c’est un autre type de fichier ou il est incomplet.",
  "Lo hizo una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas para importarlo.": "Il a été créé par une version plus récente de l’appli (format {format}). Mettez à jour Bedrock Atlas pour l’importer.",
  "Fecha de exportación": "Date d’exportation",
  "Los datos del mundo no son válidos": "Les données du monde ne sont pas valides",
  "El archivo tiene un error en la foto {n}": "Le fichier contient une erreur dans la photo {n}",
  "El archivo tiene un error en la foto de marcador {n}": "Le fichier contient une erreur dans la photo de repère {n}",
  "Hay dos fotos con el mismo id": "Deux photos ont le même id",
  "El archivo tiene un error en la marca {n} ({type})": "Le fichier contient une erreur dans le marquage {n} ({type})",
  "El archivo tiene un error en la marca {n}": "Le fichier contient une erreur dans le marquage {n}",
  "El archivo tiene un error en el marcador {n} («{name}»)": "Le fichier contient une erreur dans le repère {n} (« {name} »)",
  "El archivo tiene un error en el marcador {n}": "Le fichier contient une erreur dans le repère {n}",
  "La semilla debe ser un número entero de 64 bits escrito como texto (por ejemplo \"-1835621934\").": "La graine doit être un nombre entier de 64 bits écrit sous forme de texte (par exemple \"-1835621934\").",
  "La semilla no cabe en 64 bits.": "La graine ne tient pas sur 64 bits.",
  "Una estructura movida necesita sus coordenadas X y Z reales": "Une structure déplacée a besoin de ses coordonnées X et Z réelles",
  "El id del marcador no es válido": "L’id du repère n’est pas valide",
  "El id de la foto no es válido": "L’id de la photo n’est pas valide",
  "La imagen de la foto está dañada": "L’image de la photo est endommagée",
  "Fecha de la foto": "Date de la photo",
  "El archivo está incompleto: falta la lista \"{key}\".": "Le fichier est incomplet : il manque la liste « {key} ».",
  "Faltan los datos": "Données manquantes",
  "{label}: la fecha no es posible": "{label} : date impossible",
  "{name} (importado)": "{name} (importé)",
  "{name} (importado {n})": "{name} (importé {n})",

  // core/worlds/leveldat.mjs
  "level.dat truncado o dañado": "level.dat tronqué ou endommagé",
  "level.dat con un largo negativo": "level.dat avec une longueur négative",
  "level.dat tiene demasiados datos para ser de un mundo": "level.dat contient trop de données pour être celui d’un monde",
  "Tipo NBT desconocido: {type}": "Type NBT inconnu : {type}",
  "level.dat no empieza con un compound NBT": "level.dat ne commence pas par un compound NBT",
  "level.dat sin RandomSeed": "level.dat sans RandomSeed",

  // core/worlds/player.mjs
  "No se entendió dónde te quedaste en este mundo.": "Impossible de savoir où vous vous êtes arrêté dans ce monde.",

  // core/zones/area.mjs
  "El radio de una zona va de 1 a {max} bloques": "Le rayon d’une zone va de 1 à {max} blocs",
  "Zona: los datos no son válidos": "Zone : les données ne sont pas valides",
  "Una zona puede tener hasta {max} esquinas": "Une zone peut avoir jusqu’à {max} coins",
  "La zona es demasiado grande: cada esquina puede estar hasta a {max} bloques de su marcador": "La zone est trop grande : chaque coin peut être à {max} blocs au plus de son repère",
  "Una zona necesita al menos 3 esquinas distintas": "Une zone a besoin d’au moins 3 coins différents",
  "La zona no encierra nada: mueve una de sus esquinas": "La zone n’entoure rien : déplacez l’un de ses coins",

  // platform/desktop/backups.mjs
  "la copia quedó dañada": "la copie est endommagée",
  "Ese respaldo no es válido": "Cette sauvegarde n’est pas valide",
  "Ese respaldo ya no está en la carpeta": "Cette sauvegarde n’est plus dans le dossier",

  // platform/desktop/bedrock-worlds.mjs
  "El level.dat es demasiado grande para ser de un mundo.": "Le level.dat est trop volumineux pour être celui d’un monde.",
  "No se pudo leer la carpeta de mundos del juego ({unreadable}). Revisa que tengas permiso para abrirla.": "Impossible de lire le dossier des mondes du jeu ({unreadable}). Vérifiez que vous avez le droit de l’ouvrir.",

  // platform/desktop/database.mjs
  "El archivo de tus datos (atlas.db) está dañado.": "Le fichier de vos données (atlas.db) est endommagé.",
  "No se pudo abrir el respaldo: {message}": "Impossible d’ouvrir la sauvegarde : {message}",
  "El archivo no es un respaldo de Bedrock Atlas o está dañado": "Ce fichier n’est pas une sauvegarde de Bedrock Atlas ou il est endommagé",
  "El respaldo está dañado": "La sauvegarde est endommagée",
  "Ahora no se puede leer ese respaldo: otro programa lo tiene abierto o la nube todavía no lo baja. Inténtalo en un rato.": "Cette sauvegarde est illisible pour le moment : un autre programme l’a ouverte ou le cloud ne l’a pas encore téléchargée. Réessayez dans un moment.",

  // platform/desktop/folders.mjs
  "No guardamos archivos en la carpeta de mundos del juego. Elige otra, por ejemplo una de OneDrive o Documentos.": "Nous n’enregistrons pas de fichiers dans le dossier des mondes du jeu. Choisissez-en un autre, par exemple dans OneDrive ou Documents.",

  // platform/desktop/google-auth.mjs
  "Falta el permiso: en la página de Google, deja marcada la casilla para que Bedrock Atlas guarde sus datos en tu Drive.": "Autorisation manquante : sur la page de Google, laissez cochée la case qui permet à Bedrock Atlas d’enregistrer ses données sur votre Drive.",
  "Se acabó el tiempo para dar el permiso en el navegador. Vuelve a tocar «Conectar con Google».": "Le délai pour donner l’autorisation dans le navigateur est écoulé. Touchez de nouveau « Connecter à Google ».",
  "Google no aceptó la conexión. Vuelve a intentar en un rato.": "Google a refusé la connexion. Réessayez dans un moment.",
  "Tu sistema no puede guardar el permiso de forma segura, así que no se guardó. Puedes sincronizar con una carpeta compartida.": "Votre système ne peut pas garder l’autorisation en sécurité, elle n’a donc pas été enregistrée. Vous pouvez synchroniser avec un dossier partagé.",
  "No se conectó": "Connexion échouée",
  "Puedes cerrar esta pestaña y volver a Bedrock Atlas.": "Vous pouvez fermer cet onglet et revenir à Bedrock Atlas.",
  "Ya puedes cerrar esta pestaña y volver a Bedrock Atlas.": "Vous pouvez maintenant fermer cet onglet et revenir à Bedrock Atlas.",
  "No se pudo abrir el navegador. Vuelve a intentar.": "Impossible d’ouvrir le navigateur. Réessayez.",

  // platform/desktop/real-map/read.mjs
  "Se canceló la lectura de la copia.": "La lecture de la copie a été annulée.",
  "No se pudo leer la copia del mundo.": "Impossible de lire la copie du monde.",
  "En esa carpeta hay varios mundos. Elige la carpeta de uno.": "Il y a plusieurs mondes dans ce dossier. Choisissez le dossier d’un seul.",
  "Esa carpeta no es de un mundo de Bedrock. Elige la que tiene adentro «db» y «level.dat».": "Ce dossier n’est pas celui d’un monde Bedrock. Choisissez celui qui contient « db » et « level.dat ».",
  "Este mundo se guardó con una versión muy vieja del juego. Ábrelo una vez en Minecraft para que se actualice y prueba otra vez.": "Ce monde a été enregistré avec une version très ancienne du jeu. Ouvrez-le une fois dans Minecraft pour le mettre à jour, puis réessayez.",
  "No se pudo leer este mundo. Si lo tienes abierto en Minecraft, ciérralo y prueba otra vez.": "Impossible de lire ce monde. S’il est ouvert dans Minecraft, fermez-le et réessayez.",

  // platform/desktop/real-map/reading.mjs
  "Falta la carpeta o el archivo del mundo": "Il manque le dossier ou le fichier du monde",
  "Ya se está leyendo otra copia. Espera a que termine.": "Une autre copie est déjà en cours de lecture. Attendez qu’elle se termine.",

  // platform/desktop/real-map/world-db.mjs
  "No se pudo leer la copia: otro programa la está usando. Si tienes ese mundo abierto en Minecraft, ciérralo y prueba otra vez.": "Impossible de lire la copie : un autre programme l’utilise. Si ce monde est ouvert dans Minecraft, fermez-le et réessayez.",

  // platform/desktop/real-map/zip.mjs
  "Ese archivo no es una copia de un mundo de Bedrock, o está dañado. Elige un .mcworld.": "Ce fichier n’est pas une copie d’un monde Bedrock, ou il est endommagé. Choisissez un .mcworld.",
  "No hay espacio en el disco para abrir ese archivo: hacen falta {size} GB libres por un momento.": "Il n’y a pas assez d’espace sur le disque pour ouvrir ce fichier : il faut {size} Go libres pendant un moment.",

  // platform/desktop/recovery.mjs
  "Otro programa tiene abierto {dbPath}. Ciérralo y vuelve a abrir Bedrock Atlas. No se cambió nada.": "Un autre programme a ouvert {dbPath}. Fermez-le et rouvrez Bedrock Atlas. Rien n’a été modifié.",
  "No se pudieron recuperar tus datos: {message}. No se cambió nada.": "Impossible de récupérer vos données : {message}. Rien n’a été modifié.",

  // platform/desktop/services.mjs
  "Falta la carpeta de datos de la app": "Il manque le dossier de données de l’appli",
  "La base de datos está cerrada": "La base de données est fermée",
  "No se encuentra la carpeta de respaldos. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.": "Le dossier des sauvegardes est introuvable. Si vous l’avez déplacé ou renommé, choisissez-le de nouveau. S’il est dans le cloud ou sur un autre disque, vérifiez qu’il est connecté.",
  "Una parte de tus datos está dañada y ya no se pueden respaldar. Cierra Bedrock Atlas y vuelve a abrirlo: te va a ofrecer restaurar el último respaldo sano.": "Une partie de vos données est endommagée et elles ne peuvent plus être sauvegardées. Fermez Bedrock Atlas et rouvrez-le : il vous proposera de restaurer la dernière sauvegarde saine.",
  "No se pudo hacer el respaldo en {target}: {why}": "Impossible de faire la sauvegarde dans {target} : {why}",
  "El respaldo se hizo, pero no se pudieron guardar todas las fotos de tus marcadores: {why}": "La sauvegarde a été faite, mais toutes les photos de vos repères n’ont pas pu être enregistrées : {why}",
  "Ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja.": "Illisible pour le moment : un autre programme l’a ouverte ou le cloud ne l’a pas encore téléchargée.",
  "El archivo está dañado y no se puede restaurar.": "Le fichier est endommagé et ne peut pas être restauré.",
  "Cierra Bedrock Atlas y vuelve a abrirlo. Hay una copia de todo como estaba en {path}.": "Fermez Bedrock Atlas et rouvrez-le. Une copie de tout tel que c’était se trouve dans {path}.",
  "Cierra Bedrock Atlas y vuelve a abrirlo.": "Fermez Bedrock Atlas et rouvrez-le.",
  "Tus datos quedaron como estaban.": "Vos données sont restées telles quelles.",
  "Lo que tenías antes está en el respaldo «Antes de restaurar».": "Ce que vous aviez avant est dans la sauvegarde « Avant restauration ».",
  "Ese archivo no es un respaldo de Bedrock Atlas": "Ce fichier n’est pas une sauvegarde de Bedrock Atlas",
  "Ese respaldo es de una versión más nueva de la app. Actualízala para poder restaurarlo.": "Cette sauvegarde vient d’une version plus récente de l’appli. Mettez-la à jour pour pouvoir la restaurer.",
  "Ese respaldo usa la generación {unknown}, que esta versión de la app todavía no conoce. Actualiza Bedrock Atlas para poder restaurarlo.": "Cette sauvegarde utilise la génération {unknown}, que cette version de l’appli ne connaît pas encore. Mettez Bedrock Atlas à jour pour pouvoir la restaurer.",
  "Otro programa tiene abierto el archivo de tus datos (atlas.db). Ciérralo y vuelve a intentarlo.": "Un autre programme a ouvert le fichier de vos données (atlas.db). Fermez-le et réessayez.",
  "No se pudo restaurar el respaldo.": "Impossible de restaurer la sauvegarde.",
  "No está el archivo de tus datos (atlas.db).": "Le fichier de vos données (atlas.db) est introuvable.",
  "La generación \"{name}\" no existe. Elige una de la lista.": "La génération \"{name}\" n’existe pas. Choisissez-en une dans la liste.",
  "Mundo: faltan los datos": "Monde : données manquantes",
  "Falta la semilla": "Il manque la graine",
  "No se borró «{name}»: antes de borrar un mundo se guarda un respaldo y no se pudo. {message}": "« {name} » n’a pas été supprimé : une sauvegarde est faite avant de supprimer un monde et elle a échoué. {message}",
  "Esta versión de la app no se puede conectar con Google. Usa una carpeta compartida.": "Cette version de l’appli ne peut pas se connecter à Google. Utilisez un dossier partagé.",
  "Elige una carpeta completa para los respaldos": "Choisissez un dossier complet pour les sauvegardes",
  "No se pudo usar esa carpeta: {message}": "Impossible d’utiliser ce dossier : {message}",
  "Falta dónde guardar el archivo": "Il manque l’endroit où enregistrer le fichier",
  "Elige la carpeta completa donde guardar el archivo": "Choisissez le dossier complet où enregistrer le fichier",
  "No existe la carpeta {target}": "Le dossier {target} n’existe pas",
  "Elige una carpeta completa para sincronizar": "Choisissez un dossier complet pour synchroniser",
  "Elige una carpeta fuera de los datos de la app, por ejemplo una de OneDrive o Google Drive.": "Choisissez un dossier en dehors des données de l’appli, par exemple dans OneDrive ou Google Drive.",
  "No se pudo usar esa carpeta. Elige otra donde puedas guardar archivos.": "Impossible d’utiliser ce dossier. Choisissez-en un autre où vous pouvez enregistrer des fichiers.",
  "Falta el archivo": "Il manque le fichier",
  "No se encontró el archivo. Puede que se haya movido o borrado.": "Fichier introuvable. Il a peut-être été déplacé ou supprimé.",
  "Eso no es un archivo": "Ce n’est pas un fichier",

  // platform/desktop/sync-folder.mjs
  "No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.": "Le dossier de synchronisation est introuvable. Si vous l’avez déplacé ou renommé, choisissez-le de nouveau. S’il est dans le cloud ou sur un autre disque, vérifiez qu’il est connecté.",
  "El archivo está ocupado: puede que la nube lo esté subiendo o bajando. Se vuelve a intentar solo.": "Le fichier est occupé : le cloud est peut-être en train de l’envoyer ou de le télécharger. Nouvelle tentative automatique.",
  "No se pudo leer la carpeta de sincronización. Se vuelve a intentar solo.": "Impossible de lire le dossier de synchronisation. Nouvelle tentative automatique.",
  "No se pudo guardar en la carpeta de sincronización. Se vuelve a intentar solo.": "Impossible d’enregistrer dans le dossier de synchronisation. Nouvelle tentative automatique.",
  "No queda espacio para guardar en la carpeta de sincronización.": "Il n’y a plus de place pour enregistrer dans le dossier de synchronisation.",
  "En la carpeta de sincronización no se puede guardar: es de solo lectura.": "Impossible d’enregistrer dans le dossier de synchronisation : il est en lecture seule.",
  "Windows no deja abrir la carpeta de sincronización. Revisa que tengas permiso o elige otra.": "Windows refuse d’ouvrir le dossier de synchronisation. Vérifiez vos droits ou choisissez-en un autre.",
  "No se pudo guardar en la carpeta de sincronización: otro programa tiene ocupado el archivo (casi siempre es la nube mientras lo sube). Se vuelve a intentar solo.": "Impossible d’enregistrer dans le dossier de synchronisation : un autre programme occupe le fichier (presque toujours le cloud pendant l’envoi). Nouvelle tentative automatique.",
  "No se pudo guardar {target}: {message}": "Impossible d’enregistrer {target} : {message}",
  "No se pudo leer el archivo. Se vuelve a intentar solo.": "Impossible de lire le fichier. Nouvelle tentative automatique.",
  "Todavía no se pudo leer lo que este dispositivo había guardado en la carpeta. {problem}": "Ce que cet appareil avait enregistré dans le dossier n’a pas encore pu être lu. {problem}",

  // platform/mobile/db-worker.mjs
  "Dentro de la app, en este teléfono": "Dans l’appli, sur ce téléphone",

  // platform/mobile/host.mjs
  "Operación desconocida: {op}": "Opération inconnue : {op}",
  "El teléfono tardó demasiado en responder. Se vuelve a intentar solo.": "Le téléphone a mis trop de temps à répondre. Nouvelle tentative automatique.",
  "No se pudo enviar el pedido ({op}): {message}": "Impossible d’envoyer la demande ({op}) : {message}",
  "La carpeta de sincronización solo se puede usar en la app del teléfono.": "Le dossier de synchronisation n’est utilisable que dans l’appli du téléphone.",

  // platform/mobile/services.mjs
  "En el teléfono no se buscan mundos de la PC. Agrega el mundo escribiendo su semilla.": "Sur téléphone, les mondes du PC ne sont pas recherchés. Ajoutez le monde en écrivant sa graine.",
  "En el teléfono no se pueden leer copias de mundos. Lee la copia en la app de la PC: el mapa llega aquí con la sincronización.": "Le téléphone ne peut pas lire de copies de mondes. Lisez la copie dans l’appli sur PC : la carte arrive ici avec la synchronisation.",
  "Exportar e importar archivos .atlas.json todavía no está en el teléfono. Hazlo desde la app de la PC.": "L’export et l’import de fichiers .atlas.json ne sont pas encore sur téléphone. Faites-le depuis l’appli du PC.",
  "Los respaldos en una carpeta solo están en la app de la PC. En el teléfono tus datos se guardan dentro de la app.": "Les sauvegardes dans un dossier n’existent que dans l’appli du PC. Sur téléphone, vos données sont enregistrées dans l’appli.",
  "En el teléfono solo se elige la carpeta de sincronización (Ajustes → Sincronización).": "Sur téléphone, on ne choisit que le dossier de synchronisation (Paramètres → Synchronisation).",
  "En el teléfono no hay explorador de archivos.": "Il n’y a pas d’explorateur de fichiers sur téléphone.",
  "Conectar con Google solo funciona en la app del teléfono.": "La connexion à Google ne fonctionne que dans l’appli du téléphone.",
  "La app del teléfono se actualiza instalando la versión nueva.": "L’appli du téléphone se met à jour en installant la nouvelle version.",
  "En el teléfono no hay ventana compañera. Ábrela en la app de la PC.": "Pas de fenêtre compagnon sur téléphone. Ouvrez-la dans l’appli du PC.",
  "Almacenamiento privado de la app": "Stockage privé de l’appli",
  "Falta la base de datos": "Il manque la base de données",
  "Esto no está en la versión web de la app.": "Ceci n’est pas dans la version web de l’appli.",
  "Teléfono": "Téléphone",
  "Tus datos son de una versión más nueva de la app. Actualízala para abrirlos.": "Vos données viennent d’une version plus récente de l’appli. Mettez-la à jour pour les ouvrir.",
  "No se borró «{name}»: antes de borrar un mundo se guarda una copia y no se pudo. {message}": "« {name} » n’a pas été supprimé : une copie est enregistrée avant de supprimer un monde et elle a échoué. {message}",
  "Esta función no está disponible ({name}).": "Cette fonction n’est pas disponible ({name}).",

  // platform/mobile/sqlite.mjs
  "No se puede guardar el valor {n} de la consulta ({type})": "Impossible d’enregistrer la valeur {n} de la requête ({type})",
  "Bedrock Atlas ya está abierta en otra ventana o pestaña. Ciérrala y toca «Reintentar». Si no ves otra, cierra la app por completo y vuelve a abrirla.": "Bedrock Atlas est déjà ouvert dans une autre fenêtre ou un autre onglet. Fermez-le et touchez « Réessayer ». Si vous n’en voyez pas d’autre, fermez complètement l’appli et rouvrez-la.",
  "No se pudo abrir el almacenamiento de la app: {message}": "Impossible d’ouvrir le stockage de l’appli : {message}",
  "Este teléfono no permite guardar la base de datos (falta OPFS en el WebView). Actualiza \"Android System WebView\" desde la Play Store.": "Ce téléphone ne permet pas d’enregistrer la base de données (OPFS manque dans le WebView). Mettez à jour \"Android System WebView\" depuis le Play Store.",
  "Copia de seguridad desconocida: \"{kind}\"": "Copie de sécurité inconnue : \"{kind}\"",
  "No se pudo hacer la copia de seguridad interna: {message}": "Impossible de faire la copie de sécurité interne : {message}",

  // platform/mobile/sync-folder.mjs
  "Tarjeta SD": "Carte SD",
  "La sincronización solo funciona en la app del teléfono (aquí no está el selector de carpetas).": "La synchronisation ne fonctionne que dans l’appli du téléphone (le sélecteur de dossiers n’existe pas ici).",

  // platform/web/db-worker.mjs
  "Dentro del navegador, en este dispositivo": "Dans le navigateur, sur cet appareil",

  // platform/web/storage.mjs
  "Bedrock Atlas ya está abierta en otra pestaña o ventana. Para no mezclar tus datos, solo se usa en una a la vez: cierra la otra y toca «Reintentar».": "Bedrock Atlas est déjà ouverte dans un autre onglet ou une autre fenêtre. Pour ne pas mélanger vos données, elle ne s’utilise que dans un seul à la fois : fermez l’autre et touchez « Réessayer ».",
  "Este navegador no deja guardar tus datos aquí. Si es una ventana privada, abre la página en una normal. Si no, actualiza el navegador: en el iPhone hace falta iOS 16.4 o más nuevo.": "Ce navigateur ne permet pas d’enregistrer vos données ici. Si c’est une fenêtre privée, ouvrez la page dans une fenêtre normale. Sinon, mettez le navigateur à jour : sur iPhone, il faut iOS 16.4 ou plus récent.",
  "No queda espacio para guardar, así que esto no se guardó. Libera espacio en el dispositivo y vuelve a intentarlo: lo que ya tenías sigue igual.": "Il n’y a plus d’espace, donc ceci n’a pas été enregistré. Libérez de l’espace sur l’appareil et réessayez : ce que vous aviez déjà n’a pas changé.",
  "El dispositivo no tiene espacio, y la app necesita un poco para abrir tus datos. No se borró nada: libera espacio y toca «Reintentar».": "L’appareil n’a plus d’espace, et l’appli en a besoin d’un peu pour ouvrir vos données. Rien n’a été supprimé : libérez de l’espace et touchez « Réessayer ».",
  "El navegador cerró el acceso a tus datos y no se pudieron volver a abrir. No se borró nada: cierra Bedrock Atlas por completo y ábrela otra vez.": "Le navigateur a fermé l’accès à vos données et elles n’ont pas pu être rouvertes. Rien n’a été supprimé : fermez complètement Bedrock Atlas et rouvrez-la.",
  "El navegador cerró un momento el acceso a tus datos y esto quizá no se guardó. Ya se abrieron otra vez: revisa y vuelve a intentarlo.": "Le navigateur a fermé un instant l’accès à vos données et ceci n’a peut-être pas été enregistré. Elles sont de nouveau ouvertes : vérifiez et réessayez.",

  // ui/src/companion/CompanionApp.jsx
  "Opacidad": "Opacité",
  "Cambiar la opacidad": "Changer l’opacité",
  "Agrandar la ventana": "Agrandir la fenêtre",
  "Hacer chica la ventana": "Réduire la fenêtre",
  "Cerrar la ventana compañera": "Fermer la fenêtre compagnon",
  "bloque||junto al número": "bloc",
  "bloques||junto al número": "blocs",
  "¡Llegaste!": "Vous y êtes !",
  "Otro destino": "Autre destination",
  "Es aquí. Cruza un portal a la superficie.": "C’est ici. Prenez un portail vers la Surface.",
  "Es aquí. Cruza un portal al Nether.": "C’est ici. Prenez un portail vers le Nether.",
  "Cuánto llevas del camino": "Chemin déjà parcouru",
  "Elige a dónde vas en «Estoy aquí», en el mapa.": "Choisissez où vous allez dans « Je suis ici », sur la carte.",
  "Los marcadores que hagas también salen aquí.": "Les repères que vous créez apparaissent aussi ici.",
  "Hasta {axis} {value}": "Jusqu’à {axis} {value}",
  "Aquí, en el Nether, es X {x}, Z {z}": "Ici, dans le Nether, c’est X {x}, Z {z}",
  "Aquí, en la superficie, es X {x}, Z {z}": "Ici, à la Surface, c’est X {x}, Z {z}",
  "Dejar de escribir": "Arrêter la saisie",
  "Lee dónde estás cuando el juego guarda": "Lit où vous êtes quand le jeu enregistre",
  "El juego está ocupado. {saved}": "Le jeu est occupé. {saved}",
  "No se pudo leer. Se intenta otra vez…": "Lecture impossible. Nouvel essai…",
  "Leyendo tu partida…": "Lecture de votre partie…",
  "El juego todavía no guarda dónde estás": "Le jeu n’a pas encore enregistré où vous êtes",
  "Seguir mi partida": "Suivre ma partie",
  "Escribir dónde estoy": "Saisir ma position",
  "Agrega un mundo en Bedrock Atlas para ver aquí hacia dónde caminar.": "Ajoutez un monde dans Bedrock Atlas pour voir ici où marcher.",
  "¿Dónde estás? Prende «Seguir mi partida» o escribe tu X y tu Z.": "Où êtes-vous ? Activez « Suivre ma partie » ou entrez votre X et votre Z.",
  "¿Dónde estás? Escribe la X y la Z que ves en el juego.": "Où êtes-vous ? Entrez le X et le Z que vous voyez dans le jeu.",

  // ui/src/companion/follow.mjs
  "Guardado hace {seconds} s": "Enregistré il y a {seconds} s",
  "Guardado {when}": "Enregistré {when}",

  // ui/src/screens/seeds/IdeaCards.jsx
  "Toca una idea y la busco": "Touchez une idée et je la cherche",

  // ui/src/screens/seeds/SeedFinder.jsx
  "Cualquiera||tamaño de isla": "Toutes",
  "Chica||tamaño de isla": "Petite",
  "Empiezas en una isla chica": "Vous commencez sur une petite île",
  "Mediana||tamaño de isla": "Moyenne",
  "Empiezas en una isla mediana": "Vous commencez sur une île moyenne",
  "Grande||tamaño de isla": "Grande",
  "Empiezas en una isla grande": "Vous commencez sur une grande île",
  "Copiar la semilla {seed}": "Copier la graine {seed}",
  "Mide unos {distance} de largo": "Environ {distance} de long",
  "En el mar": "En mer",
  "En la isla": "Sur l’île",
  "Agregar la semilla {seed} y ver su mapa": "Ajouter la graine {seed} et voir sa carte",
  "Buscando… {n} encontrada de {checked} revisadas.": "Recherche… {n} trouvée sur {checked} vérifiées.",
  "Buscando… {n} encontradas de {checked} revisadas.": "Recherche… {n} trouvées sur {checked} vérifiées.",
  "Buscando… {checked} semillas revisadas.": "Recherche… {checked} graines vérifiées.",
  "{n} semilla encontrada de {checked} revisadas.": "{n} graine trouvée sur {checked} vérifiées.",
  "{n} semillas encontradas de {checked} revisadas.": "{n} graines trouvées sur {checked} vérifiées.",
  "{n} semilla encontrada de {checked} revisadas. Primero, las que tienen todo más cerca.": "{n} graine trouvée sur {checked} vérifiées. D’abord, celles où tout est le plus proche.",
  "{n} semillas encontradas de {checked} revisadas. Primero, las que tienen todo más cerca.": "{n} graines trouvées sur {checked} vérifiées. D’abord, celles où tout est le plus proche.",
  "Ninguna de {checked} semillas empieza en una isla así. Pide menos cosas, más lejos del spawn u otro tamaño de isla.": "Aucune des {checked} graines ne commence sur une île comme ça. Demandez moins d’éléments, plus loin du spawn, ou une autre taille d’île.",
  "Ninguna de {checked} semillas tiene todo eso tan cerca. Pide menos cosas, o más lejos del spawn.": "Aucune des {checked} graines n’a tout cela si près. Demandez moins de choses, ou plus loin du spawn.",
  "Búsqueda detenida: {checked} semillas revisadas.": "Recherche arrêtée : {checked} graines vérifiées.",
  "Di qué quieres cerca del spawn, donde empieza tu mundo, y pruebo semillas hasta encontrar algunas. Todo se calcula en este dispositivo, sin internet.": "Dites ce que vous voulez près du spawn, là où commence votre monde, et j’essaie des graines jusqu’à en trouver. Tout est calculé sur cet appareil, sans internet.",
  "Qué quieres cerca del spawn": "Ce que vous voulez près du spawn",
  "Qué quieres en la isla": "Ce que vous voulez sur l’île",
  "Aquí solo sale lo de la superficie: prueba con otro nombre.": "Seul ce qui est à la Surface apparaît ici : essayez un autre nom.",
  "Se pueden pedir hasta {max} cosas a la vez.": "Vous pouvez demander jusqu’à {max} choses à la fois.",
  "Bloques desde el spawn, como mucho": "Blocs depuis le spawn, au plus",
  "Dónde empiezas": "Où vous commencez",
  "Donde sea": "N’importe où",
  "En una isla": "Sur une île",
  "Tamaño de la isla": "Taille de l’île",
  "Una chica mide hasta unos {small} bloques de largo; una grande, más de {large}.": "Une petite fait jusqu’à environ {small} blocs de long ; une grande, plus de {large}.",
  "Todo sale en la misma isla. Lo del mar, como naufragios y monumentos, se busca alrededor.": "Tout se trouve sur la même île. Ce qui est en mer, comme les épaves et les monuments, est cherché autour.",
  "Falta decir qué quieres cerca o que empiezas en una isla.": "Indiquez ce que vous voulez à proximité ou que vous commencez sur une île.",
  "Detener": "Arrêter",
  "Buscar más": "En chercher d’autres",
  "Semillas encontradas": "Graines trouvées",
  "Cambiaste lo que pides: toca «Buscar» para buscar otra vez.": "Vous avez changé votre demande : touchez « Chercher » pour relancer la recherche.",
  "Semilla {seed} copiada": "Graine {seed} copiée",
  "El spawn y el terreno son aproximados: en el juego puedes aparecer a unos bloques de donde dice el mapa. Las semillas sirven para la versión {version}, a {near} o menos del spawn.": "Le spawn et le terrain sont approximatifs : dans le jeu, vous pouvez apparaître à quelques blocs de l’endroit indiqué. Ces graines sont pour la version {version}, à {near} au plus du spawn.",
  "Aquí salen las semillas. Son números cortos, fáciles de escribir en cualquier plataforma.": "Les graines s’affichent ici. Ce sont des nombres courts, faciles à entrer sur toutes les plateformes.",
};
