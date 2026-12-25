/** Bintang, jalur belajar, stempel, dan buku log tanpa browser. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PATH, Progress, starsFor } from '../src/game/Progress.ts';

const memory = (initial: Record<string, unknown> = {}) => {
  const data: Record<string, unknown> = { ...initial };
  return { data, load: <T>(key: string, fallback: T): T => (key in data ? structuredClone(data[key] as T) : fallback), save: (key: string, value: unknown) => { data[key] = structuredClone(value); } };
};

test('Bintang mengikuti batas nilai pendaratan', () => {
  assert.deepEqual([0, 39, 40, 64, 65, 84, 85, 100].map(starsFor), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('Jalur belajar terbuka satu per satu', () => {
  const progress = new Progress(memory());
  assert.ok(progress.isUnlocked('perdana'));
  assert.ok(!progress.isUnlocked('mendarat'));
  assert.ok(progress.isUnlocked('bebas'));
  assert.equal(progress.next, 'perdana');
  const first = progress.complete('perdana', { stars: 3 });
  assert.equal(first.unlocked, 'mendarat');
  assert.equal(first.gained, 3);
  assert.ok(progress.isUnlocked('mendarat') && !progress.isUnlocked('angin-samping'));
  assert.equal(progress.next, 'mendarat');
});

test('Gagal tidak membuka misi berikutnya, dan bintang tidak pernah turun', () => {
  const progress = new Progress(memory());
  progress.complete('perdana', { stars: 3 });
  assert.equal(progress.complete('mendarat', { stars: 0, score: 30 }).unlocked, null);
  progress.complete('mendarat', { stars: 2, score: 70 });
  const worse = progress.complete('mendarat', { stars: 1, score: 50 });
  assert.equal(progress.stars('mendarat'), 2);
  assert.equal(progress.best('mendarat'), 70);
  assert.equal(worse.isBest, false);
  assert.equal(worse.gained, 0);
  assert.equal(progress.starTotal, 5);
  assert.equal(progress.pathDone, 2);
});

test('Buka semua misi', () => {
  const progress = new Progress(memory());
  progress.unlockAll();
  assert.ok(PATH.every((id) => progress.isUnlocked(id)));
  assert.ok(progress.isAllUnlocked);
});

test('Stempel bandara hanya untuk pendaratan di landasan', () => {
  const progress = new Progress(memory()), date = new Date('2026-12-22T10:00:00Z');
  assert.equal(progress.landed({ code: 'WIHH', isOnRunway: false, fpm: 300, total: 20 }, date), false);
  assert.equal(progress.stamp('WIHH'), null);
  assert.equal(progress.landed({ code: 'WIHH', isOnRunway: true, fpm: 240, total: 70 }, date), true);
  assert.equal(progress.landed({ code: 'WIHH', isOnRunway: true, fpm: 130, total: 88 }, date), false);
  assert.deepEqual(progress.stamp('WIHH'), { first: '2026-12-22', count: 2, best: 88 });
  assert.equal(progress.log.landings, 2);
  assert.equal(progress.log.smoothestFpm, 130);
  assert.equal(progress.log.bestScore, 88);
});

test('Buku log tersimpan dan dimuat ulang', () => {
  const store = memory(), progress = new Progress(store);
  progress.startFlight();
  progress.addAirborne(90);
  progress.crash();
  const again = new Progress(store);
  assert.equal(again.log.flights, 1);
  assert.equal(again.log.seconds, 90);
  assert.equal(again.log.crashes, 1);
});

test('Nilai lama dari versi sebelumnya ikut dipindahkan', () => {
  const progress = new Progress(memory({ scores: { mendarat: 90, bebas: 55 } }));
  assert.equal(progress.stars('mendarat'), 3);
  assert.equal(progress.best('bebas'), 55);
  assert.equal(progress.stars('bebas'), 0);
});

test('Tantangan harian terbuka setelah Mendarat di Halim', () => {
  const progress = new Progress(memory());
  assert.ok(!progress.isDailyUnlocked);
  progress.complete('perdana', { stars: 3 });
  assert.ok(!progress.isDailyUnlocked);
  progress.complete('mendarat', { stars: 1, score: 45 });
  assert.ok(progress.isDailyUnlocked);
});

test('Tantangan harian tetap terbuka bagi pemain undangan yang sudah punya nilai', () => {
  const store = memory();
  new Progress(store).recordDaily('2026-12-25', 60);
  assert.ok(new Progress(store).isDailyUnlocked);
});

test('Rentetan harian naik, bertahan sehari, lalu putus', () => {
  const progress = new Progress(memory());
  assert.deepEqual(progress.recordDaily('2026-12-30', 60), { isBest: true, streak: 1, isNewDay: true });
  assert.deepEqual(progress.recordDaily('2026-12-30', 50), { isBest: false, streak: 1, isNewDay: false });
  assert.equal(progress.recordDaily('2026-12-30', 75).isBest, true);
  assert.equal(progress.dailyBest('2026-12-30'), 75);
  assert.equal(progress.recordDaily('2026-12-31', 40).streak, 2);
  assert.equal(progress.recordDaily('2027-01-01', 40).streak, 3);
  assert.equal(progress.streak('2027-01-02'), 3, 'belum main hari ini, rentetan masih hidup');
  assert.equal(progress.streak('2027-01-03'), 0, 'kemarin terlewat, rentetan putus');
  assert.equal(progress.recordDaily('2027-01-03', 80).streak, 1);
  assert.equal(progress.log.longestStreak, 3);
});

test('Riwayat harian dibatasi 30 hari', () => {
  const progress = new Progress(memory());
  for (let day = 1; day <= 40; day++) progress.recordDaily(`2026-01-${String(day).padStart(2, '0')}`, day);
  assert.equal(Object.keys(progress.data.daily).length, 30);
});
