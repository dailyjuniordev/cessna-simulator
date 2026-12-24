/** Aturan panel instrumen per jenis layar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { deckClass, INSTRUMENT_DEFAULTS, instrumentLayout, isPanelShown } from '../src/game/instruments.ts';

test('Jenis layar: HP lebih dulu, lalu tablet mendatar, sisanya desktop', () => {
  assert.equal(instrumentLayout({ isPhone: true, isTouch: true, isLandscape: true }), 'phone');
  assert.equal(instrumentLayout({ isPhone: false, isTouch: true, isLandscape: true }), 'touch-landscape');
  assert.equal(instrumentLayout({ isPhone: false, isTouch: true, isLandscape: false }), 'desktop');
  assert.equal(instrumentLayout({ isPhone: false, isTouch: false, isLandscape: true }), 'desktop');
});

test('Pilihan awal: desktop menyala dan diingat, tablet mendatar dan HP mati', () => {
  assert.deepEqual(INSTRUMENT_DEFAULTS.desktop, { isOn: true, key: 'instruments' });
  assert.deepEqual(INSTRUMENT_DEFAULTS['touch-landscape'], { isOn: false, key: null });
  assert.deepEqual(INSTRUMENT_DEFAULTS.phone, { isOn: false, key: 'instruments-phone' });
});

test('Kokpit selalu memakai panel, kecuali di HP', () => {
  assert.equal(isPanelShown('desktop', false, 'cockpit'), true);
  assert.equal(isPanelShown('touch-landscape', false, 'cockpit'), true);
  assert.equal(isPanelShown('phone', false, 'cockpit'), false);
  assert.equal(isPanelShown('phone', true, 'chase'), true);
  assert.equal(isPanelShown('desktop', false, 'chase'), false);
});

test('Kelas dek mengikuti jenis layar dan kamera', () => {
  assert.equal(deckClass('desktop', true, 'cockpit'), 'has-panel');
  assert.equal(deckClass('desktop', true, 'chase'), 'compact');
  assert.equal(deckClass('desktop', false, 'chase'), '');
  assert.equal(deckClass('phone', false, 'cockpit'), '');
  assert.equal(deckClass('phone', true, 'cockpit'), 'compact');
});
