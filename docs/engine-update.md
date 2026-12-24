# Actualizar el motor

Cuando sale una versión de Bedrock que cambia la generación del mundo, hay que actualizar el motor. Este es el procedimiento completo.

## 1. Preparar Emscripten (una vez por máquina)

```powershell
git clone https://github.com/emscripten-core/emsdk.git "$env:USERPROFILE\emsdk"
cd "$env:USERPROFILE\emsdk"
.\emsdk.bat install latest
.\emsdk.bat activate latest
```

En cada terminal nueva, antes de compilar:

```powershell
& "$env:USERPROFILE\emsdk\emsdk_env.ps1"
```

Probado con Emscripten 7.0.5. `engine/dist` se compila siempre en Windows: en Linux, la misma versión da un archivo que funciona pero no es idéntico, y `ci.yml` compara byte por byte.

## 2. Revisar si upstream ya soporta la versión

Upstream: <https://github.com/FragrantResult186/cubiomes-bedrock>. Mira el enum de versiones en `biomes.h` (`MC_NEWEST`) y los commits recientes. Si todavía no la soporta, no hay nada que actualizar: la app seguirá usando la versión más nueva que tenga el motor y lo indicará en la interfaz.

Para saber si hay commits nuevos sin clonar nada:

```powershell
git ls-remote https://github.com/FragrantResult186/cubiomes-bedrock.git HEAD
```

Si el hash es el mismo de `engine/UPSTREAM.md`, no hay nada nuevo. Anota la fecha de la revisión en "Última revisión de upstream" de ese archivo.

## 3. Copiar el código nuevo

```powershell
$tmp = Join-Path $env:TEMP "cubiomes-bedrock-update"
git clone https://github.com/FragrantResult186/cubiomes-bedrock.git $tmp
git -C $tmp log -1 --format="%H %ci"
```

Reemplaza el contenido de `engine/vendor/cubiomes-bedrock/` por los `.c`, `.h`, `tables/`, `LICENSE` y `README.md` del clon (sin `tests.c`). Actualiza `engine/UPSTREAM.md` con el commit y la fecha.

## 4. Compilar y probar

```powershell
npm run build:engine
npm run test:engine
```

- Si falla la compilación, revisa que no haya cambiado alguna función que usa `engine/src/bridge.c`.
- Si cambió la firma de una función del puente, sube `eng_bridge_version` y ajusta `engine/index.mjs`.

## 5. Verificar contra Chunkbase

Las pruebas solo detectan si algo **cambió**. Para saber si está **bien**, compara con Chunkbase:

```powershell
npm run probe -- --seed=<seed> --version=<nueva versión del motor> --radius=1500 --png=$env:TEMP\mapa.png
```

Abre `https://www.chunkbase.com/apps/seed-map#seed=<seed>&platform=bedrock_<versión>&dimension=overworld&x=0&z=0&zoom=0.5` y expande el mapa (tecla T). Con `zoom=0.5` Chunkbase dibuja 1 píxel = 4 bloques, igual que el PNG, así que se pueden comparar lado a lado: forma de biomas, aldeas, monumentos, trial chambers, fortalezas, spawn. Repite con `--dim=nether`.

Las alturas (`heights()`, la capa Relieve) se comparan con la casilla Terrain de Chunkbase, que dice la Y al pasar el cursor: pueden diferir unos bloques, pero montañas y costas deben quedar en el mismo lugar.

Lo que hay adentro (`structureDetails()`) se compara con la búsqueda de Chunkbase, que lista hasta 99 lugares por filtro: ciudades del End con barco, iglús con sótano, aldeas por cofres de herrero o por edificios, fortalezas por ojos y bastiones por tipo. Algunas dan la posición en otro punto de la misma estructura: empareja la más cercana, a menos de 48 bloques. El [ADR 0024](decisions/0024-que-hay-adentro.md) dice qué se comparó y con qué resultado.

Las fortalezas salen en el probe separadas en "aldea" y "cuadrícula" (ver "Lo que sabemos del motor" en AGENTS.md). Las de la cuadrícula quedan a más de 1100 bloques del origen: usa `--radius=3000` o más para verlas.

Si coincide, agrega una fixture nueva en `engine/test/fixtures/` para esa versión (mismo formato que las existentes) y su nombre a la lista de `engine/test/published-versions.test.mjs`: las generaciones y los tipos de estructura que ya salieron no se pueden quitar, porque hay mundos y marcas guardados con ellos. Cualquier tipo que acepte `structures()` sirve como clave de `expect`, incluido `stronghold`.

## 6. Versiones en la app

- `versionForGame()` en `engine/index.mjs` elige automáticamente la versión del motor para cada versión del juego. Revisa que la versión nueva del juego quede asignada a la versión correcta del motor.
- Los mundos existentes **no** cambian de versión solos (regla 4 de AGENTS.md). La app ofrecerá "Actualizar generación" por mundo, mostrando antes cuántas marcas quedarían huérfanas.

- Si una versión nueva del juego se ve igual que la generación más nueva, no hace falta otra: compárala como en el paso 5, anota los números en `engine/UPSTREAM.md` y agrégala a `CHECKED_UP_TO` en `ui/src/api/generations.js`.

## 7. Commit

Un solo commit con vendor, dist, fixtures y UPSTREAM.md: `Actualiza el motor a Bedrock <versión>`.
