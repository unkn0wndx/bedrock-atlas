import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DESKTOP_CAPABILITIES, MOBILE_CAPABILITIES, WEB_CAPABILITIES } from '../../../../core/api/capabilities.mjs';
import { onlyIn } from './only-in.js';

const HERE = {
  desktop: { platform: 'desktop', caps: DESKTOP_CAPABILITIES },
  android: { platform: 'android', caps: MOBILE_CAPABILITIES },
  web: { platform: 'web', caps: WEB_CAPABILITIES },
};
const label = (requires, where) => onlyIn(/** @type {any} */ ({ requires }), /** @type {any} */ (HERE[where]));

test('cada función dice dónde está, según desde dónde se mira', () => {
  for (const where of Object.keys(HERE)) assert.equal(label(null, where), null);
  assert.deepEqual(['desktop', 'android', 'web'].map((w) => label('backups', w)), ['Solo en la PC', 'Solo en la PC', 'Solo en la PC']);
  assert.deepEqual(['desktop', 'android', 'web'].map((w) => label('sync', w)), [null, null, 'Solo en PC y Android']);
  assert.deepEqual(['android', 'web'].map((w) => label('worldFiles', w)), ['Solo en la PC', null]);
});
