# 0006. Las seeds de texto se convierten como en Java (String.hashCode)

Fecha: 2026-12-22. Estado: aceptada.

## Contexto

Al crear un mundo en Bedrock se puede escribir texto en "Semilla". En Xbox no podemos leer `level.dat`, así que el usuario escribe la seed a mano: puede copiar el número que muestra el juego (Editar mundo → Juego → Semilla) o escribir el texto original. Hay que saber qué número usó el juego.

Lo que encontramos:

- [Bedrock beta 1.18.20.21](https://minecraft.wiki/w/Bedrock_Edition_beta_1.18.20.21) (salió en 1.18.30): "Non-numeric seed UI inputs now produce the same seeds as Java Edition". En la misma versión llegaron las seeds de 64 bits y la seed "0" empezó a funcionar normal.
- En Java ([Seed (level generation)](https://minecraft.wiki/w/Seed_(level_generation))): se quitan los espacios del principio y del final; si queda vacío, la seed es al azar; si es un entero de 64 bits con signo se usa tal cual; si no, se usa `String.hashCode()` (un entero de 32 bits con signo).
- Ejemplos publicados que coinciden con `hashCode()`: `thewildupdate` → -1696067516, `Desert` → 2043584565 ([Seed (level generation)](https://minecraft.wiki/w/Seed_(level_generation))), `North Carolina` → -343522682 ([Demo mode](https://minecraft.wiki/w/Demo_mode)). `creashaks organzine` y `pollinating sandboxes` dan 0.
- Antes de 1.18.30 Bedrock hacía otra cosa: en 0.14-0.15 un texto que empezaba con dígitos usaba solo esos dígitos (`1234abc` → 1234) y algunos caracteres sueltos daban una seed al azar ([MCPE-14081](https://mojira.dev/MCPE-14081)).

## Decisión

- `core/worlds/seed.mjs` → `seedFromInput(text)` imita a Java: `trim()` de Java (quita lo que sea ≤ U+0020), vacío → `null`, entero de 64 bits → tal cual, cualquier otra cosa (incluido un número que no cabe en 64 bits) → `hashCode()` sobre las unidades UTF-16, extendido a 64 bits. Devuelve `{ seed, kind: 'number' | 'text', text }`.
- El diálogo "Agregar mundo de Xbox" usa `parseSeedInput()` (`ui/src/api/validate.js`): lo que parece número sigue igual que antes (`parseSeed()`: se quitan los espacios de en medio y un número de más de 64 bits es un error, porque casi siempre está mal copiado); lo demás se convierte como texto y se muestra el número que se va a usar ("La seed de texto “hola” equivale a 3208380").
- Se guarda solo la seed numérica, como siempre (regla 2 de AGENTS.md).

## Consecuencias

- Para mundos creados antes de 1.18.30 el texto puede no dar el mismo número. El diálogo pide copiar el número del juego en ese caso.
- No está comprobado qué hace Bedrock con letras fuera de ASCII (si recorre UTF-16 como Java o los bytes de UTF-8) ni si acepta dígitos que no sean ASCII como número. Si usara los bytes de UTF-8, una seed con ñ o acentos daría otro número; si alguien reporta un mapa que no coincide con una seed así, hay que revisarlo en el juego.
- El diálogo y `seedFromInput()` difieren a propósito en dos casos que en el juego serían texto: números con espacios en medio ("1 234") y números de más de 64 bits.
