import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apkUrl, isAppVersion, releasePage, versionWithApk } from './releases.mjs';

const release = (version, assets = [{ name: `Bedrock-Atlas-${version}.apk`, state: 'uploaded' }]) => ({ tag_name: `v${version}`, assets });

test('los enlaces de una versión son los que publica release.yml', () => {
  assert.equal(releasePage('0.13.0'), 'https://github.com/unkn0wndx/bedrock-atlas/releases/tag/v0.13.0');
  assert.equal(apkUrl('0.13.0'), 'https://github.com/unkn0wndx/bedrock-atlas/releases/download/v0.13.0/Bedrock-Atlas-0.13.0.apk');
});

test('solo cuenta una versión que ya tiene su APK completo', () => {
  assert.equal(versionWithApk(release('0.14.0')), '0.14.0');
  assert.equal(versionWithApk(release('0.14.0', [])), null);
  assert.equal(versionWithApk(release('0.14.0', [{ name: 'Bedrock-Atlas-Setup-0.14.0.exe', state: 'uploaded' }, null])), null);
  assert.equal(versionWithApk(release('0.14.0', [{ name: 'Bedrock-Atlas-0.14.0.apk', state: 'starter' }])), null);
});

test('una respuesta que no se entiende es un error, no una versión', () => {
  for (const bad of [null, {}, [], 'v0.14.0', { tag_name: 'v0.14.0' }, release('0.14'), release('0.14.0-beta'), release('0.14.0/../../otro'), { ...release('0.14.0'), tag_name: '0.14.0' }]) {
    assert.throws(() => versionWithApk(bad), Error, JSON.stringify(bad));
  }
  for (const bad of [null, 14, '', 'v0.14.0', '0.14.0\n', '0.14.0?x=1']) assert.equal(isAppVersion(bad), false, String(bad));
});
