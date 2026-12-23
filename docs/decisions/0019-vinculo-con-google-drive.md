# 0019. Vincular Google Drive con un botón

Fecha: 2026-12-23. Estado: **aceptada**. El botón está hecho y probado entre la PC y un teléfono; falta publicarlo (ver "Lo que queda").

## Contexto

La sincronización por carpeta (ADR 0009, 0011 y 0014) funciona con cualquier nube, pero hay que instalar la app de esa nube, elegir la misma carpeta en cada dispositivo y, en Android, que la nube aparezca en el selector de carpetas. OneDrive no apareció en el teléfono de prueba. Es la parte más difícil de la app para alguien que la usa por primera vez.

Lo más fácil es un botón **"Conectar con Google"** en cada dispositivo: se inicia sesión en el navegador, se acepta, y la app guarda ahí su archivo. Sin instalar nada más y sin elegir carpetas.

## Propuesta

- **Cada quien usa su cuenta.** Los datos van a su Drive. No hay servidor propio ni nadie más los ve.
- **Solo Google por ahora.** OneDrive pide lo mismo con otro proveedor y registrarla requiere una cuenta de Azure. Quien use OneDrive u otra nube sigue con la carpeta compartida, que no se quita.
- **Permiso mínimo:** solo la carpeta oculta de la app (`drive.appdata`), según el resultado de la prueba. Nunca el resto del Drive.
- **Mismo formato y misma unión.** Cambia el lugar donde se leen y escriben los `atlas-sync-<id>.json`, no lo que dicen. En cada dispositivo se usa la carpeta o Google, no las dos.
- **En la PC**, el permiso se da en el navegador del sistema y vuelve por `127.0.0.1` con PKCE. **En Android**, con la autorización de Google del teléfono (necesita los servicios de Google).
- **El acceso se guarda cifrado por el sistema**, fuera de la base: ni los respaldos ni la sincronización lo llevan.
- **"Desconectar" solo olvida el acceso en ese dispositivo.** No borra lo que hay en Drive ni desconecta a los demás. Nunca se le pide a Google quitar el permiso: eso lo quita en todos los clientes del proyecto, o sea en todos los dispositivos de esa persona.
- **Las credenciales de la app no van en el repo**, que es público: entran al compilar, desde los secretos de GitHub Actions.

## La prueba

La PC y el teléfono usan clientes de OAuth distintos del mismo proyecto. Google dice que solo "la aplicación" que creó los datos de la carpeta oculta los puede ver, pero no si eso es el cliente o el proyecto, y lo que se encuentra en foros se contradice. De eso depende todo, así que se probó antes de escribir código en la app, con un programa aparte que creaba archivos con un cliente y los buscaba con otro (ya no está en el repo).

**Resultado (2026-12-23, dos clientes de escritorio del mismo proyecto):**

| Dónde | ¿Lo ve el otro cliente? |
|---|---|
| Carpeta oculta de la app (`drive.appdata`) | Sí |
| Archivo normal en Mi unidad (`drive.file`) | Sí |

Qué se hace con cada resultado (se decidió antes de probar):

| Resultado | Qué se hace |
|---|---|
| **El otro cliente ve la carpeta oculta** (es lo que salió) | Se usa `drive.appdata`. Es lo ideal: no estorba en el Drive del usuario. |
| Solo ve el archivo normal | Se usa `drive.file`, con una carpeta "Bedrock Atlas" a la vista en Mi unidad. |
| No ve ninguno | El botón no sirve así entre PC y teléfono. Se queda la carpeta compartida y se busca otra forma. |

**Resultado con Android (2026-12-23, un cliente de escritorio y uno de Android del mismo proyecto):** los dos ven la misma carpeta oculta. Se probó con la app de depuración en un Galaxy S26 Ultra, tocando «Conectar con Google», y del lado de la PC con los servicios de la app y datos temporales:

| Qué | Resultado |
|---|---|
| Un mundo con un marcador, de la PC al teléfono | Llegó |
| Un marcador nuevo, del teléfono a la PC | Llegó |
| Renovar el acceso en la PC con el permiso guardado | Bien |

El mismo día se probó el botón en la ventana de la app de la PC, con el cliente definitivo de escritorio, una cuenta y datos temporales:

| Qué | Resultado |
|---|---|
| Conectar desde la ventana, con el permiso dado en el navegador | Bien; llegaron el mundo y los dos marcadores |
| El permiso en `google.json` | Cifrado; no se lee a simple vista |
| Cerrar la app y abrirla otra vez | Sigue conectada y sincroniza |
| «Desconectar» | Olvida el permiso y deja los datos; el otro cliente siguió conectado |

Falta probar el cliente definitivo de Android, que solo funciona con el APK firmado con la llave de la app.

## Cómo quedó hecho

