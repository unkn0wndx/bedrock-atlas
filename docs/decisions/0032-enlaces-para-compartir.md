# 0032. Enlaces para compartir un mapa

Fecha: 2026-12-26. Estado: aceptada.

## Contexto

Para enseñarle un lugar a alguien había que mandarle la semilla, la versión y las coordenadas, y esa persona tenía que instalar la app y escribirlas. Desde la 0.11.0 la app también abre en un navegador (ADR 0028), así que un enlace puede llevar directo al mapa.

La app no tiene servidores y no va a tenerlos por esto: el enlace tiene que traer todo lo que hace falta.

## Decisión

- **El enlace abre la versión web** en `https://unkn0wndx.github.io/bedrock-atlas/app/`, sin instalar nada.
- **Qué lleva:** la semilla, la generación con la que se calcula el mapa, la versión del juego y, si se quiere, un lugar: dimensión, X, Z y su tipo de estructura o su nombre (hasta 60 letras). Va por nombres, nunca con ids del motor (AGENTS.md, regla 3).
- **Qué no lleva:** los demás marcadores, las notas, lo que se revisó ni el mapa real. Para pasar todo eso está el archivo `.atlas.json`.
- **Todo va después de «#».** El navegador no manda esa parte al servidor: GitHub Pages no se entera de la semilla. Se borra de la barra de direcciones en cuanto se lee.
- **No se agrega solo.** Quien lo abre ve de qué semilla es y decide si la agrega a sus mundos. Si ya tiene ese mundo, se abre el suyo. El enlace lo escribió otra persona: se revisa cada dato, al nombre se le quitan los caracteres que no se ven y, si algo no cuadra, se dice que el enlace no está completo.
- **Antes de copiarlo se avisa** que con la semilla se puede ver todo el mapa del mundo, no solo ese lugar.
- **Un mundo hecho a mano no se comparte así:** su semilla no da su terreno.

El formato está en `core/share/link.mjs`: `#seed=…&gen=…&game=…&dim=…&x=…&z=…&type=…` (o `name=…`).

## Consecuencias

- Los nombres de esos datos ya no se pueden cambiar: hay enlaces mandados. Uno nuevo se agrega y las versiones de antes lo ignoran.
- La dirección de la versión web tampoco (ya no se podía, por los datos de quien la usa: `docs/web.md`).
- Los enlaces solo sirven cuando la web publicada los entiende: la 0.11.0 abre la app y no hace nada con ellos.
- En el iPhone, un enlace abre Safari, que guarda sus datos aparte de la app agregada a la pantalla de inicio. Lo que se agrega ahí no aparece en la otra.
- Con un mundo de una generación que la web no conoce, se dice y no se agrega.

## Descartado

- **Un acortador o un servicio propio:** alguien más guardaría las semillas.
- **Mandar los marcadores en el enlace:** con unos cuantos ya no cabe en un chat, y es fácil compartir de más sin darse cuenta.
