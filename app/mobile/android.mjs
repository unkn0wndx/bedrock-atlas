// Compila e instala la app de Android (ver docs/android.md).
//
//   npm run android:sync    compila la UI del teléfono (dist-android/) y la copia al proyecto nativo
//   npm run android:build   lo anterior y arma el APK de depuración (app/android/app/build/outputs/apk/debug/)
//   npm run android:run     lo anterior, lo instala en el teléfono o emulador conectado y lo abre
//
// Opciones: --device <serie> (o ANDROID_SERIAL) elige el dispositivo de adb.
// Si JAVA_HOME o ANDROID_HOME no están, usa el JDK de Android Studio y el SDK en su lugar
// de siempre. Solo para estos comandos: no cambia las variables del sistema.

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const ANDROID_DIR = join(ROOT, 'app', 'android');
export const APP_ID = 'io.github.unkn0wndx.bedrockatlas';
/** La de depuración lleva otro id (app/android/app/build.gradle): no toca los datos de la publicada. */
export const DEBUG_APP_ID = `${APP_ID}.prueba`;
export const DEBUG_APK = join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
const WIN = process.platform === 'win32';

/** Primer camino que existe, o null. */
const firstExisting = (paths) => paths.find((p) => p && existsSync(p)) ?? null;
// Las herramientas de node_modules se corren con este mismo Node (sin npx ni consola).
const VITE = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const CAP = join(ROOT, 'node_modules', '@capacitor', 'cli', 'bin', 'capacitor');

/**
 * Variables para Gradle y adb: las que ya hay, más JAVA_HOME y ANDROID_HOME si faltan.
 * @param {Record<string, string|undefined>} env
 * @param {NodeJS.Platform} platform
 */
export function androidEnv(env = process.env, platform = process.platform, exists = existsSync) {
  const out = { ...env };
  const pick = (paths) => paths.find((p) => p && exists(p)) ?? null;
  if (!out.JAVA_HOME) {
    const jdk = pick(
      platform === 'win32'
        ? [join(env.ProgramFiles ?? 'C:\\Program Files', 'Android', 'Android Studio', 'jbr')]
        : platform === 'darwin'
          ? ['/Applications/Android Studio.app/Contents/jbr/Contents/Home']
          : ['/opt/android-studio/jbr', join(homedir(), 'android-studio', 'jbr')],
    );
    if (jdk) out.JAVA_HOME = jdk;
  }
  if (!out.ANDROID_HOME) {
    const sdk = pick([
      env.ANDROID_SDK_ROOT,
      platform === 'win32' && env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Android', 'Sdk') : null,
      platform === 'darwin' ? join(homedir(), 'Library', 'Android', 'sdk') : null,
      platform === 'linux' ? join(homedir(), 'Android', 'Sdk') : null,
    ]);
    if (sdk) out.ANDROID_HOME = sdk;
  }
  return out;
}

function run(cmd, args, { cwd = ROOT, env } = {}) {
  console.log(`\n> ${cmd} ${args.join(' ')}`);
  // En Windows los .bat y .cmd solo corren con la consola (y con el camino entre comillas).
  const script = WIN && /\.(bat|cmd)$/i.test(cmd);
  const res = spawnSync(script ? `"${cmd}"` : cmd, args, { cwd, env, stdio: 'inherit', shell: script });
  if (res.status !== 0) {
    console.error(`\nFalló: ${cmd} ${args.join(' ')}`);
    process.exit(res.status ?? 1);
  }
}

function adbPath(env) {
  const exe = WIN ? 'adb.exe' : 'adb';
  return firstExisting([env.ANDROID_HOME && join(env.ANDROID_HOME, 'platform-tools', exe)]) ?? exe;
}

function sync(env) {
  run(process.execPath, [VITE, 'build', '--config', 'app/mobile/vite.config.mjs'], { env });
  run(process.execPath, [CAP, 'sync', 'android'], { env });
}

function build(env) {
  sync(env);
  if (!env.JAVA_HOME) console.warn('Aviso: no encontré un JDK. Instala Android Studio o define JAVA_HOME.');
  if (!env.ANDROID_HOME) console.warn('Aviso: no encontré el SDK de Android. Instálalo con Android Studio o define ANDROID_HOME.');
  run(join(ANDROID_DIR, WIN ? 'gradlew.bat' : 'gradlew'), ['assembleDebug', '--console=plain'], { cwd: ANDROID_DIR, env });
  console.log(`\nAPK de depuración: ${DEBUG_APK}`);
}

function install(env, device) {
  const adb = adbPath(env);
  const target = device ? ['-s', device] : [];
  run(adb, [...target, 'install', '-r', DEBUG_APK], { env });
  run(adb, [...target, 'shell', 'am', 'start', '-n', `${DEBUG_APP_ID}/${APP_ID}.MainActivity`], { env });
}

function main(argv) {
  const [command, ...rest] = argv;
  const i = rest.indexOf('--device');
  const device = i >= 0 ? rest[i + 1] : process.env.ANDROID_SERIAL;
  const env = androidEnv();
  switch (command) {
    case 'sync':
      return sync(env);
    case 'build':
      return build(env);
    case 'run':
      build(env);
      return install(env, device);
    default:
      console.error('Uso: node app/mobile/android.mjs sync|build|run [--device <serie>]');
      process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
