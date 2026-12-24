/** Daftar kontrol sentuh yang disesuaikan untuk HP. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL_GUIDE, ESSENTIALS, phoneRows } from '../src/input/bindings.ts';

const keys = (rows: Array<[string, string]>) => rows.map(([key]) => key);
const all = CONTROL_GUIDE.touch.flatMap((group) => group.rows);

test('HP: Parkir menjadi chip Rem parkir', () => {
  assert.equal(keys(phoneRows(ESSENTIALS.touch, false))[0], 'Chip Rem parkir');
  assert.ok(!keys(phoneRows(all, false)).includes('Parkir'));
});

test('HP: bilah Rudder hanya di Realistis', () => {
  assert.ok(!keys(phoneRows(all, false)).includes('Bilah Rudder'));
  assert.ok(keys(phoneRows(all, true)).includes('Bilah Rudder'));
});

test('HP: tombol Instrumen disebut terpisah dari tombol atas', () => {
  const rows = phoneRows(all, false), top = rows.find(([key]) => key === 'Tombol atas')!;
  assert.ok(!top[1].includes('Instrumen'));
  assert.ok(keys(rows).includes('Instrumen'));
});
