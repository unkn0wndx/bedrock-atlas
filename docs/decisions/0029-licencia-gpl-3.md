# 0029. Licencia GPL-3.0 con una excepción para los servicios de Google

Fecha: 2026-12-24. Estado: aceptada.

## Contexto

El repositorio es público, pero no tenía licencia: el código se podía ver y nadie tenía permiso claro de usarlo, cambiarlo ni compartirlo.

## Decisión

El código es GPL-3.0 (solo la versión 3). Quien distribuya la app, cambiada o no, tiene que dar también su código con la misma licencia. Así no puede salir una copia cerrada.

La app de Android usa `play-services-auth` para «Conectar con Google», que es software cerrado. `GPL-ADDITIONAL-PERMISSION.md` da un permiso adicional (sección 7 de la GPL) para distribuir la app junto con esas bibliotecas. Va en su propio archivo para que `LICENSE` sea el texto oficial sin cambios y GitHub lo reconozca.

`engine/vendor/` y las demás dependencias conservan sus licencias (MIT, Apache 2.0 y OFL), compatibles con la GPL-3.0. Los dos archivos van junto a los avisos de terceros en el instalador, el APK y la versión web.

## Alternativas

- **MIT:** más simple, pero permite copias cerradas.
- **Sin licencia:** nadie podría usar el código ni ayudar con seguridad.

## Consecuencias

- Si alguien más aporta código, cambiar de licencia después necesita también su permiso.
- Una dependencia nueva debe tener una licencia compatible con la GPL-3.0; si no, hay que ampliar el permiso adicional o no usarla.
