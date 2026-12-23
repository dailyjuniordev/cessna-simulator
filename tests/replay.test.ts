import assert from 'node:assert/strict';
import test from 'node:test';
import { FlightRecorder, ReplayPlayer } from '../src/game/Replay.ts';
import type { Controls } from '../src/sim/controls.ts';
import type { SimState } from '../src/sim/Simulation.ts';

/** Keadaan tiruan secukupnya: pesawat bergerak 50 m/detik ke utara. */
const frame = (time: number) => ({ state: { time, position: { x: time * 50, y: 0, z: -100 } } as SimState, controls: { throttle: 0.5 } as Controls });

function fill(recorder: FlightRecorder, seconds: number, hz = 120) {
  for (let i = 0; i <= seconds * hz; i++) recorder.record(frame(i / hz));
}

test('FlightRecorder menyimpan 20 cuplikan per detik dan hanya 90 detik terakhir', () => {
  const recorder = new FlightRecorder();
  fill(recorder, 10);
  assert.equal(recorder.frames.length, 201);
  fill(recorder, 120);
  assert.ok(recorder.frames[0].time >= 30 - 1e-9, `awal ${recorder.frames[0].time}`);
});

test('FlightRecorder merekam saat menyentuh walau di antara dua cuplikan', () => {
  const recorder = new FlightRecorder();
  recorder.record(frame(1));
  recorder.record(frame(1.01));
  recorder.record(frame(1.01), true);
  recorder.record(frame(1.01), true);
  assert.deepEqual(recorder.frames.map((item) => item.time), [1, 1.01]);
});

test('FlightRecorder menyalin keadaan, bukan menyimpan rujukan', () => {
  const recorder = new FlightRecorder(), live = frame(0);
  recorder.record(live);
  live.state.position.x = 999;
  assert.equal(recorder.frames[0].state.position.x, 0);
});

test('Rentang siaran ulang dimulai 20 detik sebelum sentuhan pertama, paling lama 45 detik', () => {
  const recorder = new FlightRecorder();
  fill(recorder, 80);
  recorder.touchdown(50, 240);
  recorder.touchdown(52, 90);
  assert.deepEqual(recorder.span(), { start: 30, end: 75 });
});

test('Tanpa sentuhan, siaran ulang memutar detik-detik terakhir; rekaman terlalu pendek tidak diputar', () => {
  const recorder = new FlightRecorder();
  fill(recorder, 30);
  assert.deepEqual(recorder.span(), { start: 10, end: 30 });
  const short = new FlightRecorder();
  fill(short, 1);
  assert.equal(short.span(), null);
});

test('FlightRecorder.at mengapit waktu dengan dua cuplikan', () => {
  const recorder = new FlightRecorder();
  fill(recorder, 5);
  const { before, after, blend } = recorder.at(2.01);
  assert.equal(before.time, 2);
  assert.ok(Math.abs(after.time - 2.05) < 1e-9);
  assert.ok(Math.abs(blend - 0.2) < 1e-6);
});

test('ReplayPlayer berhenti di akhir, lalu putar lagi dari awal', () => {
  const player = new ReplayPlayer({ start: 10, end: 12 });
  player.speed = 0.5;
  player.advance(2);
  assert.equal(player.time, 11);
  player.advance(5);
  assert.equal(player.time, 12);
  assert.equal(player.isPlaying, false);
  player.toggle();
  assert.equal(player.time, 10);
  assert.equal(player.isPlaying, true);
  player.seek(99);
  assert.equal(player.time, 12);
});
