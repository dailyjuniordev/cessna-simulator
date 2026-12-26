import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window ??= { addEventListener() {} } as unknown as Window & typeof globalThis;
const { InputManager, pitchFeel } = await import('../src/input/InputManager.ts');
const { HELD } = await import('../src/input/bindings.ts');
const { REALISM } = await import('../src/config/assists.ts');
import type { RealismLevel } from '../src/config/assists.ts';
import type { HeldAction, KeySensitivity } from '../src/input/bindings.ts';
import type { Simulation } from '../src/sim/Simulation.ts';

/** Pesawat tiruan secukupnya untuk InputManager.apply. */
const fakeSim = (realism: RealismLevel, airspeedKt: number) => ({
  assists: REALISM[realism],
  state: { instruments: { airspeedKt } },
  controls: { stick: { pitch: 0, roll: 0, yaw: 0 }, throttle: 0.5, mixture: 1, trim: 0, brakeLeft: 0, brakeRight: 0 },
}) as unknown as Simulation;

/** Tahan satu tombol (default tombol pertama aksi itu) selama `seconds`, lalu lepas selama `after` detik. */
function press(realism: RealismLevel, action: HeldAction, seconds: number, after = 0, airspeedKt = 85, { sensitivity = 'normal' as KeySensitivity, key = HELD[action][0] } = {}) {
  const input = new InputManager(() => {}), sim = fakeSim(realism, airspeedKt), dt = 1 / 60;
  input.isEnabled = true; input.sensitivity = sensitivity;
  for (let t = 0; t < seconds; t += dt) { input.keys.add(key); input.apply(sim, dt); }
  const held = { ...sim.controls.stick };
  input.keys.clear();
  for (let t = 0; t < after; t += dt) input.apply(sim, dt);
  return { held, released: sim.controls.stick };
}

test('Keyboard: ketukan cepat hanya koreksi halus', () => {
  assert.ok(press('standar', 'pitchUp', 0.1).held.pitch < 0.05);
  assert.ok(press('standar', 'rollRight', 0.1).held.roll < 0.1);
});

test('Keyboard: kiri-kanan mencapai simpangan penuh dalam setengah detik, seperti pesawat latih', () => {
  const roll = press('standar', 'rollRight', 0.5).held.roll;
  assert.ok(roll > 0.65 && roll <= 0.8, `miring ${roll}`);
});

test('Keyboard: ditahan 1 detik mencapai batas, dan batas naik-turun mengecil saat cepat', () => {
  const at = (airspeedKt: number) => press('standar', 'pitchUp', 1.05, 0, airspeedKt).held.pitch;
  assert.ok(at(55) > 0.7, `lambat ${at(55)}`);
  assert.ok(at(85) > 0.35 && at(85) < 0.5, `jelajah ${at(85)}`);
  assert.ok(at(120) < at(85) && at(120) > 0.15, `cepat ${at(120)}`);
});

test('Sentuh dan stik game: naik-turun dikecilkan saat cepat, kecuali di Santai', () => {
  const pull = (realism: RealismLevel, airspeedKt: number) => {
    const input = new InputManager(() => {}), sim = fakeSim(realism, airspeedKt);
    input.isEnabled = true; input.touch.pitch = 1; input.apply(sim, 1 / 60);
    return sim.controls.stick.pitch;
  };
  assert.equal(pull('standar', 60), 1);
  assert.ok(Math.abs(pull('standar', 120) - pitchFeel(120)) < 1e-9 && pitchFeel(120) < 0.35, `120 knot ${pull('standar', 120)}`);
  assert.equal(pull('santai', 120), 1);
});

test('Trim: ditahan 1 detik bergeser 0,12', () => {
  const input = new InputManager(() => {}), sim = fakeSim('standar', 100), dt = 1 / 60;
  input.isEnabled = true;
  for (let t = 0; t < 1 - dt / 2; t += dt) { input.keys.add(HELD.trimUp[0]); input.apply(sim, dt); }
  assert.ok(Math.abs(sim.controls.trim - 0.12) < 0.005, `trim ${sim.controls.trim}`);
});

test('Keyboard: dilepas, kemudi cepat kembali ke tengah', () => {
  const { released } = press('standar', 'rollRight', 1, 0.3);
  assert.equal(released.roll, 0);
});

test('Keyboard: tombol numpad gaya simulator sama dengan WASD', () => {
  for (const [action, key] of [['pitchUp', 'Numpad2'], ['rollLeft', 'Numpad4'], ['yawRight', 'NumpadEnter']] as const) {
    assert.deepEqual(press('standar', action, 1, 0, 85, { key }).held, press('standar', action, 1).held, key);
  }
});

test('Keyboard: kepekaan Pelan lebih halus, Cepat lebih tajam', () => {
  const at = (sensitivity: KeySensitivity, seconds: number) => press('standar', 'rollRight', seconds, 0, 85, { sensitivity }).held.roll;
  assert.ok(at('pelan', 0.5) < at('normal', 0.5) && at('normal', 0.5) < at('cepat', 0.5), 'urutan saat ditahan 0,5 detik');
  assert.ok(at('pelan', 3) < at('normal', 3) && at('normal', 3) < at('cepat', 3), 'urutan batas defleksi');
});

test('Kemudi mouse diabaikan selama autopilot menyala, supaya kursor bebas menekan panel', () => {
  const input = new InputManager(() => {}), sim = fakeSim('standar', 100);
  input.isEnabled = true; Object.assign(input.mouse, { isOn: true, roll: 0.8, pitch: 0.5 });
  (sim.state as unknown as { autopilot: { engaged: boolean } }).autopilot = { engaged: true };
  input.apply(sim, 1 / 60);
  assert.deepEqual([sim.controls.stick.roll, sim.controls.stick.pitch], [0, 0]);
  sim.state.autopilot.engaged = false;
  input.apply(sim, 1 / 60);
  assert.equal(sim.controls.stick.roll, 0.8);
});
