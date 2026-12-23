# 0019. Vincular Google Drive con un botón

Fecha: 2026-12-23. Estado: **propuesta**. Falta la prueba de abajo; todavía no hay nada en la app.

## Contexto

La sincronización por carpeta (ADR 0009, 0011 y 0014) funciona con cualquier nube, pero hay que instalar la app de esa nube, elegir la misma carpeta en cada dispositivo y, en Android, que la nube aparezca en el selector de carpetas. OneDrive no apareció en el teléfono de prueba. Es la parte más difícil de la app para alguien que la usa por primera vez.

Lo más fácil es un botón **"Conectar con Google"** en cada dispositivo: se inicia sesión en el navegador, se acepta, y la app guarda ahí su archivo. Sin instalar nada más y sin elegir carpetas.

## Propuesta

- **Cada quien usa su cuenta.** Los datos van a su Drive. No hay servidor propio ni nadie más los ve.
- **Solo Google por ahora.** OneDrive pide lo mismo con otro proveedor y registrarla requiere una cuenta de Azure. Quien use OneDrive u otra nube sigue con la carpeta compartida, que no se quita.
- **Permiso mínimo:** la carpeta oculta de la app (`drive.appdata`) o, si la prueba lo pide, solo los archivos que crea la app (`drive.file`). Nunca el resto del Drive.
- **Mismo formato y misma unión.** Cambia el lugar donde se leen y escriben los `atlas-sync-<id>.json`, no lo que dicen. En cada dispositivo se usa la carpeta o Google, no las dos.
- **En la PC**, el permiso se da en el navegador del sistema y vuelve por `127.0.0.1` con PKCE. **En Android**, con la autorización de Google del teléfono (necesita los servicios de Google).
- **El acceso se guarda cifrado por el sistema**, fuera de la base: ni los respaldos ni la sincronización lo llevan.
- **"Desconectar" solo olvida el acceso en ese dispositivo.** No borra lo que hay en Drive ni desconecta a los demás.
- **Las credenciales de la app no van en el repo**, que es público: entran al compilar, desde los secretos de GitHub Actions.

## Lo que falta saber

La PC y el teléfono usan clientes de OAuth distintos del mismo proyecto. Google dice que solo "la aplicación" que creó los datos de la carpeta oculta los puede ver, pero no si eso es el cliente o el proyecto, y lo que se encuentra en foros se contradice. De eso depende todo, así que se prueba antes de escribir código en la app: `scripts/google-drive-check.mjs` crea archivos con un cliente y los busca con otro.

| Resultado | Qué se hace |
|---|---|
| El otro cliente ve la carpeta oculta | Se usa `drive.appdata`. Es lo ideal: no estorba en el Drive del usuario. |
| Solo ve el archivo normal | Se usa `drive.file`, con una carpeta "Bedrock Atlas" a la vista en Mi unidad. |
| No ve ninguno | El botón no sirve así entre PC y teléfono. Se queda la carpeta compartida y se busca otra forma. |

La prueba usa dos clientes de escritorio. Si sale bien, falta repetirla con el cliente de Android en un teléfono.

## Cómo hacer la prueba

Lo hace el dueño del proyecto con su cuenta. Los nombres son los de la consola en inglés (revisados el 2026-12-23).

1. Entrar a <https://console.cloud.google.com/> y crear un proyecto.
2. En **APIs & Services › Library**, buscar **Google Drive API** y tocar **Enable**.
3. En **Google Auth platform › Branding**, escribir el nombre de la app y un correo. En **Audience** elegir **External**.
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

- En modo **Testing** solo entran las cuentas agregadas a mano (hasta 100) y el permiso vence a los 7 días. Sirve para probar, no para usarla a diario.
- Para que la use cualquiera hay que pasar a **In production**. Google pide revisar la app antes de mostrar su nombre y su logo; qué pide exactamente con estos permisos (página de privacidad, dominio propio) está por confirmar.

## Fuentes

- [OAuth para apps de escritorio](https://developers.google.com/identity/protocols/oauth2/native-app)
- [Carpeta oculta de la app](https://developers.google.com/workspace/drive/api/guides/appdata)
- [Quién puede entrar y cuánto dura el permiso](https://support.google.com/cloud/answer/15549945)
- [Clientes y su secreto](https://support.google.com/cloud/answer/15549257)
