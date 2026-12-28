// Datos, respaldos, sincronización y mensajes del sistema. Lo ordena `npm run i18n -- --fix`.

export default {
  // app/electron/main.mjs
  "No existe dist-ui/index.html. Compila la interfaz con \"npm run build:ui\".": "O arquivo dist-ui/index.html não existe. Compile a interface com \"npm run build:ui\".",
  "La ventana de Bedrock Atlas dejó de funcionar": "A janela do Bedrock Atlas parou de funcionar",
  "Lo que ya habías guardado está a salvo. Si vuelve a pasar, cierra otros programas o reinicia la PC.": "O que você já tinha salvado está seguro. Se acontecer de novo, feche outros programas ou reinicie o PC.",
  "Volver a cargar": "Recarregar",
  "Cerrar la app": "Fechar o app",
  "Origen no permitido.": "Origem não permitida.",
  "Algo falló en la app.": "Algo deu errado no app.",
  "Esta función todavía no está disponible ({name}).": "Esta função ainda não está disponível ({name}).",
  "Elige una carpeta": "Escolha uma pasta",
  "Elegir carpeta": "Escolher pasta",
  "Abrir": "Abrir",
  "Falta la ruta del archivo": "Falta o caminho do arquivo",
  "No se pudo abrir Bedrock Atlas": "Não foi possível abrir o Bedrock Atlas",

  // app/electron/path-guard.mjs
  "Elige otra vez el archivo o la carpeta: la app solo usa los que tú eliges.": "Escolha de novo o arquivo ou a pasta: o app só usa os que você escolhe.",

  // app/electron/recover-database.mjs
  "Último respaldo sano: {when}, con {worlds} y {markers}.": "Último backup íntegro: {when}, com {worlds} e {markers}.",
  "Es de esta PC.": "É deste PC.",
  "Es de otra PC («{name}»).": "É de outro PC (“{name}”).",
  "Es de una versión anterior de la app, que no anotaba de qué PC era.": "É de uma versão anterior do app, que não anotava de qual PC era.",
  "Hay otro respaldo, del {when}, que ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja. Si prefieres ese, cierra la app, espera a que se pueda abrir y vuelve a entrar.": "Há outro backup, de {when}, que não pode ser lido agora: outro programa está com ele aberto ou a nuvem ainda não o baixou. Se você prefere esse, feche o app, espere até que ele possa ser aberto e entre de novo.",
  "No está el archivo donde se guardan tus mundos y marcadores:\n{dbPath}": "Não está lá o arquivo onde seus mundos e marcadores são salvos:\n{dbPath}",
  "Puede pasar si un antivirus lo apartó, si alguien lo borró o si la PC se apagó de golpe. Si lo encuentras, cierra la app y vuelve a ponerlo ahí.": "Isso pode acontecer se um antivírus o isolou, se alguém o apagou ou se o PC desligou de repente. Se você o encontrar, feche o app e coloque-o de volta ali.",
  "Una parte del archivo donde se guardan tus mundos y marcadores está dañada:\n{dbPath}": "Uma parte do arquivo onde seus mundos e marcadores são salvos está danificada:\n{dbPath}",
  "El archivo donde se guardan tus mundos y marcadores está dañado:\n{dbPath}": "O arquivo onde seus mundos e marcadores são salvos está danificado:\n{dbPath}",
  "Puede pasar si la PC se apagó de golpe o si falla el disco. No hemos cambiado ni borrado nada.": "Isso pode acontecer se o PC desligou de repente ou se o disco está com defeito. Não mudamos nem apagamos nada.",
  "Si tienes respaldos en otra carpeta, elige «Empezar sin datos», pon esa carpeta en Ajustes y restaura uno desde Respaldos.": "Se você tem backups em outra pasta, escolha “Começar sem dados”, coloque essa pasta em Configurações e restaure um em Backups.",
  "Si lo restauras, tus datos vuelven a como estaban ese día. Si sincronizas con otros dispositivos, vuelve a elegir la carpeta en Ajustes.": "Se você restaurar, seus dados voltam a ser como eram nesse dia. Se você sincroniza com outros dispositivos, escolha a pasta de novo em Configurações.",
  "Si lo restauras, tus datos vuelven a como estaban ese día.": "Se você restaurar, seus dados voltam a ser como eram nesse dia.",
  "No encontramos tus datos": "Não encontramos seus dados",
  "Una parte de tus datos está dañada": "Uma parte dos seus dados está danificada",
  "Tus datos están dañados y no se pueden abrir": "Seus dados estão danificados e não dá para abrir",
  "Restaurar ese respaldo": "Restaurar esse backup",
  "Abrir así por ahora": "Abrir assim por enquanto",
  "Empezar sin datos": "Começar sem dados",
  "No encontramos ningún respaldo que se pueda abrir. Buscamos en:\n{folders}": "Não encontramos nenhum backup que abra. Procuramos em:\n{folders}",
  "Si restauras o empiezas sin datos, el archivo dañado no se borra: se guarda aparte en\n{aside}": "Se você restaurar ou começar sem dados, o arquivo danificado não é apagado: ele é guardado à parte em\n{aside}",

  // app/electron/updater.mjs
  "No se pudo abrir el instalador de la versión nueva. Vuelve a intentarlo más tarde.": "Não foi possível abrir o instalador da versão nova. Tente de novo mais tarde.",
  "Se cortó la descarga de la versión nueva. Revisa tu conexión a internet y vuelve a buscar.": "O download da versão nova caiu. Confira sua conexão com a internet e busque de novo.",
  "No se pudo descargar la versión nueva. Vuelve a intentarlo más tarde.": "Não foi possível baixar a versão nova. Tente de novo mais tarde.",
  "No se pudo revisar si hay versiones nuevas: parece que no hay conexión a internet.": "Não foi possível procurar versões novas: parece que não há conexão com a internet.",
  "Esta instalación no puede buscar versiones nuevas sola. Descarga la última desde la página de versiones e instálala encima: tus datos se quedan.": "Esta instalação não consegue procurar versões novas sozinha. Baixe a mais recente na página de versões e instale por cima: seus dados continuam lá.",
  "No se pudo revisar si hay versiones nuevas: no se encontraron versiones publicadas. Puede que la página de versiones todavía no sea pública.": "Não foi possível procurar versões novas: nenhuma versão publicada foi encontrada. Talvez a página de versões ainda não seja pública.",
  "No se pudo revisar si hay versiones nuevas. Vuelve a intentarlo más tarde.": "Não foi possível procurar versões novas. Tente de novo mais tarde.",
  "Las actualizaciones solo funcionan en la app instalada.": "As atualizações só funcionam no app instalado.",
  "Todavía no hay una versión nueva lista para instalar.": "Ainda não há uma versão nova pronta para instalar.",

  // app/mobile/bridge.mjs
  "No se pudo iniciar la parte de la app que guarda tus datos.": "Não foi possível iniciar a parte do app que salva seus dados.",
  "Algo falló en el teléfono.": "Algo deu errado no celular.",
  "No se pudo enviar el pedido ({name}): {message}": "Não foi possível enviar o pedido ({name}): {message}",

  // app/mobile/folder-access.mjs
  "Android no dejó guardar el permiso para esa carpeta. Elige otra.": "O Android não deixou salvar a permissão dessa pasta. Escolha outra.",
  "No se pudo abrir el selector de carpetas: {message}": "Não foi possível abrir o seletor de pastas: {message}",

  // app/mobile/google-access.mjs
  "Este teléfono no tiene los servicios de Google, o hay que actualizarlos. Puedes sincronizar con una carpeta compartida.": "Este celular não tem os serviços do Google, ou eles precisam ser atualizados. Você pode sincronizar com uma pasta compartilhada.",
  "No se pudo llegar a Google. Revisa tu conexión y vuelve a intentar.": "Não foi possível acessar o Google. Confira sua conexão e tente de novo.",
  "Google no dio el permiso. Vuelve a intentar y acepta que Bedrock Atlas guarde sus datos en tu Drive.": "O Google não deu a permissão. Tente de novo e aceite que o Bedrock Atlas salve os dados dele no seu Drive.",
  "La ventana de Google ya está abierta.": "A janela do Google já está aberta.",
  "Google no dio el permiso ({message}).": "O Google não deu a permissão ({message}).",
  "No se pudo conectar con Google.": "Não foi possível conectar com o Google.",

  // app/web/files.mjs
  "Ese archivo ya no está listo. Vuelve a exportar el mundo.": "Esse arquivo não está mais pronto. Exporte o mundo de novo.",
  "No se encontró el archivo. Elígelo otra vez.": "O arquivo não foi encontrado. Escolha de novo.",
  "No se pudo leer el archivo: {message}": "Não foi possível ler o arquivo: {message}",

  // app/web/updates.mjs
  "No se pudo guardar la app para usarla sin internet. Ábrela otra vez con conexión.": "Não foi possível salvar o app para usar sem internet. Abra de novo com conexão.",
  "No se pudo buscar una versión nueva. Revisa tu conexión a internet.": "Não foi possível procurar uma versão nova. Verifique sua conexão com a internet.",
  "No se pudo descargar completa la versión nueva. Se vuelve a intentar más tarde; mientras, sigues con la que tienes.": "Não foi possível baixar a versão nova por completo. O app tenta de novo mais tarde; enquanto isso, você continua com a que tem.",
  "No se pudo abrir la versión nueva. Cierra la app por completo y ábrela otra vez.": "Não foi possível abrir a versão nova. Feche o app por completo e abra de novo.",

  // core/backup/naming.mjs
  "Id de dispositivo no válido": "Id de dispositivo inválido",
  "Tipo de respaldo no válido: \"{kind}\"": "Tipo de backup inválido: \"{kind}\"",
  "Fecha de respaldo no válida": "Data de backup inválida",

  // core/db/markers.mjs
  "Nombre del marcador": "Nome do marcador",
  "Marcador": "Marcador",
  "Marcadores: falta la lista": "Marcadores: falta a lista",
  "Son demasiados marcadores juntos: se pueden {max} a la vez": "São marcadores demais de uma vez: o limite é {max} por vez",
  "Cambios del marcador": "Alterações do marcador",
  "No existe ese mundo": "Esse mundo não existe",
  "No existe ese marcador": "Esse marcador não existe",

  // core/db/marks.mjs
  "X predicha": "X previsto",
  "Z predicha": "Z previsto",
  "Estructuras: falta la lista": "Estruturas: falta a lista",
  "Son demasiadas estructuras juntas: se pueden {max} a la vez": "São estruturas demais de uma vez: o limite é {max} por vez",
  "X real": "X real",
  "Y real": "Y real",
  "Z real": "Z real",
  "Para una estructura movida escribe las coordenadas X y Z reales": "Para uma estrutura movida, escreva as coordenadas X e Z reais",

  // core/db/migrations.mjs
  "La base de datos es de una versión más nueva de la app (esquema {from}; esta versión llega hasta el {latest}). Actualiza la app.": "O banco de dados é de uma versão mais nova do app (esquema {from}; esta versão vai até o {latest}). Atualize o app.",

  // core/db/photos.mjs
  "Una foto del archivo está dañada.": "Uma foto do arquivo está danificada.",

  // core/db/real-maps.mjs
  "Ese mapa real ya no está en este dispositivo. Vuelve a leer la copia.": "Esse mapa real não está mais neste dispositivo. Leia a cópia de novo.",

  // core/db/settings.mjs
  "Falta la carpeta de respaldos": "Falta a pasta de backups",
  "La ruta de la carpeta de respaldos es demasiado larga": "O caminho da pasta de backups é longo demais",
  "Las copias que se guardan deben ser entre 1 y 1000": "As cópias guardadas devem ser entre 1 e 1000",
  "Falta la carpeta de sincronización": "Falta a pasta de sincronização",
  "La ruta de la carpeta de sincronización es demasiado larga": "O caminho da pasta de sincronização é longo demais",
  "Escribe un nombre para este dispositivo": "Escreva um nome para este dispositivo",
  "El nombre del dispositivo es demasiado largo (máximo {max} letras)": "O nome do dispositivo é longo demais (máximo {max} letras)",
  "Ajuste desconocido: \"{key}\"": "Configuração desconhecida: \"{key}\"",

  // core/db/snapshots.mjs
  "La foto del mapa debe ser una imagen PNG": "A foto do mapa precisa ser uma imagem PNG",
  "La foto del mapa es demasiado grande (máximo 32 MB)": "A foto do mapa é grande demais (máximo 32 MB)",
  "La escala de la foto debe ser un número mayor que cero": "A escala da foto precisa ser um número maior que zero",
  "No existe esa foto del mapa": "Essa foto do mapa não existe",

  // core/db/sql.mjs
  "Otro programa está usando la base de datos de la app. Ciérralo y vuelve a intentarlo.": "Outro programa está usando o banco de dados do app. Feche-o e tente de novo.",
  "Una parte de tus datos está dañada y no se puede leer.": "Uma parte dos seus dados está danificada e não dá para ler.",
  "No queda espacio para guardar. Libera espacio y vuelve a intentarlo: lo que ya tenías sigue igual.": "Não há mais espaço para salvar. Libere espaço e tente de novo: o que você já tinha continua igual.",
  "El archivo de tus datos está dañado y no se puede leer.": "O arquivo dos seus dados está danificado e não dá para ler.",
  "transaction() no acepta funciones asíncronas": "transaction() não aceita funções assíncronas",

  // core/db/transfer.mjs
  "Elige si el archivo se agrega como mundo nuevo o se une con uno tuyo": "Escolha se o arquivo entra como mundo novo ou se é unido a um mundo seu",
  "No existe el mundo con el que quieres unir el archivo": "O mundo ao qual você quer unir o arquivo não existe",
  "No se puede unir con «{name}»: tiene otra semilla. Solo se unen mundos con la misma semilla.": "Não dá para unir com “{name}”: a seed é outra. Só dá para unir mundos com a mesma seed.",

  // core/db/validate.mjs
  "{label}: faltan los datos": "{label}: faltam os dados",
  "{label}: el campo \"{key}\" no se puede guardar": "{label}: o campo \"{key}\" não pode ser salvo",
  "{label}: \"{value}\" no es una opción válida (puede ser: {allowed})": "{label}: \"{value}\" não é uma opção válida (pode ser: {allowed})",
  "{label}: falta este dato": "{label}: falta este dado",
  "{label}: hay demasiado texto (máximo {max} caracteres)": "{label}: há texto demais (máximo {max} caracteres)",
  "{label}: debe ser texto": "{label}: precisa ser texto",
  "{label}: debe ser un número entero": "{label}: precisa ser um número inteiro",
  "{label}: debe ser sí o no": "{label}: precisa ser sim ou não",
  "La semilla debe ser un número entero": "A seed precisa ser um número inteiro",
  "La semilla no cabe en 64 bits": "A seed não cabe em 64 bits",
  "Versión del juego no válida: \"{value}\". Ejemplo: 1.21.132": "Versão do jogo inválida: \"{value}\". Exemplo: 1.21.132",
  "Falta la versión de generación": "Falta a versão de geração",
  "Versión de generación no válida: \"{value}\"": "Versão de geração inválida: \"{value}\"",
  "{label}: debe ser una fecha ISO 8601": "{label}: precisa ser uma data ISO 8601",

  // core/db/world-files.mjs
  "Con las fotos de los marcadores, el archivo pesa demasiado. Expórtalo sin ellas.": "Com as fotos dos marcadores, o arquivo fica grande demais. Exporte sem elas.",
  "Lo hizo una versión más nueva de la app: usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas para importarlo.": "Foi feito por uma versão mais nova do app: usa a geração {unknown}, que esta versão ainda não conhece. Atualize o Bedrock Atlas para importar.",
  "No se pudo importar el archivo ({message}). Tus datos quedaron como estaban.": "Não foi possível importar o arquivo ({message}). Seus dados ficaram como estavam.",

  // core/db/worlds.mjs
  "Plataforma": "Plataforma",
  "Carpeta del mundo": "Pasta do mundo",
  "Mapa descargado": "Mapa baixado",
  "Fecha de apertura": "Data de abertura",
  "Cambios del mundo": "Alterações do mundo",
  "Ese mundo de la PC ya está en tus mundos": "Esse mundo do PC já está nos seus mundos",

  // core/photos/format.mjs
  "La foto debe ser una imagen WebP o JPEG": "A foto deve ser uma imagem WebP ou JPEG",
  "La foto pesa demasiado (máximo {max} MB)": "A foto é grande demais (máximo {max} MB)",
  "Fotos del marcador: los datos no son válidos": "Fotos do marcador: os dados não são válidos",
  "Un marcador puede tener hasta {max} fotos": "Um marcador pode ter até {max} fotos",

  // core/real-map/build.mjs
  "Este mundo es demasiado grande para guardar su mapa real.": "Este mundo é grande demais para salvar o mapa real dele.",
  "Esta copia no tiene nada construido ni explorado en la superficie.": "Esta cópia não tem nada construído nem explorado na superfície.",

  // core/real-map/format.mjs
  "Este mapa real se guardó con una versión más nueva de la app. Actualízala para verlo.": "Este mapa real foi salvo com uma versão mais nova do app. Atualize o app para ver.",

  // core/real-map/leveldb.mjs
  "La copia del mundo está dañada o incompleta.": "A cópia do mundo está danificada ou incompleta.",

  // core/sync/folder-port.mjs
  "Bedrock Atlas ya no tiene permiso para usar la carpeta de sincronización. Elígela otra vez en Ajustes.": "O Bedrock Atlas não tem mais permissão para usar a pasta de sincronização. Escolha-a de novo em Configurações.",
  "No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez en Ajustes.": "A pasta de sincronização não foi encontrada. Se você a moveu ou renomeou, escolha-a de novo em Configurações.",
  "La nube todavía está cargando la carpeta de sincronización. Se vuelve a intentar solo.": "A nuvem ainda está carregando a pasta de sincronização. O app tenta de novo sozinho.",
  "La nube no pudo mostrar la carpeta de sincronización completa. Revisa tu conexión: se vuelve a intentar solo.": "A nuvem não conseguiu mostrar a pasta de sincronização inteira. Confira sua conexão: o app tenta de novo sozinho.",
  "La carpeta de sincronización tardó demasiado en responder. Se vuelve a intentar solo.": "A pasta de sincronização demorou demais para responder. O app tenta de novo sozinho.",
  "La carpeta no dejó guardar el archivo. Elige otra.": "A pasta não deixou salvar o arquivo. Escolha outra.",
  "La app donde está la carpeta no respondió bien. Se vuelve a intentar solo.": "O app onde fica a pasta não respondeu direito. Vai tentar de novo sozinho.",
  "No se pudo usar la carpeta de sincronización.": "Não foi possível usar a pasta de sincronização.",
  "El archivo desapareció mientras se leía. Se vuelve a intentar solo.": "O arquivo sumiu enquanto era lido. O app tenta de novo sozinho.",
  "El archivo tardó demasiado en abrirse (puede que la nube lo esté bajando). Se vuelve a intentar solo.": "O arquivo demorou demais para abrir (talvez a nuvem esteja baixando). O app tenta de novo sozinho.",
  "El archivo es demasiado grande.": "O arquivo é grande demais.",
  "El archivo está dañado (no es texto).": "O arquivo está danificado (não é texto).",
  "No se pudo leer el archivo.": "Não foi possível ler o arquivo.",
  "No se pudo leer la carpeta de sincronización.": "Não foi possível ler a pasta de sincronização.",
  "Todavía no se pudo leer lo que este dispositivo había guardado. {problem}": "Ainda não foi possível ler o que este dispositivo tinha salvado. {problem}",
  "No se pudo guardar en la carpeta de sincronización.": "Não foi possível salvar na pasta de sincronização.",

  // core/sync/format.mjs
  "El archivo es demasiado grande para ser de sincronización.": "O arquivo é grande demais para ser de sincronização.",
  "El archivo está dañado.": "O arquivo está danificado.",
  "El archivo está incompleto o dañado. Si todavía se está bajando, se arregla solo.": "O arquivo está incompleto ou danificado. Se ainda estiver baixando, se resolve sozinho.",
  "El archivo no es de sincronización de Bedrock Atlas.": "O arquivo não é de sincronização do Bedrock Atlas.",
  "Lo escribió una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas en este dispositivo.": "Foi escrito por uma versão mais nova do app (formato {format}). Atualize o Bedrock Atlas neste dispositivo.",
  "El archivo no dice de qué dispositivo es.": "O arquivo não diz de qual dispositivo é.",
  "El archivo dice ser de otro dispositivo: puede ser una copia hecha a mano.": "O arquivo diz ser de outro dispositivo: pode ser uma cópia feita à mão.",
  "El archivo está incompleto: falta la lista de borrados (\"deleted\").": "O arquivo está incompleto: falta a lista de excluídos (\"deleted\").",
  "El archivo tiene un error en el mundo {n} («{name}»)": "O arquivo tem um erro no mundo {n} (“{name}”)",
  "El archivo tiene un error en el mundo {n}": "O arquivo tem um erro no mundo {n}",
  "Hay dos mundos con el mismo id": "Há dois mundos com o mesmo id",
  "Id del mundo": "Id do mundo",
  "Hay dos marcas de la misma estructura": "Há duas marcações da mesma estrutura",
  "Hay dos marcadores con el mismo id": "Há dois marcadores com o mesmo id",
  "Fecha de borrado": "Data de exclusão",
  "El archivo tiene un error en el mundo borrado {n}": "O arquivo tem um erro no mundo excluído {n}",
  "Id del marcador": "Id do marcador",
  "El archivo tiene un error en el marcador borrado {n}": "O arquivo tem um erro no marcador excluído {n}",
  "El archivo tiene un error en la marca borrada {n}": "O arquivo tem um erro na marcação excluída {n}",
  "Fecha del archivo": "Data do arquivo",
  "Los datos del archivo no son válidos": "Os dados do arquivo não são válidos",
  "Los otros ids del mundo deben ser una lista": "Os outros ids do mundo precisam ser uma lista",
  "Otro id del mundo": "Outro id do mundo",
  "El mundo tiene demasiados ids": "O mundo tem ids demais",
  "Fecha de la plataforma": "Data da plataforma",
  "Fecha de creación": "Data de criação",
  "Fecha de cambio": "Data de alteração",
  "{label}: no es un id válido": "{label}: não é um id válido",

  // core/sync/google-drive.mjs
  "Bedrock Atlas ya no tiene permiso para usar tu Google Drive. Toca «Conectar con Google» otra vez en Ajustes.": "O Bedrock Atlas não tem mais permissão para usar seu Google Drive. Toque em “Conectar com o Google” de novo em Configurações.",
  "No se pudo llegar a Google Drive. Revisa tu conexión: se vuelve a intentar solo.": "Não foi possível acessar o Google Drive. Confira sua conexão: o app tenta de novo sozinho.",
  "Google Drive no está respondiendo bien. Se vuelve a intentar solo.": "O Google Drive não está respondendo direito. O app tenta de novo sozinho.",
  "Tu Google Drive está lleno. Libera espacio para que se guarden tus cambios.": "Seu Google Drive está cheio. Libere espaço para que suas mudanças sejam salvas.",
  "La sincronización con Google no está disponible por ahora. Mientras tanto, puedes usar una carpeta compartida.": "A sincronização com o Google não está disponível por enquanto. Enquanto isso, você pode usar uma pasta compartilhada.",
  "El archivo ya no está en Google Drive.": "O arquivo não está mais no Google Drive.",

  // core/sync/photo-sync.mjs
  "Una foto llegó incompleta o dañada. Se vuelve a pedir sola.": "Uma foto chegou incompleta ou danificada. O app pede de novo sozinho.",
  "Una foto se guardó con una versión más nueva de la app. Actualízala para verla.": "Uma foto foi salva com uma versão mais nova do app. Atualize o app para ver.",
  "No queda espacio en este dispositivo para guardar las fotos.": "Não há mais espaço neste dispositivo para salvar as fotos.",
  "No se pudo guardar una foto en este dispositivo.": "Não foi possível salvar uma foto neste dispositivo.",
  "Una foto de este dispositivo está dañada y no se puede mandar.": "Uma foto deste dispositivo está danificada e não pode ser enviada.",
  "No hay espacio en tu Google Drive para las fotos. Libera espacio y se mandan solas.": "Não há espaço no seu Google Drive para as fotos. Libere espaço e elas são enviadas sozinhas.",
  "No se pudieron pasar las fotos de tus marcadores.": "Não foi possível transferir as fotos dos seus marcadores.",

  // core/sync/port-sync.mjs
  "Aquí solo se puede sincronizar con Google.": "Aqui só dá para sincronizar com o Google.",
  "Elige la carpeta con el botón «Elegir carpeta…».": "Escolha a pasta com o botão “Escolher pasta…”.",
  "No se pudo revisar la carpeta.": "Não foi possível verificar a pasta.",
  "Bedrock Atlas no tiene permiso para usar esa carpeta. Elígela otra vez.": "O Bedrock Atlas não tem permissão para usar essa pasta. Escolha-a de novo.",
  "No se pudo revisar la carpeta de sincronización.": "Não foi possível verificar a pasta de sincronização.",
  "No se pudo hacer la copia de seguridad interna.": "Não foi possível fazer a cópia de segurança interna.",
  "La sincronización está apagada: primero conecta Google o elige una carpeta.": "A sincronização está desligada: primeiro conecte o Google ou escolha uma pasta.",

  // core/sync/real-map-sync.mjs
  "Un archivo del mapa real llegó incompleto o dañado. Se vuelve a pedir solo.": "Um arquivo do mapa real chegou incompleto ou danificado. O app pede de novo sozinho.",
  "No queda espacio en este dispositivo para guardar el mapa real.": "Não há mais espaço neste dispositivo para salvar o mapa real.",
  "No se pudo guardar el mapa real en este dispositivo.": "Não foi possível salvar o mapa real neste dispositivo.",
  "Al mapa real todavía le faltan archivos por llegar. Se vuelve a intentar solo.": "Ainda faltam chegar arquivos do mapa real. O app tenta de novo sozinho.",
  "No hay espacio en tu Google Drive para el mapa real. Libera espacio y se manda solo.": "Não há espaço no seu Google Drive para o mapa real. Libere espaço e ele é enviado sozinho.",
  "No se pudo pasar el mapa real.": "Não foi possível transferir o mapa real.",

  // core/sync/round.mjs
  "Usa la generación {unknown}, que esta versión todavía no conoce. Actualiza Bedrock Atlas en este dispositivo.": "Usa a geração {unknown}, que esta versão ainda não conhece. Atualize o Bedrock Atlas neste dispositivo.",
  "«{name}»": "“{name}”",
  "El mundo {name} no se unió: aquí ya hay uno con el mismo id y otra semilla. Lo demás sí se sincroniza.": "O mundo {name} não foi unido: aqui já existe um com o mesmo id e outra seed. O resto é sincronizado normalmente.",
  "Los mundos {names} no se unieron: aquí ya hay otros con los mismos ids y otra semilla. Lo demás sí se sincroniza.": "Os mundos {names} não foram unidos: aqui já existem outros com os mesmos ids e outra seed. O resto é sincronizado normalmente.",
  "No se pudo hacer la copia de seguridad.": "Não foi possível fazer a cópia de segurança.",
  "No se sincronizó para no arriesgar tus datos. {problem}": "Não foi sincronizado para não arriscar seus dados. {problem}",

  // core/worlds/atlas-file.mjs
  "Este archivo no es de Bedrock Atlas.": "Este arquivo não é do Bedrock Atlas.",
  "El archivo es demasiado grande para ser de Bedrock Atlas.": "O arquivo é grande demais para ser do Bedrock Atlas.",
  "Este archivo no es de Bedrock Atlas. No se pudo leer: o es otro tipo de archivo o está incompleto.": "Este arquivo não é do Bedrock Atlas. Não foi possível ler: ou é outro tipo de arquivo ou está incompleto.",
  "Lo hizo una versión más nueva de la app (formato {format}). Actualiza Bedrock Atlas para importarlo.": "Foi feito por uma versão mais nova do app (formato {format}). Atualize o Bedrock Atlas para importar.",
  "Fecha de exportación": "Data de exportação",
  "Los datos del mundo no son válidos": "Os dados do mundo não são válidos",
  "El archivo tiene un error en la foto {n}": "O arquivo tem um erro na foto {n}",
  "El archivo tiene un error en la foto de marcador {n}": "O arquivo tem um erro na foto de marcador {n}",
  "Hay dos fotos con el mismo id": "Há duas fotos com o mesmo id",
  "El archivo tiene un error en la marca {n} ({type})": "O arquivo tem um erro na marcação {n} ({type})",
  "El archivo tiene un error en la marca {n}": "O arquivo tem um erro na marcação {n}",
  "El archivo tiene un error en el marcador {n} («{name}»)": "O arquivo tem um erro no marcador {n} (“{name}”)",
  "El archivo tiene un error en el marcador {n}": "O arquivo tem um erro no marcador {n}",
  "La semilla debe ser un número entero de 64 bits escrito como texto (por ejemplo \"-1835621934\").": "A seed precisa ser um número inteiro de 64 bits escrito como texto (por exemplo \"-1835621934\").",
  "La semilla no cabe en 64 bits.": "A seed não cabe em 64 bits.",
  "Una estructura movida necesita sus coordenadas X y Z reales": "Uma estrutura movida precisa das coordenadas X e Z reais",
  "El id del marcador no es válido": "O id do marcador não é válido",
  "El id de la foto no es válido": "O id da foto não é válido",
  "La imagen de la foto está dañada": "A imagem da foto está danificada",
  "Fecha de la foto": "Data da foto",
  "El archivo está incompleto: falta la lista \"{key}\".": "O arquivo está incompleto: falta a lista \"{key}\".",
  "Faltan los datos": "Faltam os dados",
  "{label}: la fecha no es posible": "{label}: essa data não é possível",
  "{name} (importado)": "{name} (importado)",
  "{name} (importado {n})": "{name} (importado {n})",

  // core/worlds/leveldat.mjs
  "level.dat truncado o dañado": "level.dat truncado ou danificado",
  "level.dat con un largo negativo": "level.dat com um comprimento negativo",
  "level.dat tiene demasiados datos para ser de un mundo": "O level.dat tem dados demais para ser de um mundo",
  "Tipo NBT desconocido: {type}": "Tipo NBT desconhecido: {type}",
  "level.dat no empieza con un compound NBT": "level.dat não começa com um compound NBT",
  "level.dat sin RandomSeed": "level.dat sem RandomSeed",

  // core/worlds/player.mjs
  "No se entendió dónde te quedaste en este mundo.": "Não deu para entender onde você parou neste mundo.",

  // core/zones/area.mjs
  "El radio de una zona va de 1 a {max} bloques": "O raio de uma zona vai de 1 a {max} blocos",
  "Zona: los datos no son válidos": "Zona: os dados não são válidos",
  "Una zona puede tener hasta {max} esquinas": "Uma zona pode ter até {max} cantos",
  "La zona es demasiado grande: cada esquina puede estar hasta a {max} bloques de su marcador": "A zona é grande demais: cada canto pode ficar a até {max} blocos do seu marcador",
  "Una zona necesita al menos 3 esquinas distintas": "Uma zona precisa de pelo menos 3 cantos diferentes",
  "La zona no encierra nada: mueve una de sus esquinas": "A zona não cerca nada: mova um dos cantos",

  // platform/desktop/backups.mjs
  "la copia quedó dañada": "a cópia ficou danificada",
  "Ese respaldo no es válido": "Esse backup não é válido",
  "Ese respaldo ya no está en la carpeta": "Esse backup não está mais na pasta",

  // platform/desktop/bedrock-worlds.mjs
  "El level.dat es demasiado grande para ser de un mundo.": "O level.dat é grande demais para ser de um mundo.",
  "No se pudo leer la carpeta de mundos del juego ({unreadable}). Revisa que tengas permiso para abrirla.": "Não foi possível ler a pasta de mundos do jogo ({unreadable}). Veja se você tem permissão para abri-la.",

  // platform/desktop/database.mjs
  "El archivo de tus datos (atlas.db) está dañado.": "O arquivo dos seus dados (atlas.db) está danificado.",
  "No se pudo abrir el respaldo: {message}": "Não foi possível abrir o backup: {message}",
  "El archivo no es un respaldo de Bedrock Atlas o está dañado": "O arquivo não é um backup do Bedrock Atlas ou está danificado",
  "El respaldo está dañado": "O backup está danificado",
  "Ahora no se puede leer ese respaldo: otro programa lo tiene abierto o la nube todavía no lo baja. Inténtalo en un rato.": "Esse backup não pode ser lido agora: outro programa está com ele aberto ou a nuvem ainda não o baixou. Tente de novo daqui a pouco.",

  // platform/desktop/folders.mjs
  "No guardamos archivos en la carpeta de mundos del juego. Elige otra, por ejemplo una de OneDrive o Documentos.": "Não salvamos arquivos na pasta de mundos do jogo. Escolha outra, por exemplo uma do OneDrive ou de Documentos.",

  // platform/desktop/google-auth.mjs
  "Falta el permiso: en la página de Google, deja marcada la casilla para que Bedrock Atlas guarde sus datos en tu Drive.": "Falta a permissão: na página do Google, deixe marcada a caixa para que o Bedrock Atlas salve os dados dele no seu Drive.",
  "Se acabó el tiempo para dar el permiso en el navegador. Vuelve a tocar «Conectar con Google».": "Acabou o tempo para dar a permissão no navegador. Toque em “Conectar com o Google” de novo.",
  "Google no aceptó la conexión. Vuelve a intentar en un rato.": "O Google não aceitou a conexão. Tente de novo daqui a pouco.",
  "Tu sistema no puede guardar el permiso de forma segura, así que no se guardó. Puedes sincronizar con una carpeta compartida.": "Seu sistema não consegue guardar a permissão de forma segura, então ela não foi salva. Você pode sincronizar com uma pasta compartilhada.",
  "No se conectó": "Não conectou",
  "Puedes cerrar esta pestaña y volver a Bedrock Atlas.": "Você pode fechar esta aba e voltar ao Bedrock Atlas.",
  "Ya puedes cerrar esta pestaña y volver a Bedrock Atlas.": "Agora você pode fechar esta aba e voltar ao Bedrock Atlas.",
  "No se pudo abrir el navegador. Vuelve a intentar.": "Não foi possível abrir o navegador. Tente de novo.",

  // platform/desktop/real-map/read.mjs
  "Se canceló la lectura de la copia.": "A leitura da cópia foi cancelada.",
  "No se pudo leer la copia del mundo.": "Não foi possível ler a cópia do mundo.",
  "En esa carpeta hay varios mundos. Elige la carpeta de uno.": "Há vários mundos nessa pasta. Escolha a pasta de um só.",
  "Esa carpeta no es de un mundo de Bedrock. Elige la que tiene adentro «db» y «level.dat».": "Essa pasta não é de um mundo do Bedrock. Escolha a que tem “db” e “level.dat” dentro.",
  "Este mundo se guardó con una versión muy vieja del juego. Ábrelo una vez en Minecraft para que se actualice y prueba otra vez.": "Este mundo foi salvo com uma versão muito antiga do jogo. Abra uma vez no Minecraft para ele se atualizar e tente de novo.",
  "No se pudo leer este mundo. Si lo tienes abierto en Minecraft, ciérralo y prueba otra vez.": "Não foi possível ler este mundo. Se ele estiver aberto no Minecraft, feche e tente de novo.",

  // platform/desktop/real-map/reading.mjs
  "Falta la carpeta o el archivo del mundo": "Falta a pasta ou o arquivo do mundo",
  "Ya se está leyendo otra copia. Espera a que termine.": "Outra cópia já está sendo lida. Espere terminar.",

  // platform/desktop/real-map/world-db.mjs
  "No se pudo leer la copia: otro programa la está usando. Si tienes ese mundo abierto en Minecraft, ciérralo y prueba otra vez.": "Não foi possível ler a cópia: outro programa está usando. Se esse mundo estiver aberto no Minecraft, feche e tente de novo.",

  // platform/desktop/real-map/zip.mjs
  "Ese archivo no es una copia de un mundo de Bedrock, o está dañado. Elige un .mcworld.": "Esse arquivo não é uma cópia de um mundo do Bedrock, ou está danificado. Escolha um .mcworld.",
  "No hay espacio en el disco para abrir ese archivo: hacen falta {size} GB libres por un momento.": "Não há espaço no disco para abrir esse arquivo: são necessários {size} GB livres por um momento.",

  // platform/desktop/recovery.mjs
  "Otro programa tiene abierto {dbPath}. Ciérralo y vuelve a abrir Bedrock Atlas. No se cambió nada.": "Outro programa está com {dbPath} aberto. Feche-o e abra o Bedrock Atlas de novo. Nada foi alterado.",
  "No se pudieron recuperar tus datos: {message}. No se cambió nada.": "Não foi possível recuperar seus dados: {message}. Nada foi alterado.",

  // platform/desktop/services.mjs
  "Falta la carpeta de datos de la app": "Falta a pasta de dados do app",
  "La base de datos está cerrada": "O banco de dados está fechado",
  "No se encuentra la carpeta de respaldos. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.": "A pasta de backups não foi encontrada. Se você a moveu ou renomeou, escolha-a de novo. Se está na nuvem ou em outro disco, veja se está conectada.",
  "Una parte de tus datos está dañada y ya no se pueden respaldar. Cierra Bedrock Atlas y vuelve a abrirlo: te va a ofrecer restaurar el último respaldo sano.": "Uma parte dos seus dados está danificada e não dá mais para fazer backup deles. Feche o Bedrock Atlas e abra de novo: ele vai oferecer restaurar o último backup íntegro.",
  "No se pudo hacer el respaldo en {target}: {why}": "Não foi possível fazer o backup em {target}: {why}",
  "El respaldo se hizo, pero no se pudieron guardar todas las fotos de tus marcadores: {why}": "O backup foi feito, mas não foi possível salvar todas as fotos dos seus marcadores: {why}",
  "Ahora no se puede leer: otro programa lo tiene abierto o la nube todavía no lo baja.": "Não pode ser lido agora: outro programa está com ele aberto ou a nuvem ainda não o baixou.",
  "El archivo está dañado y no se puede restaurar.": "O arquivo está danificado e não pode ser restaurado.",
  "Cierra Bedrock Atlas y vuelve a abrirlo. Hay una copia de todo como estaba en {path}.": "Feche o Bedrock Atlas e abra de novo. Há uma cópia de tudo como estava em {path}.",
  "Cierra Bedrock Atlas y vuelve a abrirlo.": "Feche o Bedrock Atlas e abra de novo.",
  "Tus datos quedaron como estaban.": "Seus dados ficaram como estavam.",
  "Lo que tenías antes está en el respaldo «Antes de restaurar».": "O que você tinha antes está no backup “Antes de restaurar”.",
  "Ese archivo no es un respaldo de Bedrock Atlas": "Esse arquivo não é um backup do Bedrock Atlas",
  "Ese respaldo es de una versión más nueva de la app. Actualízala para poder restaurarlo.": "Esse backup é de uma versão mais nova do app. Atualize o app para poder restaurar.",
  "Ese respaldo usa la generación {unknown}, que esta versión de la app todavía no conoce. Actualiza Bedrock Atlas para poder restaurarlo.": "Esse backup usa a geração {unknown}, que esta versão do app ainda não conhece. Atualize o Bedrock Atlas para poder restaurá-lo.",
  "Otro programa tiene abierto el archivo de tus datos (atlas.db). Ciérralo y vuelve a intentarlo.": "Outro programa está com o arquivo dos seus dados (atlas.db) aberto. Feche-o e tente de novo.",
  "No se pudo restaurar el respaldo.": "Não foi possível restaurar o backup.",
  "No está el archivo de tus datos (atlas.db).": "O arquivo dos seus dados (atlas.db) não está lá.",
  "La generación \"{name}\" no existe. Elige una de la lista.": "A geração \"{name}\" não existe. Escolha uma da lista.",
  "Mundo: faltan los datos": "Mundo: faltam os dados",
  "Falta la semilla": "Falta a seed",
  "No se borró «{name}»: antes de borrar un mundo se guarda un respaldo y no se pudo. {message}": "“{name}” não foi excluído: antes de excluir um mundo o app salva um backup, e não deu. {message}",
  "Esta versión de la app no se puede conectar con Google. Usa una carpeta compartida.": "Esta versão do app não consegue conectar com o Google. Use uma pasta compartilhada.",
  "Elige una carpeta completa para los respaldos": "Escolha um caminho de pasta completo para os backups",
  "No se pudo usar esa carpeta: {message}": "Não foi possível usar essa pasta: {message}",
  "Falta dónde guardar el archivo": "Falta dizer onde salvar o arquivo",
  "Elige la carpeta completa donde guardar el archivo": "Escolha o caminho completo da pasta onde salvar o arquivo",
  "No existe la carpeta {target}": "A pasta {target} não existe",
  "Elige una carpeta completa para sincronizar": "Escolha um caminho de pasta completo para sincronizar",
  "Elige una carpeta fuera de los datos de la app, por ejemplo una de OneDrive o Google Drive.": "Escolha uma pasta fora dos dados do app, por exemplo uma do OneDrive ou do Google Drive.",
  "No se pudo usar esa carpeta. Elige otra donde puedas guardar archivos.": "Não foi possível usar essa pasta. Escolha outra onde você possa salvar arquivos.",
  "Falta el archivo": "Falta o arquivo",
  "No se encontró el archivo. Puede que se haya movido o borrado.": "O arquivo não foi encontrado. Talvez tenha sido movido ou apagado.",
  "Eso no es un archivo": "Isso não é um arquivo",

  // platform/desktop/sync-folder.mjs
  "No se encuentra la carpeta de sincronización. Si la moviste o le cambiaste el nombre, elígela otra vez. Si está en la nube o en otro disco, revisa que esté conectada.": "A pasta de sincronização não foi encontrada. Se você a moveu ou renomeou, escolha-a de novo. Se está na nuvem ou em outro disco, veja se está conectada.",
  "El archivo está ocupado: puede que la nube lo esté subiendo o bajando. Se vuelve a intentar solo.": "O arquivo está ocupado: talvez a nuvem esteja enviando ou baixando. O app tenta de novo sozinho.",
  "No se pudo leer la carpeta de sincronización. Se vuelve a intentar solo.": "Não foi possível ler a pasta de sincronização. O app tenta de novo sozinho.",
  "No se pudo guardar en la carpeta de sincronización. Se vuelve a intentar solo.": "Não foi possível salvar na pasta de sincronização. O app tenta de novo sozinho.",
  "No queda espacio para guardar en la carpeta de sincronización.": "Não há espaço para salvar na pasta de sincronização.",
  "En la carpeta de sincronización no se puede guardar: es de solo lectura.": "Não dá para salvar na pasta de sincronização: ela é somente leitura.",
  "Windows no deja abrir la carpeta de sincronización. Revisa que tengas permiso o elige otra.": "O Windows não deixa abrir a pasta de sincronização. Veja se você tem permissão ou escolha outra.",
  "No se pudo guardar en la carpeta de sincronización: otro programa tiene ocupado el archivo (casi siempre es la nube mientras lo sube). Se vuelve a intentar solo.": "Não foi possível salvar na pasta de sincronização: outro programa está usando o arquivo (quase sempre é a nuvem enquanto envia). O app tenta de novo sozinho.",
  "No se pudo guardar {target}: {message}": "Não foi possível salvar {target}: {message}",
  "No se pudo leer el archivo. Se vuelve a intentar solo.": "Não foi possível ler o arquivo. O app tenta de novo sozinho.",
  "Todavía no se pudo leer lo que este dispositivo había guardado en la carpeta. {problem}": "Ainda não foi possível ler o que este dispositivo tinha salvado na pasta. {problem}",

  // platform/mobile/db-worker.mjs
  "Dentro de la app, en este teléfono": "Dentro do app, neste celular",

  // platform/mobile/host.mjs
  "Operación desconocida: {op}": "Operação desconhecida: {op}",
  "El teléfono tardó demasiado en responder. Se vuelve a intentar solo.": "O celular demorou demais para responder. O app tenta de novo sozinho.",
  "No se pudo enviar el pedido ({op}): {message}": "Não foi possível enviar o pedido ({op}): {message}",
  "La carpeta de sincronización solo se puede usar en la app del teléfono.": "A pasta de sincronização só pode ser usada no app do celular.",

  // platform/mobile/services.mjs
  "En el teléfono no se buscan mundos de la PC. Agrega el mundo escribiendo su semilla.": "No celular o app não busca mundos do PC. Adicione o mundo digitando a seed.",
  "En el teléfono no se pueden leer copias de mundos. Lee la copia en la app de la PC: el mapa llega aquí con la sincronización.": "No celular não dá para ler cópias de mundos. Leia a cópia no app do PC: o mapa chega aqui pela sincronização.",
  "Exportar e importar archivos .atlas.json todavía no está en el teléfono. Hazlo desde la app de la PC.": "Exportar e importar arquivos .atlas.json ainda não existe no celular. Faça isso no app do PC.",
  "Los respaldos en una carpeta solo están en la app de la PC. En el teléfono tus datos se guardan dentro de la app.": "Os backups em uma pasta só existem no app do PC. No celular seus dados são salvos dentro do app.",
  "En el teléfono solo se elige la carpeta de sincronización (Ajustes → Sincronización).": "No celular só dá para escolher a pasta de sincronização (Configurações → Sincronização).",
  "En el teléfono no hay explorador de archivos.": "No celular não há explorador de arquivos.",
  "Conectar con Google solo funciona en la app del teléfono.": "Conectar com o Google só funciona no app do celular.",
  "La app del teléfono se actualiza instalando la versión nueva.": "O app do celular é atualizado instalando a versão nova.",
  "En el teléfono no hay ventana compañera. Ábrela en la app de la PC.": "No celular não há janela companheira. Abra no app do PC.",
  "Almacenamiento privado de la app": "Armazenamento privado do app",
  "Falta la base de datos": "Falta o banco de dados",
  "Esto no está en la versión web de la app.": "Isto não está na versão web do app.",
  "Teléfono": "Celular",
  "Tus datos son de una versión más nueva de la app. Actualízala para abrirlos.": "Seus dados são de uma versão mais nova do app. Atualize o app para abri-los.",
  "No se borró «{name}»: antes de borrar un mundo se guarda una copia y no se pudo. {message}": "“{name}” não foi excluído: antes de excluir um mundo o app salva uma cópia, e não deu. {message}",
  "Esta función no está disponible ({name}).": "Esta função não está disponível ({name}).",

  // platform/mobile/sqlite.mjs
  "No se puede guardar el valor {n} de la consulta ({type})": "Não é possível salvar o valor {n} da consulta ({type})",
  "Bedrock Atlas ya está abierta en otra ventana o pestaña. Ciérrala y toca «Reintentar». Si no ves otra, cierra la app por completo y vuelve a abrirla.": "O Bedrock Atlas já está aberto em outra janela ou aba. Feche-a e toque em “Tentar de novo”. Se você não vir outra, feche o app por completo e abra de novo.",
  "No se pudo abrir el almacenamiento de la app: {message}": "Não foi possível abrir o armazenamento do app: {message}",
  "Este teléfono no permite guardar la base de datos (falta OPFS en el WebView). Actualiza \"Android System WebView\" desde la Play Store.": "Este celular não permite salvar o banco de dados (falta OPFS no WebView). Atualize o \"Android System WebView\" pela Play Store.",
  "Copia de seguridad desconocida: \"{kind}\"": "Cópia de segurança desconhecida: \"{kind}\"",
  "No se pudo hacer la copia de seguridad interna: {message}": "Não foi possível fazer a cópia de segurança interna: {message}",

  // platform/mobile/sync-folder.mjs
  "Tarjeta SD": "Cartão SD",
  "La sincronización solo funciona en la app del teléfono (aquí no está el selector de carpetas).": "A sincronização só funciona no app do celular (aqui não há seletor de pastas).",

  // platform/web/db-worker.mjs
  "Dentro del navegador, en este dispositivo": "Dentro do navegador, neste dispositivo",

  // platform/web/storage.mjs
  "Bedrock Atlas ya está abierta en otra pestaña o ventana. Para no mezclar tus datos, solo se usa en una a la vez: cierra la otra y toca «Reintentar».": "O Bedrock Atlas já está aberto em outra aba ou janela. Para não misturar seus dados, ele só funciona em uma por vez: feche a outra e toque em “Tentar de novo”.",
  "Este navegador no deja guardar tus datos aquí. Si es una ventana privada, abre la página en una normal. Si no, actualiza el navegador: en el iPhone hace falta iOS 16.4 o más nuevo.": "Este navegador não deixa salvar seus dados aqui. Se for uma janela privada, abra a página em uma normal. Se não for, atualize o navegador: no iPhone é preciso o iOS 16.4 ou mais novo.",
  "No queda espacio para guardar, así que esto no se guardó. Libera espacio en el dispositivo y vuelve a intentarlo: lo que ya tenías sigue igual.": "Não há espaço para salvar, então isto não foi salvo. Libere espaço no dispositivo e tente de novo: o que você já tinha continua igual.",
  "El dispositivo no tiene espacio, y la app necesita un poco para abrir tus datos. No se borró nada: libera espacio y toca «Reintentar».": "O dispositivo está sem espaço, e o app precisa de um pouco para abrir seus dados. Nada foi apagado: libere espaço e toque em “Tentar de novo”.",
  "El navegador cerró el acceso a tus datos y no se pudieron volver a abrir. No se borró nada: cierra Bedrock Atlas por completo y ábrela otra vez.": "O navegador fechou o acesso aos seus dados e não foi possível abri-los de novo. Nada foi apagado: feche o Bedrock Atlas por completo e abra de novo.",
  "El navegador cerró un momento el acceso a tus datos y esto quizá no se guardó. Ya se abrieron otra vez: revisa y vuelve a intentarlo.": "O navegador fechou por um momento o acesso aos seus dados e talvez isto não tenha sido salvo. Eles já foram abertos de novo: confira e tente outra vez.",

  // ui/src/companion/CompanionApp.jsx
  "Opacidad": "Opacidade",
  "Cambiar la opacidad": "Mudar a opacidade",
  "Agrandar la ventana": "Aumentar a janela",
  "Hacer chica la ventana": "Deixar a janela pequena",
  "Cerrar la ventana compañera": "Fechar a janela companheira",
  "bloque||junto al número": "bloco",
  "bloques||junto al número": "blocos",
  "¡Llegaste!": "Você chegou!",
  "Otro destino": "Outro destino",
  "Es aquí. Cruza un portal a la superficie.": "É aqui. Atravesse um portal para a Superfície.",
  "Es aquí. Cruza un portal al Nether.": "É aqui. Atravesse um portal para o Nether.",
  "Cuánto llevas del camino": "Quanto do caminho você já fez",
  "Elige a dónde vas en «Estoy aquí», en el mapa.": "Escolha para onde você vai em “Estou aqui”, no mapa.",
  "Los marcadores que hagas también salen aquí.": "Os marcadores que você criar também aparecem aqui.",
  "Hasta {axis} {value}": "Até {axis} {value}",
  "Aquí, en el Nether, es X {x}, Z {z}": "Aqui, no Nether, é X {x}, Z {z}",
  "Aquí, en la superficie, es X {x}, Z {z}": "Aqui, na Superfície, é X {x}, Z {z}",
  "Dejar de escribir": "Parar de digitar",
  "Lee dónde estás cuando el juego guarda": "Lê onde você está quando o jogo salva",
  "El juego está ocupado. {saved}": "O jogo está ocupado. {saved}",
  "No se pudo leer. Se intenta otra vez…": "Não foi possível ler. Tentando de novo…",
  "Leyendo tu partida…": "Lendo seu jogo…",
  "El juego todavía no guarda dónde estás": "O jogo ainda não salvou onde você está",
  "Seguir mi partida": "Acompanhar meu jogo",
  "Escribir dónde estoy": "Digitar onde estou",
  "Agrega un mundo en Bedrock Atlas para ver aquí hacia dónde caminar.": "Adicione um mundo no Bedrock Atlas para ver aqui para onde andar.",
  "¿Dónde estás? Prende «Seguir mi partida» o escribe tu X y tu Z.": "Onde você está? Ative “Acompanhar meu jogo” ou digite seu X e seu Z.",
  "¿Dónde estás? Escribe la X y la Z que ves en el juego.": "Onde você está? Digite o X e o Z que você vê no jogo.",

  // ui/src/companion/follow.mjs
  "Guardado hace {seconds} s": "Salvo há {seconds} s",
  "Guardado {when}": "Salvo {when}",

  // ui/src/screens/seeds/IdeaCards.jsx
  "Toca una idea y la busco": "Toque em uma ideia e eu procuro",

  // ui/src/screens/seeds/SeedFinder.jsx
  "Cualquiera||tamaño de isla": "Qualquer",
  "Chica||tamaño de isla": "Pequena",
  "Empiezas en una isla chica": "Você começa em uma ilha pequena",
  "Mediana||tamaño de isla": "Média",
  "Empiezas en una isla mediana": "Você começa em uma ilha média",
  "Grande||tamaño de isla": "Grande",
  "Empiezas en una isla grande": "Você começa em uma ilha grande",
  "Copiar la semilla {seed}": "Copiar a seed {seed}",
  "Mide unos {distance} de largo": "Tem cerca de {distance} de comprimento",
  "En el mar": "No mar",
  "En la isla": "Na ilha",
  "Agregar la semilla {seed} y ver su mapa": "Adicionar a seed {seed} e ver seu mapa",
  "Buscando… {n} encontrada de {checked} revisadas.": "Procurando… {n} encontrada de {checked} testadas.",
  "Buscando… {n} encontradas de {checked} revisadas.": "Procurando… {n} encontradas de {checked} testadas.",
  "Buscando… {checked} semillas revisadas.": "Procurando… {checked} seeds testadas.",
  "{n} semilla encontrada de {checked} revisadas.": "{n} seed encontrada de {checked} verificadas.",
  "{n} semillas encontradas de {checked} revisadas.": "{n} seeds encontradas de {checked} verificadas.",
  "{n} semilla encontrada de {checked} revisadas. Primero, las que tienen todo más cerca.": "{n} seed encontrada de {checked} testadas. Primeiro, as que têm tudo mais perto.",
  "{n} semillas encontradas de {checked} revisadas. Primero, las que tienen todo más cerca.": "{n} seeds encontradas de {checked} testadas. Primeiro, as que têm tudo mais perto.",
  "Ninguna de {checked} semillas empieza en una isla así. Pide menos cosas, más lejos del spawn u otro tamaño de isla.": "Nenhuma de {checked} seeds começa em uma ilha assim. Peça menos coisas, mais longe do spawn ou outro tamanho de ilha.",
  "Ninguna de {checked} semillas tiene todo eso tan cerca. Pide menos cosas, o más lejos del spawn.": "Nenhuma das {checked} seeds tem tudo isso tão perto. Peça menos coisas, ou mais longe do spawn.",
  "Búsqueda detenida: {checked} semillas revisadas.": "Busca parada: {checked} seeds testadas.",
  "Di qué quieres cerca del spawn, donde empieza tu mundo, y pruebo semillas hasta encontrar algunas. Todo se calcula en este dispositivo, sin internet.": "Diga o que quer perto do spawn, onde seu mundo começa, e eu testo seeds até encontrar algumas. Tudo é calculado neste dispositivo, sem internet.",
  "Qué quieres cerca del spawn": "O que você quer perto do spawn",
  "Qué quieres en la isla": "O que você quer na ilha",
  "Aquí solo sale lo de la superficie: prueba con otro nombre.": "Aqui só aparece o que é da Superfície: tente outro nome.",
  "Se pueden pedir hasta {max} cosas a la vez.": "Dá para pedir até {max} coisas de uma vez.",
  "Bloques desde el spawn, como mucho": "Blocos desde o spawn, no máximo",
  "Dónde empiezas": "Onde você começa",
  "Donde sea": "Em qualquer lugar",
  "En una isla": "Em uma ilha",
  "Tamaño de la isla": "Tamanho da ilha",
  "Una chica mide hasta unos {small} bloques de largo; una grande, más de {large}.": "Uma pequena tem até uns {small} blocos de comprimento; uma grande, mais de {large}.",
  "Todo sale en la misma isla. Lo del mar, como naufragios y monumentos, se busca alrededor.": "Tudo fica na mesma ilha. O que é do mar, como naufrágios e monumentos, é procurado ao redor.",
  "Falta decir qué quieres cerca o que empiezas en una isla.": "Falta dizer o que você quer por perto ou que começa em uma ilha.",
  "Detener": "Parar",
  "Buscar más": "Procurar mais",
  "Semillas encontradas": "Seeds encontradas",
  "Cambiaste lo que pides: toca «Buscar» para buscar otra vez.": "Você mudou o que pede: toque em “Buscar” para procurar de novo.",
  "Semilla {seed} copiada": "Seed {seed} copiada",
  "El spawn y el terreno son aproximados: en el juego puedes aparecer a unos bloques de donde dice el mapa. Las semillas sirven para la versión {version}, a {near} o menos del spawn.": "O spawn e o terreno são aproximados: no jogo você pode aparecer a alguns blocos de onde o mapa diz. As seeds servem para a versão {version}, a {near} ou menos do spawn.",
  "Aquí salen las semillas. Son números cortos, fáciles de escribir en cualquier plataforma.": "As seeds aparecem aqui. São números curtos, fáceis de digitar em qualquer plataforma.",
};
