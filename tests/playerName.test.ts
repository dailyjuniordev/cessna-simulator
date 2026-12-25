/** Nama papan peringkat: bentuk yang diterima dan saringan kata, termasuk nama wajar yang mirip kata terlarang. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { checkName } from '../src/core/playerName.ts';

test('Nama wajar diterima dan spasinya dirapikan', () => {
  assert.equal(checkName('  Budi   Santoso ').name, 'Budi Santoso');
  for (const name of ['Asuka', 'Santai Aja', 'Nazira', 'Bang Satria', 'Rian Jingga', 'Dickson', 'Nigeria Air', 'Taira', 'Babinsa', 'M. Ihsan', "D'Artagnan", 'Pilot_07', 'José', 'Yoshitaka', 'Colin', 'Cassandra', 'Al', 'Analis', 'Penyu', 'Ewen', 'Hasan 99', 'Kontraktor', 'Titis', 'Kasus 5']) {
    assert.equal(checkName(name).problem, null, name);
  }
});

test('Kata terlarang ditolak, juga yang disamarkan', () => {
  for (const name of ['kontol', 'KONTOL', 'k0nt0l', 'kooontol', 'k.o.n.t.o.l', 'k o n t o l', 'kon tol', 'Si Anjing', 'anj1ng', 'anjingmu', 'tai', 'T A I', 'babi123', 'b4bi', 'Dasar Asu', 'bángsat', 'ｂａｂｉ', 'fuckyou', 'FUUUCK', 'sh1t', 'n1gger', 'nazi', 'admin']) {
    assert.match(checkName(name).problem ?? 'lolos', /tidak bisa dipakai/, name);
  }
});

test('Bentuk yang salah ditolak', () => {
  for (const name of ['', ' ', 'a', 'x'.repeat(17), '12345', '<b>Budi</b>', 'Budi\u202E', 'а́дмин', 'Budi 🛩']) assert.notEqual(checkName(name).problem, null, name);
});
