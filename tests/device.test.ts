/** HP dibatasi mendatar, tablet tidak: batasnya sisi pendek layar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectPhone, isPhoneScreen } from '../src/core/device.ts';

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

const info = (screenWidth: number, screenHeight: number, innerWidth: number, innerHeight: number, pixelRatio = 3) => ({ screenWidth, screenHeight, innerWidth, innerHeight, pixelRatio });

test('detectPhone: HP biasa, tegak maupun mendatar', () => {
  assert.equal(detectPhone(info(393, 852, 393, 740)), true);
  assert.equal(detectPhone(info(393, 852, 852, 340)), true);
});

test('detectPhone: browser yang melaporkan layar dalam piksel fisik', () => {
  assert.equal(detectPhone(info(1080, 2400, 360, 680)), true);
  assert.equal(detectPhone(info(2400, 1080, 800, 330)), true);
});

test('detectPhone: jendela mendatar yang pendek tetap HP', () => {
  assert.equal(detectPhone(info(600, 900, 900, 420, 2.6)), true);
});

test('detectPhone: tablet tetap tablet', () => {
  assert.equal(detectPhone(info(820, 1180, 1180, 760, 2)), false);
  assert.equal(detectPhone(info(820, 1180, 820, 1100, 2)), false);
  assert.equal(detectPhone(info(1640, 2360, 820, 1100, 2)), false);
});
