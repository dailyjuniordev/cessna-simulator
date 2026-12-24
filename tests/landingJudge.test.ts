import assert from 'node:assert/strict';
import test from 'node:test';
import { FT } from '../src/core/units.ts';
import { crashTip } from '../src/game/crashTips.ts';
import { landingTip, touchPointScore } from '../src/game/LandingJudge.ts';

const score = (feet: number) => touchPointScore(feet * FT, 20);

test('Titik sentuh: poin penuh dari target sampai 400 kaki setelahnya', () => {
  for (const feet of [0, 200, 400]) assert.equal(score(feet), 20, `${feet} kaki`);
  assert.ok(score(800) < 20);
  assert.equal(score(2000), 0);
});

test('Titik sentuh: mendarat sebelum target lebih rendah daripada setelahnya', () => {
  for (const feet of [100, 200, 400]) assert.ok(score(-feet) < score(feet), `${feet} kaki`);
  assert.equal(score(-600), 0);
});

const row = (label: string, points: number, max: number) => ({ label, value: '', points, max });
const near = { isOnRunway: true, point: 50, speed: 65 };

test('Saran mendarat: diambil dari aspek yang paling banyak kehilangan poin, sesuai arah kesalahan', () => {
  assert.match(landingTip([row('Laju turun saat menyentuh', 5, 30), row('Garis tengah', 10, 15)], near), /Ratakan/);
  assert.match(landingTip([row('Kecepatan pendekatan', 0, 15)], { ...near, speed: 90 }), /Kurangi gas/);
  assert.match(landingTip([row('Kecepatan pendekatan', 0, 15)], { ...near, speed: 48 }), /Tambah sedikit gas/);
  assert.match(landingTip([row('Titik sentuh', 0, 20)], { ...near, point: -140 }), /sebelum target/);
  assert.match(landingTip([row('Titik sentuh', 0, 20)], { ...near, point: 700 }), /melayang/);
  assert.match(landingTip([row('Garis tengah', 13, 15), row('Memantul', -10, 0)], near), /memantul/);
  for (const label of ['Garis tengah', 'Sudut 3° terjaga', 'Hidung lurus']) assert.ok(landingTip([row(label, 0, 10)], near).length > 10, label);
});

test('Saran mendarat: pujian bila rapi, dan arahan ke landasan bila mendarat di luar', () => {
  assert.match(landingTip([row('Garis tengah', 14, 15)], near), /rapi/);
  assert.match(landingTip([row('Garis tengah', 15, 15)], { ...near, isOnRunway: false }), /ke landasan/);
});

test('Saran kecelakaan: tiap penyebab punya saran, dan stall didahulukan bila pesawat jatuh karena stall', () => {
  const causes = ['hard', 'wing', 'nose', 'water', 'overstress', 'overspeed'] as const;
  assert.equal(new Set(causes.map((cause) => crashTip(cause, false))).size, causes.length);
  assert.match(crashTip('hard', true), /STALL/);
  assert.doesNotMatch(crashTip('overspeed', true), /STALL/);
});
