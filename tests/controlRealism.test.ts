/** Kemudi seperti pesawat sungguhan: hidung baru naik setelah melaju, autopilot lepas dengan halus, dan flap punya batas kecepatan. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import type { RealismLevel } from '../src/config/assists.ts';
import { DEG } from '../src/core/units.ts';
import { toggleAutopilot } from '../src/game/systems.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { StartState } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';
import { bankStick } from './helpers.ts';

const DT = 1 / 120;
const LEVELS: RealismLevel[] = ['santai', 'standar', 'realistis'];
const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' }) };
const make = (realism: RealismLevel, start: Partial<StartState>) => new Simulation({
  aircraft: WALET_180, terrain: flat, assists: REALISM[realism],
  wind: new WindField({ windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013, tempOffsetC: 0 }),
  start: { position: { x: 0, y: 0 }, headingDeg: 0, ...start },
});
const run = (sim: Simulation, seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += DT) { each?.(); sim.step(DT); } };

/** Terbang datar dengan autopilot, lalu gas dikurangi sehingga hidung harus lebih tinggi. */
function slowedOnAutopilot(realism: RealismLevel) {
  const sim = make(realism, { altitudeM: 1200, speedKt: 105, trim: 0.16 });
  sim.controls.throttle = 0.75;
  run(sim, 2);
  toggleAutopilot(sim);
  run(sim, 30);
  sim.controls.throttle = 0.45;
  run(sim, 60);
  return sim;
}

for (const realism of LEVELS) {
  for (const [device, pull] of [['keyboard', 0.75], ['sentuh', 1]] as const) {
    test(`${realism}, ${device}: gas penuh sambil menarik kemudi, hidung baru naik setelah 12 knot dan pesawat tetap lepas landas`, () => {
      const sim = make(realism, { trim: 0.6 });
      sim.controls.switches.parkingBrake = false;
      sim.controls.throttle = 1;
      sim.controls.stick.pitch = pull;
      let noseUpKt: number | null = null, liftoffKt: number | null = null;
      run(sim, 25, () => {
        const { state, controls } = sim;
        controls.stick.yaw = Math.max(-1, Math.min(1, -sim.derived.euler.yaw * 4 - state.rates.z * 2));
        controls.stick.roll = bankStick(sim, 0);
        if (state.time > 1 && !state.contacts[0]) noseUpKt ??= state.instruments.airspeedKt;
        if (state.instruments.airspeedKt > 15 && !state.onGround) liftoffKt ??= state.instruments.airspeedKt;
      });
      assert.ok(noseUpKt !== null && noseUpKt > 12, `hidung naik di ${noseUpKt} knot`);
      assert.ok(liftoffKt !== null, 'pesawat tidak lepas landas');
    });
  }

  test(`${realism}: melepas autopilot setelah gas dikurangi tidak menjatuhkan hidung`, () => {
    const sim = slowedOnAutopilot(realism), pitch = sim.derived.euler.pitch, altitude = sim.derived.altitudeFt;
    toggleAutopilot(sim);
    let lowest = pitch, lightest = 1;
    run(sim, 8, () => { lowest = Math.min(lowest, sim.derived.euler.pitch); lightest = Math.min(lightest, sim.state.instruments.gLoad); });
    assert.ok(pitch - lowest < 4 * DEG, `hidung turun ${((pitch - lowest) / DEG).toFixed(1)}°`);
    assert.ok(lightest > 0.85, `beban terendah ${lightest.toFixed(2)} g`);
    assert.ok(Math.abs(sim.derived.altitudeFt - altitude) < 60, `ketinggian bergeser ${(sim.derived.altitudeFt - altitude).toFixed(0)} kaki`);
  });

  test(`${realism}: menyalakan autopilot saat terbang datar tidak menghentak`, () => {
    const sim = slowedOnAutopilot(realism);
    toggleAutopilot(sim);
    run(sim, 1);
    toggleAutopilot(sim);
    let lightest = 1, heaviest = 1;
    run(sim, 5, () => { const g = sim.state.instruments.gLoad; lightest = Math.min(lightest, g); heaviest = Math.max(heaviest, g); });
    assert.ok(lightest > 0.92 && heaviest < 1.08, `beban ${lightest.toFixed(2)}–${heaviest.toFixed(2)} g`);
  });
}