- **Elegir Google es un valor más de `syncFolder`** (`GOOGLE_PLACE`, `google-drive:appDataFolder`). No hizo falta otro ajuste ni migrar la base, y no se puede tener la carpeta y Google a la vez.
- **Drive se usa como una carpeta.** `core/sync/google-drive.mjs` tiene las mismas operaciones que la carpeta del teléfono (`FolderPort`, `core/sync/folder-port.mjs`): listar, leer y escribir. Solo recibe `fetch` y de dónde sale el acceso, así que es igual en la PC y en Android.
- **Un solo control para lo que va por internet.** Lo que ya hacía el teléfono (leer y escribir fuera de la cola de la base, unir dentro) pasó a `core/sync/port-sync.mjs`. La PC lo usa con Google; sus carpetas siguen con el disco directo en `services.mjs`.
- **PC** (`platform/desktop/google-auth.mjs`): el permiso queda en `google.json`, en los datos de la app, cifrado con `safeStorage` de Electron (la cuenta de Windows). El acceso, que dura cerca de una hora, solo vive en memoria. Si el sistema no puede cifrar, no se guarda y se dice. Al cerrar se espera a Google 4 segundos como mucho, para que quede tiempo para el respaldo.
- **Android** (`GoogleAccessPlugin.kt`): el permiso lo guarda el teléfono, no la app. Google reconoce la app por su id y su firma: no lleva credenciales adentro. La ventana solo pide el acceso; lee y escribe el Worker.
- **Las credenciales de la PC** entran al compilar (`scripts/google-client.mjs`, con el secreto `GOOGLE_DESKTOP_CLIENT`; ver `docs/release.md`). Google no trata como secreto el de una app instalada, porque cualquiera lo puede sacar del instalador: lo que protege es PKCE y que la respuesta vuelva a la misma PC. Igual no va en el repo.
- **Donde no se puede, no se ofrece.** La capacidad `googleDrive` es falsa en un teléfono sin los servicios de Google y en una copia de la app compilada sin credenciales. Ahí queda la carpeta compartida.
- **La versión de depuración de Android es otra app** (`….prueba`, "Atlas prueba"), con sus propios datos y su propio cliente de Google. Se instala junto a la publicada sin tocarla.

## Cómo se registró en Google

Ya está hecho (2026-12-23): el proyecto se llama "Bedrock Atlas" y tiene los clientes definitivos "Bedrock Atlas PC" y "Bedrock Atlas Android", y los de prueba "Prueba A" y "Prueba B" (escritorio) y "Prueba Android". Nada pidió pagar ni poner una tarjeta. Queda aquí por si hay que repetirlo; lo hace el dueño del proyecto con su cuenta. Los nombres son los de la consola en inglés.

1. Entrar a <https://console.cloud.google.com/> y crear un proyecto.
2. En **APIs & Services › Library**, buscar **Google Drive API** y tocar **Enable**.
3. En **Google Auth platform › Branding**, escribir el nombre de la app y un correo. En **Audience** elegir **External**. Al final hay que aceptar la política de datos de Google.
4. En **Audience › Test users**, tocar **Add users** y agregar la cuenta de Google con la que se va a probar.
5. En **Data Access › Add or remove scopes**, marcar `.../auth/drive.appdata` y guardar.
6. Para la PC, en **Clients › Create client**, elegir **Desktop app**, crearlo y **descargar el JSON en ese momento**: el secreto no se vuelve a mostrar. Se guarda fuera del repo.
7. Para Android, en **Clients › Create client**, elegir **Android** y poner el id de la app y el SHA-1 de su llave. No da ningún secreto. Google avisa que puede tardar de 5 minutos a unas horas; en la prueba funcionó a los pocos minutos.

Mientras la app no esté publicada en la consola, Google avisa al conectar que no está verificada: es normal.

## Para publicarla

- En modo **Testing** solo entran las cuentas agregadas a mano (hasta 100) y el permiso vence a los 7 días. Sirve para probar, no para usarla a diario. Para que la use cualquiera hay que pasar a **In production** con **Audience › Publish app**.
- **Los dos permisos son "no sensibles"**: así los clasifica la consola en Data Access. Por eso no piden la revisión larga de Google, ni muestran el aviso de app no verificada una vez publicada, ni tienen el límite de 100 personas.
- **Hace falta una página pública y una política de privacidad.** Sin las dos direcciones en Branding, el botón "Publish app" sale apagado. La página se tiene que ver sin iniciar sesión, decir qué hace la app y para qué pide los datos, y enlazar la política. La política va en el mismo dominio y dice qué datos de Google se usan, dónde se guardan y con quién se comparten.
- **El nombre y el logo son aparte.** Sin verificar la marca, quien se conecta ve el dominio en vez del nombre de la app, y todo lo demás funciona. La verificación es gratis; suele tardar minutos, o de 2 a 3 días hábiles si la revisa una persona. Pide demostrar en Search Console que el dominio es propio.
- **El dominio gratis de GitHub Pages alcanza.** La consola aceptó `unkn0wndx.github.io` como dominio autorizado y, con la página publicada y las dos direcciones en Branding, **"Publish app" quedó encendido** (2026-12-23). No hay que comprar uno.

Lo que queda, en orden:

1. Quitar `drive.file` de Data Access: el botón solo usa `drive.appdata`.
2. Poner el secreto `GOOGLE_DESKTOP_CLIENT` en GitHub, con el .json de "Bedrock Atlas PC".
3. Sacar la versión con el botón, junto con la página y la política ya corregidas, y probarla en un teléfono con el APK firmado.
4. Tocar "Publish app" en la consola. Antes de eso solo entran las cuentas de prueba.
5. Borrar los clientes "Prueba A" y "Prueba B". "Prueba Android" se queda: es el de la app de depuración.
6. Si se quiere que salga el nombre, verificar la marca.

## Fuentes

- [OAuth para apps de escritorio](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Carpeta oculta de la app](https://developers.google.com/workspace/drive/api/guides/appdata)
- [Quién puede entrar y cuánto dura el permiso](https://support.google.com/cloud/answer/15549945)
- [Clientes y su secreto](https://support.google.com/cloud/answer/15549257)
- [Cómo debe ser la página de la app](https://support.google.com/cloud/answer/13807376)
- [Branding, dominios autorizados y direcciones obligatorias](https://support.google.com/cloud/answer/15549049)
- [Política de privacidad y verificación de la marca](https://support.google.com/cloud/answer/13464321)
- [Caso de "Domain not found" con GitHub Pages](https://discuss.google.dev/t/google-oauth-domain-not-found-for-verified-github-pages-domain/404025)
