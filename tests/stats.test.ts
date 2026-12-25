/** Statistik anonim: kapan boleh dikirim, isi alamatnya, dan kejadian tiap penerbangan. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { STATS_HOST } from '../src/config/stats.ts';
import { canSend, countUrl } from '../src/core/stats.ts';
import { FlightStats } from '../src/game/FlightStats.ts';

const allowed = { code: 'contoh', host: STATS_HOST, isEnabled: true, isPrivacySignalOn: false };

test('Hanya dikirim dari situs resmi, dengan kode, dan bila pemain tidak menolak', () => {
  assert.equal(canSend(allowed), true);
  for (const change of [{ code: '' }, { host: 'localhost' }, { isEnabled: false }, { isPrivacySignalOn: true }]) assert.equal(canSend({ ...allowed, ...change }), false, JSON.stringify(change));
});

test('Alamat memuat kejadian, dan dari halaman asal hanya nama situsnya', () => {
  const url = new URL(countUrl('contoh', 'mulai/perdana', 'https://asal.test/profil/budi?id=7'));
  assert.equal(url.origin + url.pathname, 'https://contoh.goatcounter.com/count');
  assert.deepEqual(Object.fromEntries(url.searchParams), { p: 'mulai/perdana', e: 'true', r: 'https://asal.test' });
  assert.equal(new URL(countUrl('contoh', 'buka')).searchParams.has('r'), false);
});

test('Tiap penerbangan punya satu akhir', () => {
  const events: string[] = [], stats = new FlightStats((event) => events.push(event));
  stats.left(1);
  stats.start('perdana'); stats.left(3); stats.left(3);
  stats.start('mendarat'); stats.landed('mendarat', { isOnRunway: true, total: 90 }); stats.left(null);
  stats.start('mendarat'); stats.landed('mendarat', { isOnRunway: false, total: 20 });
  stats.start('bebas'); stats.crashed('bebas', 'water');
  stats.start('bebas'); stats.left(null);
  assert.deepEqual(events, [
    'mulai/perdana', 'berhenti/perdana/langkah-3',
    'mulai/mendarat', 'mendarat/mendarat/bintang-3',
    'mulai/mendarat', 'mendarat/mendarat/luar-landasan',
    'mulai/bebas', 'kecelakaan/bebas/water',
    'mulai/bebas', 'berhenti/bebas',
  ]);
});
