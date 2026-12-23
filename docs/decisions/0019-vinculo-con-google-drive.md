# 0019. Vincular Google Drive con un botón

Fecha: 2026-12-23. Estado: **propuesta**. La prueba entre dos clientes de escritorio salió bien; falta repetirla con el de Android. Todavía no hay nada en la app.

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
- **"Desconectar" solo olvida el acceso en ese dispositivo.** No borra lo que hay en Drive ni desconecta a los demás.
- **Las credenciales de la app no van en el repo**, que es público: entran al compilar, desde los secretos de GitHub Actions.

## La prueba

La PC y el teléfono usan clientes de OAuth distintos del mismo proyecto. Google dice que solo "la aplicación" que creó los datos de la carpeta oculta los puede ver, pero no si eso es el cliente o el proyecto, y lo que se encuentra en foros se contradice. De eso depende todo, así que se probó antes de escribir código en la app: `scripts/google-drive-check.mjs` crea archivos con un cliente y los busca con otro.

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

**Falta repetirla con un cliente de Android en un teléfono**, antes de hacer el resto del botón. Si ahí no se ve la carpeta oculta, se vuelve a esta tabla. El programa de prueba se queda hasta entonces.

## Cómo hacer la prueba

Los pasos 1 a 6 ya están hechos (2026-12-23): el proyecto se llama "Bedrock Atlas" y tiene los clientes "Prueba A" y "Prueba B". Ninguno pidió pagar ni poner una tarjeta. Quedan aquí por si hay que repetirlos; los hace el dueño del proyecto con su cuenta. Los nombres son los de la consola en inglés.

1. Entrar a <https://console.cloud.google.com/> y crear un proyecto.
2. En **APIs & Services › Library**, buscar **Google Drive API** y tocar **Enable**.
3. En **Google Auth platform › Branding**, escribir el nombre de la app y un correo. En **Audience** elegir **External**. Al final hay que aceptar la política de datos de Google.
4. En **Audience › Test users**, tocar **Add users** y agregar la cuenta de Google con la que se va a probar.
5. En **Data Access › Add or remove scopes**, marcar `.../auth/drive.appdata` y `.../auth/drive.file`, y guardar.
6. En **Clients › Create client**, elegir **Desktop app**, crearlo y **descargar el JSON en ese momento**: el secreto no se vuelve a mostrar. Repetir para tener dos.
7. Guardar los dos JSON fuera del repo y correr:

   ```powershell
   node scripts/google-drive-check.mjs "C:\ruta\cliente-a.json" "C:\ruta\cliente-b.json"
   ```

8. Dar permiso dos veces en el navegador, con la misma cuenta. Google avisa que la app no está verificada: es normal, es la propia.

Al final dice qué ve el segundo cliente. Los archivos de prueba se borran solos.

## Para publicarla

- En modo **Testing** solo entran las cuentas agregadas a mano (hasta 100) y el permiso vence a los 7 días. Sirve para probar, no para usarla a diario. Para que la use cualquiera hay que pasar a **In production** con **Audience › Publish app**.
- **Los dos permisos son "no sensibles"**: así los clasifica la consola en Data Access. Por eso no piden la revisión larga de Google, ni muestran el aviso de app no verificada una vez publicada, ni tienen el límite de 100 personas.
- **Hace falta una página pública y una política de privacidad.** Sin las dos direcciones en Branding, el botón "Publish app" sale apagado. La página se tiene que ver sin iniciar sesión, decir qué hace la app y para qué pide los datos, y enlazar la política. La política va en el mismo dominio y dice qué datos de Google se usan, dónde se guardan y con quién se comparten.
- **El nombre y el logo son aparte.** Sin verificar la marca, quien se conecta ve el dominio en vez del nombre de la app, y todo lo demás funciona. La verificación es gratis; suele tardar minutos, o de 2 a 3 días hábiles si la revisa una persona. Pide demostrar en Search Console que el dominio es propio.
- **El dominio gratis de GitHub Pages:** la consola aceptó `unkn0wndx.github.io` como dominio autorizado (2026-12-23), así que no hay que comprar uno para seguir. Todavía no es seguro que alcance hasta el final: a otra persona, en octubre de 2026, le respondió "Domain not found" con una página igual, y nadie le contestó. Se sabrá al publicar la página y poner las dos direcciones.

Lo que queda, en orden:

1. Publicar la página y la política (`site/`) y poner sus direcciones en Branding.
2. Ver si "Publish app" se enciende. No tocarlo hasta que el botón esté listo en la app.
3. Quitar `drive.file` de Data Access si el botón solo usa `drive.appdata`.
4. Crear los clientes definitivos, uno de escritorio y uno de Android, y borrar los de prueba.
5. Decir en la página para qué se conecta con Google y publicar la app en la consola.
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
