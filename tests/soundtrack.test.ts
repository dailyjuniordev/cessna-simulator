/** Kapan lagu tema diputar, dan nada yang ditulisnya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { SONGS } from '../src/audio/themeSong.ts';
import type { SongBand } from '../src/audio/songBand.ts';
import { Soundtrack } from '../src/game/Soundtrack.ts';
import type { SoundtrackMoment } from '../src/game/Soundtrack.ts';

const MENU: SoundtrackMoment = { mode: 'menu', isPaused: true, isAlerting: false };
const FLYING: SoundtrackMoment = { mode: 'flying', isPaused: false, isAlerting: false };

function setup(volume = 1) {
  const log: string[] = [], player = { isReady: true, level: -1, prepare: () => {}, play: (part: string) => { log.push(part); }, stop: () => { log.push('stop'); }, setLevel(level: number) { player.level = level; } };
  const soundtrack = new Soundtrack(player);
  soundtrack.setVolume(volume);
  log.length = 0;
  const run = (seconds: number, moment: SoundtrackMoment) => { for (let t = 0; t < seconds; t += 0.1) soundtrack.update(0.1, moment); };
  return { log, player, soundtrack, run };
}

test('Musik: menu berulang tanpa dimulai lagi, dan berhenti saat terbang', () => {
  const { log, run } = setup();
  run(5, MENU);
  assert.deepEqual(log, ['menu']);
  run(5, FLYING);
  assert.deepEqual(log, ['menu', 'stop']);
});

test('Musik: saat terbang hanya sesekali, dan jeda tidak menghabiskan waktu tunggunya', () => {
  const { log, player, run } = setup();
  run(20, FLYING);
  run(60, { ...FLYING, isPaused: true });
  assert.equal(player.level, 0);
  assert.deepEqual(log, ['stop']);
  run(10, FLYING);
  assert.deepEqual(log, ['stop', 'flight']);
  run(120, FLYING);
  assert.equal(log.length, 2);
  run(40, FLYING);
  assert.deepEqual(log, ['stop', 'flight', 'flight']);
});

test('Musik: mengecil saat ada peringatan', () => {
  const { player, run } = setup(0.8);
  run(1, { ...FLYING, isAlerting: true });
  assert.equal(player.level, 0.2);
  run(1, FLYING);
  assert.equal(player.level, 0.8);
});

test('Musik: jingle tetap terdengar di dialog hasil, sedangkan kecelakaan menghentikan lagu', () => {
  const good = setup();
  good.run(1, FLYING);
  good.soundtrack.celebrate();
  good.run(1, { ...FLYING, isPaused: true });
  assert.equal(good.player.level, 1);
  good.run(1, { ...FLYING, mode: 'over', isPaused: true });
  assert.deepEqual(good.log, ['stop', 'landing']);

  const crash = setup();
  crash.run(30, FLYING);
  crash.run(1, { ...FLYING, mode: 'over', isPaused: true });
  assert.deepEqual(crash.log, ['stop', 'flight', 'stop']);
});

test('Musik: tidak diputar saat dimatikan, dan mulai lagi di menu saat dinyalakan', () => {
  const { log, soundtrack, run } = setup(0);
  run(5, MENU);
  soundtrack.celebrate();
  assert.deepEqual(log, []);
  soundtrack.setVolume(1);
  run(1, MENU);
  assert.deepEqual(log, ['menu']);
});

test('Lagu tema: semua nada mulai di dalam lagunya dan berada di tangga nada D mayor', () => {
  const scale = new Set([2, 4, 6, 7, 9, 11, 1]);
  for (const [part, { seconds, write }] of Object.entries(SONGS)) {
    let count = 0;
    const note = (at: number, midi: number) => { count++; assert.ok(at >= 0 && at < seconds, `${part}: ${at}`); assert.ok(scale.has(midi % 12), `${part}: ${midi}`); };
    const beat = (at: number) => assert.ok(at >= 0 && at < seconds, `${part}: ${at}`);
    const band: SongBand = { guitar: note, flute: note, angklung: note, bass: note, ukulele: note, marimba: note, tom: note, shaker: beat, kick: beat, clap: beat, crash: beat };
    write(band);
    assert.ok(count > 10, part);
  }
});
