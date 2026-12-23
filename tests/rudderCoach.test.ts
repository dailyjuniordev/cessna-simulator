import assert from 'node:assert/strict';
import test from 'node:test';
import { RudderCoach } from '../src/game/RudderCoach.ts';
import type { Simulation } from '../src/sim/Simulation.ts';

const DEG = Math.PI / 180;

/** Pesawat tiruan secukupnya untuk RudderCoach. */
const fakeSim = (autoRudder: number, { onGround = true, heading = 240, yaw = 0, roll = 0, beta = 0, airborneTime = 0 } = {}) => ({
  assists: { autoRudder },
  state: { onGround, airborneTime, beta, instruments: { headingDeg: heading } },
  controls: { throttle: 1, stick: { yaw, roll } },
  derived: { groundSpeedKt: 20 },
}) as unknown as Simulation;

test('Petunjuk rudder: muncul sekali saat pesawat menarik ke kiri di landasan', () => {
  const coach = new RudderCoach('keyboard');
  assert.equal(coach.update(fakeSim(0, { heading: 240 }), 0.1), null);
  assert.equal(coach.update(fakeSim(0, { heading: 238 }), 0.1), null);
  assert.match(coach.update(fakeSim(0, { heading: 235 }), 0.1) ?? '', /ke kiri.*Ketuk E/);
  assert.equal(coach.update(fakeSim(0, { heading: 230 }), 0.1), null);
});

test('Petunjuk rudder: diam bila rudder sudah ditekan atau rudder otomatis aktif', () => {
  const pressing = new RudderCoach('keyboard');
  pressing.update(fakeSim(0), 0.1);
  assert.equal(pressing.update(fakeSim(0, { heading: 234, yaw: 0.3 }), 0.1), null);
  const assisted = new RudderCoach('keyboard');
  assisted.update(fakeSim(0.6), 0.1);
  assert.equal(assisted.update(fakeSim(0.6, { heading: 234 }), 0.1), null);
});

test('Petunjuk rudder: tergelincir saat memiringkan sayap tanpa rudder', () => {
  const coach = new RudderCoach('touch');
  const slipping = fakeSim(0, { onGround: false, airborneTime: 30, roll: 0.6, beta: 6 * DEG });
  let tip = null;
  for (let i = 0; i < 10 && !tip; i++) tip = coach.update(slipping, 0.1);
  assert.match(tip ?? '', /bilah Rudder searah/);
});
