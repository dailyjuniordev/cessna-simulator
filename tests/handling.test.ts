/** Rasa kendali: trim cukup halus, dan stik pemain memberi beban g yang mirip di semua kecepatan. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import { LB } from '../src/core/units.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { StartState } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';
import type { WeatherState } from '../src/sim/WindField.ts';

globalThis.window ??= { addEventListener() {} } as unknown as Window & typeof globalThis;
const { pitchFeel } = await import('../src/input/InputManager.ts');

const DT = 1 / 120;
const CALM: WeatherState = { windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013.25, tempOffsetC: 0 } as WeatherState;
const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' as const }) };

function fly(speedKt: number, trim: number) {
  const fuelGallons = 40, load = 2550 * LB - WALET_180.mass.emptyKg - fuelGallons * 6 * LB;
  const start = { position: { x: 0, y: 0 }, headingDeg: 0, fuelGallons, payloadKg: { front: load * 0.62, rear: load * 0.38 }, altitudeM: 1500, speedKt, trim } as StartState;
  const sim = new Simulation({ aircraft: WALET_180, terrain: flat as never, wind: new WindField(CALM), assists: { ...REALISM.standar, damage: false, autoTrim: false }, start });
  sim.controls.throttle = 0.62;
  return sim;
}

const wingsLevel = (sim: Simulation) => { sim.controls.stick.roll = Math.max(-1, Math.min(1, -sim.derived.euler.roll * 3 - sim.state.rates.x * 0.8)); };

/** Kecepatan rata-rata setelah phugoid mereda, dengan stik naik-turun dilepas. */
function handsOffSpeed(trim: number) {
  const sim = fly(100, trim);
  let sum = 0, count = 0;
  for (let t = 0; t < 160; t += DT) { wingsLevel(sim); sim.step(DT); if (t > 120) { sum += sim.state.instruments.airspeedKt; count++; } }
  return sum / count;
}

/** Beban g tertinggi dalam 1,5 detik setelah pemain menarik stik sebesar `input`. */
function peakLoad(speedKt: number, trim: number, input: number) {
  const sim = fly(speedKt, trim);
  sim.controls.throttle = 0.65;
  for (let t = 0; t < 1; t += DT) sim.step(DT);
  let peak = 1;
  for (let t = 0; t < 1.5; t += DT) { sim.controls.stick.pitch = input * pitchFeel(sim.state.instruments.airspeedKt); sim.step(DT); peak = Math.max(peak, sim.state.instruments.gLoad); }
  return peak;
}

test('Satu ketukan trim (0,03) mengubah kecepatan jelajah 2–5 knot', () => {
  const before = handsOffSpeed(0.2), after = handsOffSpeed(0.23);
  assert.ok(before - after > 2 && before - after < 5, `${before.toFixed(1)} → ${after.toFixed(1)} knot`);
});

test('Tarikan stik yang sama memberi beban g yang mirip di 80–120 knot, dan stik penuh tetap di bawah 3,8 g', () => {
  const loads = [[80, 0.5], [100, 0.2], [120, 0.06]].map(([speed, trim]) => peakLoad(speed, trim, 0.3));
  assert.ok(Math.max(...loads) - Math.min(...loads) < 0.3, `beban ${loads.map((g) => g.toFixed(2))}`);
  const full = peakLoad(120, 0.06, 1);
  assert.ok(full < 3.8, `stik penuh di 120 knot: ${full.toFixed(2)} g`);
});