for (const realism of LEVELS) {
  test(`${realism}: stik yang digerakkan jelas melepas autopilot dan langsung mengendalikan pesawat`, () => {
    const sim = slowedOnAutopilot(realism);
    sim.takeEvents();
    sim.controls.stick.roll = 0.6;
    run(sim, 2);
    assert.equal(sim.state.autopilot.engaged, false);
    assert.equal(sim.takeEvents().filter((event) => event.type === 'autopilotOverride').length, 1);
    assert.ok(sim.derived.euler.roll > 10 * DEG, `miring ${(sim.derived.euler.roll / DEG).toFixed(1)}°`);
  });

  test(`${realism}: sentuhan singkat atau kecil pada stik tidak melepas autopilot`, () => {
    const sim = slowedOnAutopilot(realism);
    sim.controls.stick.roll = 0.6; run(sim, 0.1);
    sim.controls.stick.roll = 0; run(sim, 1);
    sim.controls.stick.roll = 0.1; sim.controls.stick.pitch = 0.05; run(sim, 3);
    assert.equal(sim.state.autopilot.engaged, true);
  });
}

/** Terbang datar pada kecepatan tertentu, lalu tuas flap dipindah. */
function flapsAt(realism: RealismLevel, speedKt: number, detent: number, seconds: number) {
  const sim = make(realism, { altitudeM: 1200, speedKt, trim: 0.16 });
  sim.controls.throttle = 1;
  run(sim, 1);
  sim.controls.flapDetent = detent;
  run(sim, seconds, () => { sim.controls.stick.roll = bankStick(sim, 0); });
  return sim;
}

for (const realism of ['standar', 'realistis'] as const) {
  test(`${realism}: flap yang dipaksa turun jauh di atas batasnya macet dan tidak bisa dinaikkan lagi`, () => {
    const sim = flapsAt(realism, 125, 3, 8), stuck = sim.state.surfaces.flaps;
    assert.equal(sim.failures.flaps, true);
    assert.equal(sim.takeEvents().filter((event) => event.type === 'flapJam').length, 1);
    assert.ok(stuck > 5 && stuck < 30, `macet di ${stuck.toFixed(0)}°`);
    sim.controls.flapDetent = 0;
    run(sim, 5);
    assert.equal(sim.state.surfaces.flaps, stuck);
  });
}

test('Santai: flap di kecepatan tinggi tidak rusak', () => assert.equal(flapsAt('santai', 125, 3, 8).failures.flaps, false));

test('Flap dalam batas, atau segera dinaikkan lagi, tidak macet', () => {
  assert.equal(flapsAt('standar', 105, 1, 20).failures.flaps, false, 'flap 10° di 105 knot');
  assert.equal(flapsAt('standar', 80, 3, 20).failures.flaps, false, 'flap penuh di 80 knot');
  const sim = flapsAt('standar', 125, 2, 2);
  sim.controls.flapDetent = 0;
  run(sim, 10);
  assert.equal(sim.failures.flaps, false, 'dinaikkan lagi setelah 2 detik');
  assert.ok(sim.state.surfaces.flaps < 0.1);
});

for (const speedKt of [70, 100]) {
  test(`Realistis, ${speedKt} knot: aileron penuh tanpa rudder mengayun hidung 1–5° ke arah berlawanan, seperti uji terbang NASA TM-80163`, () => {
    const sim = make('realistis', { altitudeM: 1200, speedKt, trim: speedKt === 70 ? 0.65 : 0.2 });
    sim.controls.throttle = speedKt === 70 ? 0.45 : 0.65;
    run(sim, 20, () => { sim.controls.stick.roll = bankStick(sim, 0); sim.controls.stick.yaw = Math.max(-1, Math.min(1, sim.state.beta * 6)); });
    const heading = sim.derived.euler.yaw;
    let away = 0, slip = 0, isBanked = false;
    sim.controls.stick.yaw = 0;
    run(sim, 3, () => {
      isBanked ||= sim.derived.euler.roll > 25 * DEG;
      sim.controls.stick.roll = isBanked ? bankStick(sim, 30) : 1;
      away = Math.max(away, heading - sim.derived.euler.yaw);
      slip = Math.max(slip, sim.state.beta);
    });
    console.log(`  hidung ${(away / DEG).toFixed(1)}°, selip ${(slip / DEG).toFixed(1)}°`);
    assert.ok(away > 1 * DEG && away < 5 * DEG, `hidung berayun ${(away / DEG).toFixed(1)}°`);
    assert.ok(slip > 4 * DEG && slip < 12 * DEG, `selip ${(slip / DEG).toFixed(1)}°`);
  });
}
