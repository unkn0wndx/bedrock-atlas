# 0011. Sincronización en el teléfono con el selector de carpetas de Android

Fecha: 2026-12-22. Estado: aceptada.

## Contexto

La sincronización por carpeta (ADR 0009) funciona entre PCs: cada dispositivo escribe su archivo `atlas-sync-<id>.json` en una carpeta compartida (normalmente de OneDrive) y lee los de los demás. La app de Android (ADR 0010) la dejó pendiente. Lo que hacía falta resolver:

- **Llegar a la carpeta.** En Android una app no puede abrir la carpeta de OneDrive por su ruta. Lo que sí hay es el Storage Access Framework (SAF): el usuario elige una carpeta en el selector del sistema y la app recibe un permiso (`content://…/tree/…`) que puede guardar. Los proveedores que aparecen ahí son el almacenamiento del teléfono, la tarjeta SD y las apps que lo implementan (OneDrive, Google Drive…).
- **Dónde corre.** La base y los servicios viven en un Web Worker (ADR 0010). Un plugin de Capacitor solo se puede llamar desde la ventana.
- **El id del dispositivo.** Tiene que ser de este teléfono y no viajar: ni con una copia de la base ni con la copia de seguridad de Android (que guarda los datos del WebView y podría ponerle el mismo id a un teléfono nuevo, y entonces los dos escribirían el mismo archivo).
- **Cuándo.** Android puede detener una app en segundo plano en cualquier momento, sin aviso.
- **No perder datos.** Un borrado que llega de otro dispositivo se aplica solo; en la PC hay un respaldo `pre-sync` antes. En el teléfono no hay respaldos en carpeta.

Opciones para la carpeta:

1. **`@capacitor/filesystem`.** Solo maneja rutas (`Documents`, `Data`…), no permisos del SAF: no sirve para OneDrive y en Android 11 o más nuevo tampoco para carpetas de otras apps.
2. **Un plugin de la comunidad para el SAF.** Los que hay son grandes, con más de lo necesario, y agregan una dependencia que hay que seguir actualizando con Capacitor.
3. **Un plugin propio y chico** dentro de `app/android`, con solo lo que hace falta: elegir la carpeta, revisar el permiso, listar, leer y escribir.

## Decisión

- **Plugin propio** (opción 3): `FolderAccessPlugin.kt`, registrado en `MainActivity`. Kotlin compila con el soporte que ya trae el plugin de Android de Gradle, sin otro plugin. Todo lo que toca archivos corre en un hilo aparte, una operación a la vez.
- **La misma lógica que la PC.** Lo de `core/sync` (formato, `planSync`) y `core/db/sync.mjs` no cambia. Lo que repetían el escritorio y el teléfono se pasó a `core/sync/round.mjs`: leer los archivos de los demás saltando los que no sirven (`collectRemotes`), qué copia hace falta antes de aplicar (`safetyKindFor`) y el mensaje cuando no se pudo hacer (`blockedMessage`). `platform/desktop/services.mjs` usa lo mismo y se comporta igual que antes.
- **El Worker decide, la ventana hace.** `platform/mobile/sync.mjs` (desde el ADR 0019, `core/sync/port-sync.mjs`) corre en el Worker, junto a la base. Cuando necesita la carpeta, le pide la operación a la ventana por `postMessage` (`platform/mobile/host.mjs`) y la ventana llama al plugin (`app/mobile/folder-access.mjs`). Leer y escribir la carpeta pasa fuera de la cola de la base, para que un proveedor lento no trabe la interfaz; planear, hacer la copia y aplicar, dentro.
- **Escribir:** como en la PC, un `.tmp` que después se renombra. Si el proveedor no deja renombrar o borrar, se reescribe el archivo encima (`"wt"`). Quien lo lea a medias lo ve inválido, lo salta y lo vuelve a leer después; un archivo que falta un momento no borra nada.
- **Id del dispositivo** en `no_backup/atlas-device.json`, fuera de OPFS y de la copia de seguridad de Android. Lo da el plugin (`device()`) junto al nombre del teléfono.
- **La carpeta** se guarda en el ajuste `syncFolder` como el permiso `content://…`. Para mostrarla, `sync.status()` trae `folderLabel` ("Teléfono › Documents › Bedrock Atlas › Sincronización"). La capacidad nueva `folderPaths` (verdadera en la PC, falsa en el teléfono) le dice a la interfaz si la carpeta es una ruta o un permiso.
- **Cuándo:** al abrir, al volver a la app, cada 3 minutos en pantalla, 4 s después de un cambio local (solo escribe) y al salir de la pantalla (escribe enseguida y para). En segundo plano no.
- **Copias internas** en OPFS antes de aplicar un borrado de mundo (`pre-sync`) o un cambio de generación (`pre-gen-change`), con fecha en el nombre; se quedan las 3 más nuevas de cada tipo. Si la copia falla, no se aplica nada.

## Consecuencias

- El usuario elige la carpeta una vez; Android guarda el permiso aunque se cierre la app o se reinicie el teléfono. Si se pierde (desinstaló OneDrive, quitó el permiso), el estado lo dice y pide elegirla otra vez.
- Con el plan A (OneDrive en el selector) los cambios dependen de cuándo el proveedor de OneDrive baje los archivos nuevos; no lo pudimos probar (el emulador no tiene OneDrive y no entramos con ninguna cuenta). El plan B (FolderSync o Autosync copiando a una carpeta del teléfono) usa el mismo código y sí se probó con una carpeta local. Los dos se explican en Ajustes y en `docs/android.md`.
- Si la app se cierra mientras está en segundo plano y antes de que alcance a escribir, el cambio sigue en el teléfono y se escribe la próxima vez que se abra.
- Todavía no hay pantalla para volver a una copia interna del teléfono. Hoy se vuelve atrás restaurando en la PC su respaldo `pre-sync` (lo que vuelve se sincroniza al teléfono) o, en la versión de depuración, sacando el archivo desde `chrome://inspect`. Está en el roadmap.
- Un proveedor que le cambie el nombre al archivo (por ejemplo, que le agregue `.json` otra vez) hace que la escritura falle con un mensaje, en vez de dejar archivos con nombres que nadie lee.
- El plugin solo existe en la app de Android. Si la UI del teléfono se abre en un navegador, `atlas.sync` existe pero dice que la sincronización solo funciona en la app.

**Nota (2026-12-24):** un teléfono con la base nueva une su propio archivo antes de escribir encima, y sin copia interna no borra mundos ni cambia su generación ([ADR 0023](0023-datos-que-no-se-pierden-en-silencio.md)).
