# 0035. Avisar en Android cuando hay una versión nueva

Fecha: 2026-12-26. Estado: aceptada; el 2026-12-29 cambió cada cuánto se busca. Completa la [0007](0007-instalador-y-actualizaciones.md), que solo cubre Windows, y la [0010](0010-app-de-android.md).

## Contexto

En la PC la app se actualiza sola. En Android había que acordarse de entrar a GitHub, y nada avisaba que ya había otra versión. Android no deja que una app de fuera de la Play Store se reemplace sin que la persona lo acepte cada vez.

## Decisión

- **La app avisa y abre la descarga; no instala nada.** «Descargar» abre el APK en el navegador del teléfono y «Ver la versión nueva», su página en GitHub. El aviso sale en Inicio y en Ajustes (en una tableta, en la barra lateral), y con «Ahora no» no vuelve a Inicio hasta la versión siguiente.
- **Se le pregunta a la API pública de GitHub** (`releases/latest`), sin iniciar sesión y sin mandar nada de la persona. Como mucho una vez al día, al abrir la app o al volver a ella, y solo con «Buscar al abrir» prendido. Si ya encontró una versión y no se ha instalado, como mucho una vez por hora. «Buscar ahora» pregunta siempre, y en Ajustes sigue al lado de «Descargar». Lo que contesta se guarda en `meta` (`updates.last`): sin internet, el aviso sigue ahí.
- **El aviso no se quita mientras se busca otra vez.** Tampoco sin internet: Ajustes dice que no se pudo revisar y deja «Descargar» como estaba. El estado sigue en `published`, con `searching` para que la interfaz vuelva a preguntar hasta tener la respuesta.
- **De la respuesta solo se usa el número de versión**, ya revisado. Los enlaces los arma la app (`core/api/releases.mjs`), así que una respuesta alterada no puede llevar a otro sitio.
- **Una versión sin su APK completo no se anuncia.**
- **Un estado nuevo en el contrato, `published`:** hay otra versión y la descarga la persona. Los de la PC (`available`, `downloading`, `ready`) quieren decir otra cosa.

## Cambio del 2026-12-29

El 2026-12-28 salieron la 0.17.0, la 0.17.1 y la 0.18.0. Un teléfono con la 0.16 encontró la 0.17.0 y se quedó con ella: hasta el día siguiente no volvía a preguntar, «Descargar» bajaba esa y en Ajustes ya no estaba «Buscar ahora». Por eso, con una versión pendiente, ahora se vuelve a buscar en cuanto pasa una hora, al abrir la app o al volver a ella.

## Alternativas que descartamos

- **Descargar e instalar desde la app.** Pide el permiso `REQUEST_INSTALL_PACKAGES`, código nativo y revisar el archivo descargado, y Android pregunta igual antes de instalar. El navegador ya hace todo eso.
- **La Play Store o F-Droid.** Resuelven las actualizaciones, pero son otra forma de publicar, con sus propias cuentas y revisiones. No se cierra la puerta.
- **Preguntar cada vez que se abre.** GitHub acepta 60 preguntas por hora de cada dirección, y muchos teléfonos comparten la de su operador. Una vez por hora, y solo mientras hay una versión sin instalar, es muy poco para ese límite.
- **Que «Descargar» pregunte antes de abrir el enlace.** Sería siempre la última, pero habría que esperar la respuesta para abrir el navegador, y sin internet o con el límite de GitHub agotado el botón no haría nada.

## Consecuencias

- La app de Android ahora se conecta con GitHub por su cuenta. La política de privacidad lo dice, y también que se puede apagar.
- El aviso puede tardar hasta un día en salir después de publicar. Si salen dos versiones seguidas, el teléfono puede ofrecer la primera hasta una hora más; «Buscar ahora» lo resuelve en el momento.
- Quien tiene la 0.13.0 o una anterior no recibe el aviso: tiene que instalar una vez a mano la que lo trae.
- Si cambian el repositorio o el nombre del APK en `release.yml`, hay que cambiar `core/api/releases.mjs`.
