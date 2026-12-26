/** Teks HUD: label peringatan, angin, dan checklist dihitung dari keadaan pesawat. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import { flightChips, windDisplay } from '../src/game/hud.ts';
import type { NavReading } from '../src/game/Navigation.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';

const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' }) };
/** `altitudeM` 10 = tinggi tempat angin permukaan diukur. */
const make = (windKt = 0, gustKt = 0, altitudeM = 900) => new Simulation({
  aircraft: WALET_180, terrain: flat, assists: REALISM.standar,
  wind: new WindField({ windFromDeg: 270, windKt, gustKt, turbulence: 0, thermals: 0, qnhHpa: 1013, tempOffsetC: 0 }),
  start: { position: { x: 0, y: 0 }, headingDeg: 0, altitudeM, speedKt: 100 },
});
const noTarget = { name: '', distanceNm: Infinity } as NavReading;

test('Label HUD: flap, waktu dipercepat, dan rem parkir di udara sebagai peringatan', () => {
  const sim = make();
  sim.controls.flapDetent = 1; sim.controls.switches.parkingBrake = true;
  const chips = flightChips(sim, noTarget, 2, false);
  assert.deepEqual(chips.find((chip) => chip.label === 'Rem parkir'), { label: 'Rem parkir', level: 'warn' });
  assert.ok(chips.some((chip) => chip.label === 'Flap 10°'));
  assert.deepEqual(chips.at(-1), { label: 'Waktu 2×', level: 'active' });
});

test('Angin HUD: teks lengkap di layar lebar, ringkas dengan tanda hembusan di HP', () => {
  const sim = make(12, 6, 10);
  const wide = windDisplay(sim, false), compact = windDisplay(sim, true);
  assert.match(wide.text, /^270°\/12 G18$/);
  assert.equal(wide.label, 'Angin');
  assert.equal(compact.text, '12');
  assert.equal(compact.label, 'Hembus');
  assert.ok(compact.isGusty);
  assert.equal(((wide.towardDeg % 360) + 360) % 360, 90, 'angin dari barat bertiup ke kanan hidung yang menghadap utara');
  assert.equal(windDisplay(make(), false).text, 'Tenang');
});

test('Label HUD: flap macet menampilkan posisi sebenarnya, tanpa peringatan kecepatan flap', () => {
  const sim = make();
  sim.controls.flapDetent = 3; sim.state.surfaces.flaps = 18; sim.failures.flaps = true; sim.state.instruments.airspeedKt = 120;
  const labels = flightChips(sim, noTarget, 1, false).map((chip) => chip.label);
  assert.ok(labels.includes('Flap macet 18°'), labels.join(', '));
  assert.ok(!labels.some((label) => label === 'Flap: kurangi kecepatan' || label === 'Flap 30°'), labels.join(', '));
});
