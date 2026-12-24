import assert from 'node:assert/strict';
import test from 'node:test';
import { NM } from '../src/core/units.ts';
import { markerLabel, markerOpacity } from '../src/render/RunwayMarker.ts';

const clear = 40_000;

test('Penanda landasan: jelas di 2–9 NM, hilang saat dekat dan di luar 10 NM', () => {
  for (const nm of [2, 5, 9]) assert.equal(markerOpacity(nm * NM, clear, 0), 1, `${nm} NM`);
  for (const nm of [0.5, 10.5]) assert.equal(markerOpacity(nm * NM, clear, 0), 0, `${nm} NM`);
});

test('Penanda landasan: tidak menembus awan atau jarak pandang cuaca', () => {
  assert.equal(markerOpacity(5 * NM, clear, 1), 0);
  assert.equal(markerOpacity(5 * NM, 3000, 0), 0);
});

test('Penanda landasan: jarak dibulatkan ke 0,5 NM', () => {
  assert.equal(markerLabel('24', 3.6 * NM), '24 · 3,5 NM');
  assert.equal(markerLabel('25L', 5.1 * NM), '25L · 5,0 NM');
});
