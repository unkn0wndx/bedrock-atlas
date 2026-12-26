# 0035. Avisar en Android cuando hay una versión nueva

Fecha: 2026-12-26. Estado: aceptada. Completa la [0007](0007-instalador-y-actualizaciones.md), que solo cubre Windows, y la [0010](0010-app-de-android.md).

## Contexto

En la PC la app se actualiza sola. En Android había que acordarse de entrar a GitHub, y nada avisaba que ya había otra versión. Android no deja que una app de fuera de la Play Store se reemplace sin que la persona lo acepte cada vez.

## Decisión

- **La app avisa y abre la descarga; no instala nada.** «Descargar» abre el APK en el navegador del teléfono y «Ver la versión nueva», su página en GitHub. El aviso sale en Inicio y en Ajustes (en una tableta, en la barra lateral), y con «Ahora no» no vuelve a Inicio hasta la versión siguiente.
- **Se le pregunta a la API pública de GitHub** (`releases/latest`), sin iniciar sesión y sin mandar nada de la persona. Como mucho una vez al día, al abrir la app o al volver a ella, y solo con «Buscar al abrir» prendido. «Buscar ahora» pregunta siempre. Lo que contesta se guarda en `meta` (`updates.last`): sin internet, el aviso sigue ahí.
- **De la respuesta solo se usa el número de versión**, ya revisado. Los enlaces los arma la app (`core/api/releases.mjs`), así que una respuesta alterada no puede llevar a otro sitio.
- **Una versión sin su APK completo no se anuncia.**
- **Un estado nuevo en el contrato, `published`:** hay otra versión y la descarga la persona. Los de la PC (`available`, `downloading`, `ready`) quieren decir otra cosa.

## Alternativas que descartamos

- **Descargar e instalar desde la app.** Pide el permiso `REQUEST_INSTALL_PACKAGES`, código nativo y revisar el archivo descargado, y Android pregunta igual antes de instalar. El navegador ya hace todo eso.
- **La Play Store o F-Droid.** Resuelven las actualizaciones, pero son otra forma de publicar, con sus propias cuentas y revisiones. No se cierra la puerta.
- **Preguntar cada vez que se abre.** GitHub acepta 60 preguntas por hora de cada dirección, y muchos teléfonos comparten la de su operador.

## Consecuencias

- La app de Android ahora se conecta con GitHub por su cuenta. La política de privacidad lo dice, y también que se puede apagar.
- El aviso puede tardar hasta un día en salir después de publicar.
- Quien tiene la 0.13.0 o una anterior no recibe el aviso: tiene que instalar una vez a mano la que lo trae.
- Si cambian el repositorio o el nombre del APK en `release.yml`, hay que cambiar `core/api/releases.mjs`.
