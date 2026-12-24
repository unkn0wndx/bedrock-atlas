# 0021. La app en varios idiomas

Fecha: 2026-12-23. Estado: aceptada.

## Contexto

La app solo estaba en español, y el README ya se leía en cuatro idiomas. Quien la instalaba en inglés, portugués o francés tenía que adivinar los botones. Son unos 3,400 textos repartidos en la interfaz, `core/` (la Guía, las guías del juego, los errores de la base) y las plataformas.

Lo que no se podía romper:

- `core/` no sabe de pantallas ni de plataformas (AGENTS.md, regla 1), y sus textos también se ven.
- La Guía se comprueba sola contra la interfaz (ADR 0020). Un texto sin traducir tiene que hacer fallar una prueba igual que una función sin ficha.
- Lo guardado no depende del idioma: en la base van nombres del motor (`village`), no palabras de la interfaz (regla 3).

## Decisión

### El idioma

- **Español, inglés, portugués de Brasil y francés**, los del README.
- **Por defecto, el del dispositivo** (`language: 'system'`). Se toma el primero de la lista del sistema que la app tenga, con cualquier variante: `es-419` es español y `pt-PT` usa el portugués que hay. Si no tiene ninguno, inglés. Se cambia en Ajustes, Idioma, sin cerrar la app.
- En la PC la lista la da Electron (`app.getPreferredSystemLanguages()`), no el navegador de adentro, que solo sabe los idiomas con los que se empaquetó. Llega con `atlas:start`, antes de dibujar.
- **Es un ajuste de cada dispositivo**, como el tema: no se sincroniza.

### Los textos

- **El texto en español va en el código y es la llave**: `t('Guardar')`. Con llaves inventadas (`settings.save`) habría que abrir otro archivo para saber qué dice una pantalla, y las fichas de la Guía dejarían de leerse. El costo es que corregir una frase en español obliga a revisar sus traducciones, que es justo lo que conviene.
- **Sin biblioteca.** Hacen falta datos, singular y plural, y frases con partes en negrita: `t`, `tn` y `tRich`, unas 100 líneas en `core/i18n/index.mjs` y `ui/src/components/rich-text.js`. Números, fechas y listas los da `Intl`.
- **Frases completas.** Nada de armar una frase con pedazos: en otro idioma cambian el orden y el género. Se prefiere repetir texto.
- **Un texto en una constante del módulo va en `perLanguage(() => …)`** y se lee como función, para que siga al idioma sin volver a cargar nada.
- **Cada proceso pone su idioma**: la ventana, el principal de Electron (diálogos y errores) y el Worker del teléfono. Los diccionarios se cargan solo si se usan.
- **Los nombres del juego son los oficiales** de cada idioma, comparados con los archivos de texto de Minecraft.

### Una prueba cuida que no falte nada

`core/i18n/coverage.test.mjs` lee el código y falla si un texto visible no pasa por `t()`, si falta o sobra una traducción, o si cambiaron sus `{datos}`. `npm run i18n` dice lo mismo con más detalle, ordena los diccionarios (`--fix`) y saca lo que falta para traducirlo (`--missing en`).

No puede saber si una traducción suena bien ni si cabe en un botón. Lo segundo se revisa a mano en 360 px y en 900 px.

## Consecuencias

- Agregar un botón pide sus tres traducciones en el mismo cambio, o `npm test` falla.
- Quien ya usaba la app en español con el sistema en inglés la verá en inglés al actualizar, hasta que elija español en Ajustes.
- Los datos de ejemplo de desarrollo (`ui/src/api/mock.js`), los registros y las herramientas de línea de comandos siguen en español.
- Lo que escribió cada quien (nombres de mundos, notas, marcadores) no se traduce. Los marcadores que crea una herramienta se quedan con el nombre del idioma en que se crearon.
