/** Pengaturan suara yang tersimpan dan perpindahan tab menu dengan keyboard. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SOUND, normalizeSound } from '../src/audio/soundPrefs.ts';
import { tabAfter } from '../src/app/tabs.ts';

test('Suara: isian tersimpan yang rusak atau kosong kembali ke bawaan', () => {
  assert.deepEqual(normalizeSound(null), DEFAULT_SOUND);
  assert.deepEqual(normalizeSound('mati'), DEFAULT_SOUND);
  assert.deepEqual(normalizeSound({ volume: 'keras', isMuted: 'ya' }), DEFAULT_SOUND);
  assert.deepEqual(normalizeSound({ volume: Number.NaN }), DEFAULT_SOUND);
});

test('Suara: volume dijaga 0–1 dan sakelar mati dipertahankan', () => {
  assert.deepEqual(normalizeSound({ isMuted: true, isMusicOn: true, isTapOn: false, volume: 0.35 }), { isMuted: true, isMusicOn: true, isTapOn: false, volume: 0.35 });
  assert.equal(normalizeSound({ volume: 4 }).volume, 1);
  assert.equal(normalizeSound({ volume: -1 }).volume, 0);
});

test('Suara: musik dan bunyi tombol disimpan sendiri, dan mengikuti sakelar suara dari versi lama', () => {
  assert.equal(normalizeSound({ isMuted: false, isTapOn: false }).isTapOn, false);
  assert.equal(normalizeSound({ isMuted: true, volume: 1 }).isTapOn, false);
  assert.equal(normalizeSound({ isMuted: false, isMusicOn: false }).isMusicOn, false);
  assert.equal(normalizeSound({ isMuted: true, volume: 1 }).isMusicOn, false);
  assert.equal(normalizeSound({ isMuted: false, volume: 1 }).isMusicOn, true);
});

test('Tab menu: panah berputar, Home dan End ke ujung, tombol lain diabaikan', () => {
  const tabs = ['play', 'settings'] as const;
  assert.equal(tabAfter(tabs, 'play', 'ArrowRight'), 'settings');
  assert.equal(tabAfter(tabs, 'settings', 'ArrowRight'), 'play');
  assert.equal(tabAfter(tabs, 'play', 'ArrowLeft'), 'settings');
  assert.equal(tabAfter(tabs, 'settings', 'Home'), 'play');
  assert.equal(tabAfter(tabs, 'play', 'End'), 'settings');
  assert.equal(tabAfter(tabs, 'play', 'Enter'), null);
  assert.equal(tabAfter(tabs, 'play', 'ArrowDown'), null);
});
