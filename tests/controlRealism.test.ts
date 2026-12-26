/** Kemudi seperti pesawat sungguhan: hidung baru naik setelah melaju, dan melepas autopilot tidak menghentak. */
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
