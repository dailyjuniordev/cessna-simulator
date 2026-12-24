/** Uji checklist POH: isi tiap daftar dan urutan maju sepanjang penerbangan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import { CHECKLISTS } from '../src/config/checklists.ts';
import { ChecklistTracker } from '../src/game/ChecklistTracker.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { StartState } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';
import { bankStick, pitchStick } from './helpers.ts';

const DT = 1 / 120;
const CALM = { windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013, tempOffsetC: 0 };
const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' }) };
const make = (start: Partial<StartState>) => new Simulation({
  aircraft: WALET_180, terrain: flat, wind: new WindField(CALM), assists: REALISM.realistis,
  start: { position: { x: 0, y: 0 }, headingDeg: 0, ...start },
});
const fly = (sim: Simulation, tracker: ChecklistTracker, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds / DT; i++) { each?.(); sim.step(DT); if (i % 12 === 0) tracker.update(sim); }
};
const name = (tracker: ChecklistTracker, sim: Simulation) => tracker.view(sim).name;

test('Checklist mengikuti urutan POH dari start sampai mesin dimatikan', () => {
  assert.deepEqual(CHECKLISTS.map((list) => list.name), [
    'Start mesin', 'Setelah start', 'Sebelum lepas landas', 'Lepas landas', 'Menanjak', 'Jelajah', 'Turun', 'Sebelum mendarat', 'Setelah mendarat', 'Mematikan mesin',
  ]);
  for (const list of CHECKLISTS) assert.equal(new Set(list.items.map((item) => item.label)).size, list.items.length, `label unik di ${list.name}`);
});

test('Start dingin: checklist pindah ke "Setelah start" begitu mesin hidup dan semua butir beres', () => {
  const sim = make({ engineRunning: false }), tracker = new ChecklistTracker(), { switches } = sim.controls;
  fly(sim, tracker, 1);
  assert.equal(name(tracker, sim), 'Start mesin');
  Object.assign(switches, { master: true, alternator: true, navLights: true, magnetos: 3 });
  sim.controls.mixture = 1; sim.controls.throttle = 0.12;
  switches.fuelPump = true; fly(sim, tracker, 3.5); switches.fuelPump = false;
  fly(sim, tracker, 0.5);
  assert.ok(tracker.view(sim).items.find((item) => item.label === 'Pompa bantu')!.ok);
  switches.starter = true; fly(sim, tracker, 2.5);
  switches.starter = false;
  fly(sim, tracker, 3);
  assert.ok(sim.state.engine.running);
  assert.equal(name(tracker, sim), 'Setelah start');
});

test('Butir yang dilewatkan tidak menahan checklist bila fasenya sudah lewat', () => {
  const sim = make({}), tracker = new ChecklistTracker();
  fly(sim, tracker, 1);
  assert.equal(name(tracker, sim), 'Setelah start', 'mulai dengan mesin hidup melompati "Start mesin"');
  sim.controls.switches.parkingBrake = false;
  sim.controls.throttle = 1; sim.controls.trim = 0.4;
  fly(sim, tracker, 40, () => { sim.controls.stick.pitch = sim.state.instruments.airspeedKt > 55 ? pitchStick(sim, 8) : 0; sim.controls.stick.roll = bankStick(sim, 0); });
  assert.ok(!sim.state.onGround && sim.derived.climbFpm > 200, `menanjak ${sim.derived.climbFpm.toFixed(0)} fpm`);
  assert.equal(name(tracker, sim), 'Menanjak');
});

test('Mulai di ujung landasan langsung ke checklist "Lepas landas"', () => {
  const sim = make({}), tracker = new ChecklistTracker();
  tracker.reset('Lepas landas');
  fly(sim, tracker, 1);
  assert.equal(name(tracker, sim), 'Lepas landas');
});

test('Pilihan manual bertahan sampai checklist otomatis berpindah', () => {
  const sim = make({}), tracker = new ChecklistTracker();
  fly(sim, tracker, 1);
  tracker.step(1);
  fly(sim, tracker, 1);
  assert.equal(name(tracker, sim), 'Sebelum lepas landas');
  tracker.step(-1);
  assert.equal(name(tracker, sim), 'Setelah start');
  assert.equal(tracker.chosen, null, 'kembali ke pilihan otomatis');
  tracker.step(-1);
  assert.equal(name(tracker, sim), 'Start mesin');
  sim.controls.throttle = 0.2;
  fly(sim, tracker, 3);
  assert.equal(name(tracker, sim), 'Sebelum lepas landas', 'checklist otomatis maju dan pilihan manual dilepas');
});

test('Turun di bawah 1500 kaki membuka "Sebelum mendarat"', () => {
  const sim = make({ altitudeM: 300, speedKt: 70 }), tracker = new ChecklistTracker();
  sim.controls.throttle = 0.1;
  fly(sim, tracker, 10, () => { sim.controls.stick.pitch = pitchStick(sim, -4); sim.controls.stick.roll = bankStick(sim, 0); });
  assert.equal(name(tracker, sim), 'Sebelum mendarat');
});

test('Setelah mendarat dan berhenti: "Setelah mendarat", lalu "Mematikan mesin" sampai master OFF', () => {
  const sim = make({}), tracker = new ChecklistTracker();
  sim.state.landed = true;
  Object.assign(sim.controls.switches, { parkingBrake: false, pitotHeat: true });
  sim.controls.flapDetent = 2;
  fly(sim, tracker, 1);
  assert.equal(name(tracker, sim), 'Setelah mendarat');
  sim.controls.flapDetent = 0;
  Object.assign(sim.controls.switches, { landingLight: false, pitotHeat: false });
  fly(sim, tracker, 1);
  assert.equal(name(tracker, sim), 'Mematikan mesin');
  Object.assign(sim.controls.switches, { parkingBrake: true, avionics: false, navLights: false });
  sim.controls.switches.magnetos = 0; fly(sim, tracker, 1);
  sim.controls.switches.magnetos = 3; fly(sim, tracker, 2);
  assert.ok(sim.state.engine.running && sim.state.runUp.groundingPassed, 'uji grounding');
  sim.controls.mixture = 0;
  fly(sim, tracker, 6);
  assert.equal(sim.state.engine.running, false, 'campuran idle cut-off mematikan mesin');
  Object.assign(sim.controls.switches, { magnetos: 0, master: false });
  fly(sim, tracker, 0.5);
  assert.equal(name(tracker, sim), 'Mematikan mesin');
  assert.ok(tracker.view(sim).items.every((item) => item.ok));
});
