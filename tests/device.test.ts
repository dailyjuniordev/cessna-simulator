/** HP dibatasi mendatar, tablet tidak: batasnya sisi pendek layar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { isPhoneScreen } from '../src/core/device.ts';

test('HP: sisi pendek di bawah 500 px, tegak maupun mendatar', () => {
  assert.equal(isPhoneScreen(390, 844), true);
  assert.equal(isPhoneScreen(844, 390), true);
  assert.equal(isPhoneScreen(360, 740), true);
});

test('Tablet dan desktop tidak dianggap HP', () => {
  assert.equal(isPhoneScreen(768, 1024), false);
  assert.equal(isPhoneScreen(820, 1180), false);
  assert.equal(isPhoneScreen(1440, 900), false);
});
