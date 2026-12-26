/** Panel instrumen HP yang bisa digeser. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { offsetOf, placeOf } from '../src/ui/PanelDrag.ts';

const home = { left: 188, top: 306, right: 636, bottom: 376 }, area = { left: 10, top: 64, right: 834, bottom: 382 };

test('Panel yang digeser kembali ke titik yang sama setelah disimpan', () => {
  const offset = offsetOf(placeOf({ x: 60, y: -150 }, home, area)!, home, area);
  assert.ok(Math.abs(offset.x - 60) < 1e-6 && Math.abs(offset.y + 150) < 1e-6);
});

test('Panel tidak bisa digeser keluar layar', () => {
  assert.deepEqual(placeOf({ x: -900, y: -900 }, home, area), { x: 0, y: 0 });
  assert.deepEqual(placeOf({ x: 900, y: 900 }, home, area), { x: 1, y: 1 });
});

test('Dilepas dekat tempat asal, panel menempel kembali', () => {
  assert.equal(placeOf({ x: 12, y: -15 }, home, area), null);
  assert.notEqual(placeOf({ x: 0, y: -40 }, home, area), null);
});

test('Posisi tersimpan tetap di dalam layar yang lebih kecil', () => {
  const small = { left: 185, top: 250, right: 464, bottom: 317 }, narrow = { left: 10, top: 58, right: 657, bottom: 367 };
  const { x, y } = offsetOf({ x: 1, y: 0 }, small, narrow);
  assert.equal(small.right + x, narrow.right);
  assert.equal(small.top + y, narrow.top);
});
