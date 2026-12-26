// i18n: archivo sin textos
// Las versiones publicadas de la app (GitHub Releases): dónde se pregunta por la última y sus enlaces.
//
// Los enlaces se arman aquí con el número de versión, ya revisado. Nunca se abre una dirección que
// venga en la respuesta.

const REPO = 'unkn0wndx/bedrock-atlas';
const VERSION_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** La última versión publicada, sin borradores ni pruebas. Se lee sin iniciar sesión. */
export const LATEST_RELEASE_URL = `https://api.github.com/repos/${REPO}/releases/latest`;

/** ¿Es un número de versión de la app, como "0.13.0"? */
export const isAppVersion = (version) => typeof version === 'string' && VERSION_RE.test(version);

const apkName = (version) => `Bedrock-Atlas-${version}.apk`;

/** La página de una versión, con lo que trae. */
export const releasePage = (version) => `https://github.com/${REPO}/releases/tag/v${version}`;

/** El APK de una versión. */
export const apkUrl = (version) => `https://github.com/${REPO}/releases/download/v${version}/${apkName(version)}`;

/**
 * La versión de lo que respondió LATEST_RELEASE_URL, si ya tiene su APK; null si no lo tiene.
 * Lanza si la respuesta no se entiende.
 * @param {any} release
 * @returns {string|null}
 */
export function versionWithApk(release) {
  const tag = release?.tag_name;
  const version = typeof tag === 'string' && tag.startsWith('v') ? tag.slice(1) : null;
  if (!isAppVersion(version) || !Array.isArray(release.assets)) throw new Error('release');
  return release.assets.some((a) => a?.name === apkName(version) && a.state === 'uploaded') ? version : null;
}
