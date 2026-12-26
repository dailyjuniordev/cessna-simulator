/** Perintah panel Sistem: autopilot butuh avionik, target dibatasi, dan tampilan mengikuti saklar. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import { nudgeAltitude, nudgeClimb, nudgeHeading, systemsView, toggleAutopilot } from '../src/game/systems.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';

const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' }) };
const make = () => new Simulation({
  aircraft: WALET_180, terrain: flat, assists: REALISM.standar,
  wind: new WindField({ windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013, tempOffsetC: 0 }),
  start: { position: { x: 0, y: 0 }, headingDeg: 90, altitudeM: 900, speedKt: 100 },
});

test('Autopilot menyala hanya dengan avionik, dan mengambil arah serta ketinggian sekarang', () => {
  const sim = make();
  sim.step(1 / 120);
  sim.state.electrical.hasAvionics = false;
  toggleAutopilot(sim);
  assert.equal(sim.state.autopilot.engaged, false);
  sim.state.electrical.hasAvionics = true;
  toggleAutopilot(sim);
  const view = systemsView(sim).autopilot;
  assert.equal(view.engaged, true);
  assert.ok(Math.abs(view.headingBug - 90) <= 2, `arah ${view.headingBug}`);
  assert.equal(view.targetAltitudeFt % 100, 0);
  toggleAutopilot(sim);
  assert.equal(systemsView(sim).autopilot.engaged, false);
});

test('Tombol target autopilot berputar dan dibatasi', () => {
  const sim = make();
  sim.state.autopilot.headingBug = 355;
  nudgeHeading(sim, 10);
  assert.equal(sim.state.autopilot.headingBug, 5);
  sim.state.autopilot.targetAltitudeFt = 13800;
  nudgeAltitude(sim, 500);
  assert.equal(sim.state.autopilot.targetAltitudeFt, 14000);
  sim.state.autopilot.targetFpm = -1100;
  nudgeClimb(sim, -500);
  assert.equal(sim.state.autopilot.targetFpm, -1200);
});

test('Target 2.000 kaki yang dipilih pemain tidak diganti saat autopilot dinyalakan', () => {
  const sim = make();
  sim.step(1 / 120);
  nudgeAltitude(sim, 500);
  nudgeAltitude(sim, -500);
  toggleAutopilot(sim);
  assert.equal(sim.state.autopilot.targetAltitudeFt, 2000);
});

test('Arah tepat utara yang dipilih pemain tidak diganti saat autopilot dinyalakan', () => {
  const sim = make();
  sim.step(1 / 120);
  nudgeHeading(sim, 10);
  nudgeHeading(sim, -10);
  toggleAutopilot(sim);
  assert.equal(sim.state.autopilot.headingBug, 0);
});

test('Tampilan Sistem adalah salinan, bukan objek simulasi', () => {
  const sim = make(), view = systemsView(sim);
  view.switches.master = !view.switches.master;
  assert.notEqual(view.switches.master, sim.controls.switches.master);
});
