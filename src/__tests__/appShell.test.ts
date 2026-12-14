/**
 * @file src/__tests__/appShell.test.ts
 * @description Test unitaire de validation du socle minimal Cami le Carmalin (v2.0.0.0).
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { APP_VERSION, APP_NAME } from '../appEntry.ts';

test('l identité de l application est Cami le Carmalin', () => {
  assert.equal(APP_NAME, 'Cami le Carmalin');
});

test('la version initiale du nouveau socle est v2.0.0.0', () => {
  assert.equal(APP_VERSION, '2.0.0.0');
});
