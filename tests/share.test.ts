/** Bagikan hasil: kapan tersedia dan isi pesannya. */
import assert from 'node:assert/strict';
import test from 'node:test';
import type { LandingResult } from '../src/game/LandingJudge.ts';
import { shareInfo, shareText } from '../src/game/share.ts';

const URL = 'https://contoh.test/';
const landing = (total: number, isOnRunway = true): LandingResult => ({ total, verdict: '', place: 'WICC landasan 29', code: 'WICC', isOnRunway, fpm: 100, tip: '', rows: [] });
const daily = { id: 'harian', name: 'Tantangan harian', date: '2026-12-25' };

test('Tantangan harian: tanggal, bintang, dan rentetan ikut dibagikan', () => {
  const info = shareInfo(daily, landing(87), { airport: 'Husein Sastranegara', isRated: true, streak: 4 })!;
  assert.deepEqual(info, { title: 'Tantangan harian 25 Des', score: 87, stars: 3, place: 'Husein Sastranegara, landasan 29', streak: 4, date: '2026-12-25' });
  assert.equal(shareText(info, URL), '✈️ Tantangan harian 25 Des: nilaiku 87 dari 100 ★★★\nHusein Sastranegara, landasan 29 · rentetan 4 hari\n\nBisa mendarat lebih mulus? Main Mengudara, simulator terbang di atas Jawa. Gratis, langsung dari browser:\nhttps://contoh.test/?tantangan=2026-12-25');
});

test('Bintang mengikuti nilai, dan rentetan satu hari tidak disebut', () => {
  const text = shareText(shareInfo(daily, landing(50), { isRated: true, streak: 1 })!, URL);
  assert.match(text, /50 dari 100 ★☆☆/);
  assert.doesNotMatch(text, /rentetan/);
});

test('Terbang bebas dibagikan tanpa bintang', () => {
  const info = shareInfo({ id: 'bebas', name: 'Terbang bebas' }, landing(90), { airport: 'Budiarto', isRated: false })!;
  assert.equal(info.stars, null);
  assert.ok(shareText(info, URL).endsWith(URL));
  assert.doesNotMatch(shareText(info, URL), /[★☆]/);
});

test('Mendarat di luar landasan tidak bisa dibagikan', () => {
  assert.equal(shareInfo(daily, landing(30, false), { isRated: true }), null);
});
