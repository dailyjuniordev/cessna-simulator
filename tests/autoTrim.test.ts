/** Trim otomatis: stik dilepas, kecepatan bertahan, tanpa ayunan yang membesar. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import { LB } from '../src/core/units.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { StartState } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';
import type { WeatherState } from '../src/sim/WindField.ts';

const DT = 1 / 120;
const CALM: WeatherState = { windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013.25, tempOffsetC: 0 } as WeatherState;
const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' as const }) };

function fly(speedKt: number, trim: number, autoTrim = true) {
  const fuelGallons = 40, load = 2550 * LB - WALET_180.mass.emptyKg - fuelGallons * 6 * LB;
  const start = { position: { x: 0, y: 0 }, headingDeg: 0, fuelGallons, payloadKg: { front: load * 0.62, rear: load * 0.38 }, altitudeM: 1500, speedKt, trim } as StartState;
  const sim = new Simulation({ aircraft: WALET_180, terrain: flat as never, wind: new WindField(CALM), assists: { ...REALISM.standar, damage: false, autoTrim }, start });
  sim.controls.throttle = 0.62;
  return sim;
}

const wingsLevel = (sim: Simulation) => { sim.controls.stick.roll = Math.max(-1, Math.min(1, -sim.derived.euler.roll * 3 - sim.state.rates.x * 0.8)); };

/** Jalankan `seconds` detik; kembalikan kecepatan terendah dan tertinggi sesudah `from` detik. */
function run(sim: Simulation, seconds: number, from = 0, each?: (t: number) => void) {
  let low = Infinity, high = -Infinity;
  for (let t = 0; t < seconds; t += DT) {
    each?.(t); wingsLevel(sim); sim.step(DT);
    if (t >= from) { const kt = sim.state.instruments.airspeedKt; low = Math.min(low, kt); high = Math.max(high, kt); }
  }
  return { low, high };
}

test('Stik dilepas setelah ditarik: ayunan diredam, lalu kecepatan ditahan', () => {
  for (const [pull, label] of [[0.1, 'tarik'], [-0.1, 'dorong']] as const) {
    const sim = fly(100, 0.16);
    run(sim, 30);
    run(sim, 2, 0, () => { sim.controls.stick.pitch = pull; });
    sim.controls.stick.pitch = 0;
    const released = sim.state.instruments.airspeedKt;
    let lockedAt = 0, low = Infinity, high = -Infinity;
    run(sim, 120, 0, (t) => {
      if (!lockedAt && sim.state.autoTrim.targetKt !== null) lockedAt = t;
      if (lockedAt) { const kt = sim.state.instruments.airspeedKt; low = Math.min(low, kt); high = Math.max(high, kt); }
    });
    const held = sim.state.autoTrim.targetKt!;
    console.log(`  ${label}: lepas ${released.toFixed(1)} kt, dikunci ${held.toFixed(1)} kt setelah ${lockedAt.toFixed(1)} dtk, lalu ${low.toFixed(1)}–${high.toFixed(1)} kt, trim ${sim.controls.trim.toFixed(2)}`);
    assert.ok(lockedAt > 0 && lockedAt < 15);
    assert.ok(held - low < 4 && high - held < 4);
  }
});

test('Tanpa trim otomatis kecepatan yang sama tidak ditahan', () => {
  const sim = fly(100, 0.16, false);
  run(sim, 30);
  run(sim, 4, 0, () => { sim.controls.stick.pitch = 0.15; });
  sim.controls.stick.pitch = 0;
  const before = sim.state.instruments.airspeedKt;
  const { low, high } = run(sim, 90, 30);
  console.log(`  tanpa: saat lepas ${before.toFixed(1)} kt, lalu ${low.toFixed(1)}–${high.toFixed(1)} kt`);
  assert.ok(high - low > 10);
});

test('Gas dikurangi: kecepatan tetap, pesawat turun', () => {
  const sim = fly(100, 0.16);
  run(sim, 40);
  const held = sim.state.autoTrim.targetKt!;
  sim.controls.throttle = 0.4;
  const { low, high } = run(sim, 90, 40);
  console.log(`  ditahan ${held.toFixed(1)} kt, lalu ${low.toFixed(1)}–${high.toFixed(1)} kt, naik ${sim.derived.climbFpm.toFixed(0)} kaki/menit`);
  assert.ok(Math.abs(low - held) < 4 && Math.abs(high - held) < 4);
  assert.ok(sim.derived.climbFpm < -200);
});

test('Trim diubah manual: kecepatan baru yang dikunci', () => {
  const sim = fly(100, 0.16);
  run(sim, 40);
  const first = sim.state.autoTrim.targetKt!;
  sim.controls.trim += 0.15;
  run(sim, 0.5);
  assert.equal(sim.state.autoTrim.targetKt, null);
  const { low, high } = run(sim, 120, 60);
  const second = sim.state.autoTrim.targetKt!;
  console.log(`  ${first.toFixed(1)} kt → ${second.toFixed(1)} kt, lalu ${low.toFixed(1)}–${high.toFixed(1)} kt`);
  assert.ok(second < first - 5);
  assert.ok(second - low < 2 && high - second < 2);
});
