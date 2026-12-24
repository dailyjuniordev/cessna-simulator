/** Uji sistem pesawat, bantuan pilot, dan autopilot. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import type { RealismLevel } from '../src/config/assists.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { StartState } from '../src/sim/Simulation.ts';
import type { WeatherState } from '../src/sim/WindField.ts';
import { engageAutopilot } from '../src/sim/autopilot.ts';
import { WindField } from '../src/sim/WindField.ts';
import { DEG } from '../src/core/units.ts';
import { CHECKLISTS } from '../src/config/checklists.ts';
import { RUN_UP } from '../src/sim/runUp.ts';
import { isFlooded, isMixtureForPower } from '../src/sim/powerplant.ts';
import { crankingSound } from '../src/audio/cranking.ts';

const DT = 1 / 120;
const ROUGH = { windFromDeg: 60, windKt: 14, gustKt: 6, turbulence: 0.5, thermals: 0.6, qnhHpa: 1010, tempOffsetC: 14 };
const CALM = { windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013, tempOffsetC: 0 };
const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' }) };
const make = (start: Partial<StartState>, realism: RealismLevel = 'realistis', weather: WeatherState = CALM) => new Simulation({
  aircraft: WALET_180, terrain: flat, wind: new WindField(weather), assists: REALISM[realism],
  start: { position: { x: 0, y: 0 }, headingDeg: 0, ...start },
});
const run = (sim: Simulation, seconds: number, each?: (t: number) => void) => { for (let i = 0; i < seconds / DT; i++) { each?.(i * DT); sim.step(DT); } };

test('Autopilot menahan ketinggian dan arah dalam cuaca bergolak', () => {
  const sim = make({ altitudeM: 900, speedKt: 105 }, 'standar', ROUGH);
  sim.controls.throttle = 0.75;
  run(sim, 2);
  const ap = sim.state.autopilot;
  ap.headingBug = 120; ap.targetAltitudeFt = Math.round(sim.state.instruments.altitudeFt / 100) * 100 + 500;
  engageAutopilot(ap, sim.state.instruments, 0);
  run(sim, 180);
  let worst = 0;
  run(sim, 60, () => { worst = Math.max(worst, Math.abs(sim.state.instruments.altitudeFt - ap.targetAltitudeFt)); });
  console.log(`  simpangan ketinggian ${worst.toFixed(0)} kaki, arah ${sim.state.instruments.headingDeg.toFixed(0)}°`);
  assert.ok(worst < 150);
  assert.ok(Math.abs(sim.state.instruments.headingDeg - 120) < 8);
});

test('Mode Santai: miring dan hidung ditahan saat stik dilepas, miring kecil didatarkan, tidak bisa dipaksa stall', () => {
  const sim = make({ altitudeM: 900, speedKt: 95 }, 'santai', ROUGH);
  sim.controls.throttle = 0.7;
  sim.controls.stick.roll = 1; run(sim, 6);
  assert.ok(sim.derived.euler.roll > 32 * DEG && sim.derived.euler.roll < 46 * DEG, `miring ${sim.derived.euler.roll / DEG}`);
  sim.controls.stick.roll = 0; run(sim, 6);
  assert.ok(sim.derived.euler.roll > 32 * DEG, `miring tertahan ${sim.derived.euler.roll / DEG}`);
  let guard = 0;
  while (sim.derived.euler.roll > 3 * DEG && guard++ < 600) { sim.controls.stick.roll = -0.5; run(sim, 1 / 60); }
  sim.controls.stick.roll = 0; run(sim, 6);
  assert.ok(Math.abs(sim.derived.euler.roll) < 6 * DEG, `datar ${sim.derived.euler.roll / DEG}`);
  sim.controls.stick.pitch = 1; run(sim, 1);
  const atRelease = sim.derived.euler.pitch;
  sim.controls.stick.pitch = 0; run(sim, 3);
  assert.ok(atRelease > 5 * DEG, `hidung saat dilepas ${atRelease / DEG}`);
  assert.ok(Math.abs(sim.derived.euler.pitch - atRelease) < 3 * DEG, `hidung bergeser ${(sim.derived.euler.pitch - atRelease) / DEG}° setelah dilepas`);
  sim.controls.throttle = 0; sim.controls.stick.pitch = 1;
  let worst = 0; run(sim, 40, () => { worst = Math.max(worst, sim.state.stalled); });
  assert.ok(worst < 0.25, `stall ${worst}`);
});

test('Mode Santai: rudder otomatis tidak melawan rudder pemain di udara', () => {
  const sim = make({ altitudeM: 900, speedKt: 90 }, 'santai');
  sim.controls.throttle = 0.6; run(sim, 3);
  const start = sim.state.instruments.headingDeg;
  let opposed = false;
  sim.controls.stick.yaw = 0.4; run(sim, 2, (t) => { if (t > 0.3 && sim.state.surfaces.rudder > 0) opposed = true; });
  sim.controls.stick.yaw = 0; run(sim, 4);
  const turned = ((sim.state.instruments.headingDeg - start + 540) % 360) - 180;
  assert.equal(opposed, false, 'rudder berbalik arah saat masih ditekan');
  assert.ok(turned > 2, `arah berubah ${turned.toFixed(1)}°`);
});

test('Start dingin mengikuti checklist', () => {
  const sim = make({ engineRunning: false });
  const { switches } = sim.controls;
  run(sim, 2);
  assert.equal(sim.state.engine.rpm, 0);
  switches.starter = true; run(sim, 2);
  assert.equal(sim.state.engine.running, false, 'starter tidak bekerja tanpa master');
  Object.assign(switches, { master: true, alternator: true, magnetos: 3 });
  sim.controls.mixture = 1; sim.controls.throttle = 0.12;
  switches.fuelPump = true; run(sim, 3.5); switches.fuelPump = false;
  run(sim, 2.5);
  switches.starter = false; sim.controls.throttle = 0; run(sim, 15);
  assert.ok(sim.state.engine.running);
  console.log(`  langsam ${sim.state.engine.rpm.toFixed(0)} RPM, ${sim.state.electrical.volts.toFixed(1)} V, oli ${sim.state.engine.oilPressure.toFixed(0)} PSI`);
  assert.ok(sim.state.engine.rpm > 600 && sim.state.engine.rpm < 900);
  assert.ok(sim.state.electrical.volts >= 24.5, 'baterai sehat tidak memicu Volt rendah saat langsam');
  Object.assign(switches, { avionics: true, navLights: true, landingLight: true }); run(sim, 60);
  console.log(`  langsam dengan lampu dan avionik ${sim.state.electrical.volts.toFixed(2)} V, ${sim.state.electrical.amps.toFixed(1)} A`);
  assert.ok(sim.state.electrical.volts >= 24.5, 'beban taksi saat langsam hanya menguras sedikit');
});

const coldStart = (sim: Simulation, primeSeconds: number, waitSeconds = 0) => {
  Object.assign(sim.controls.switches, { master: true, alternator: true, magnetos: 3 });
  sim.controls.mixture = 1; sim.controls.throttle = 0.12;
  sim.controls.switches.fuelPump = primeSeconds > 0; run(sim, primeSeconds);
  sim.controls.switches.fuelPump = false; run(sim, waitSeconds);
  sim.controls.switches.starter = true; run(sim, 4);
  sim.controls.switches.starter = false; run(sim, 1);
  return sim.state.engine.running;
};

test('Realistis: mesin dingin hanya hidup setelah di-prime dengan pompa bantu', () => {
  assert.equal(coldStart(make({ engineRunning: false }), 0), false, 'tanpa priming');
  assert.equal(coldStart(make({ engineRunning: false }), 1), false, 'priming terlalu singkat');
  assert.equal(coldStart(make({ engineRunning: false }), 3.5), true, 'priming 3,5 detik');
  assert.equal(coldStart(make({ engineRunning: false }), 3.5, 120), false, 'bahan bakar menguap setelah dua menit');
});

test('Santai dan Standar: priming otomatis', () => {
  assert.equal(coldStart(make({ engineRunning: false }, 'santai'), 0), true);
  assert.equal(coldStart(make({ engineRunning: false }, 'standar'), 0), true);
});

test('Mesin yang masih hangat hidup lagi tanpa priming', () => {
  const sim = make({});
  run(sim, 2);
  sim.controls.mixture = 0; run(sim, 5);
  assert.equal(sim.state.engine.running, false);
  assert.ok(sim.state.engine.oilTempF > 120);
  assert.equal(coldStart(sim, 0), true);
});

test('Realistis: priming terlalu lama membuat mesin kebanjiran; gas penuh dan idle cut-off membersihkannya', () => {
  const sim = make({ engineRunning: false }), { switches } = sim.controls;
  assert.equal(coldStart(sim, 10), false, 'kebanjiran setelah priming 10 detik');
  assert.ok(isFlooded(sim.state.engine, false));
  sim.controls.throttle = 1; sim.controls.mixture = 0;
  switches.starter = true; run(sim, 3); switches.starter = false;
  assert.ok(!isFlooded(sim.state.engine, false), `sisa ${sim.state.engine.prime.toFixed(1)} detik`);
  sim.controls.throttle = 0.12; sim.controls.mixture = 1;
  switches.starter = true; run(sim, 4); switches.starter = false; run(sim, 1);
  assert.ok(sim.state.engine.running, 'hidup setelah dibersihkan');
});

test('Santai dan Standar tidak pernah kebanjiran', () => {
  const sim = make({ engineRunning: false }, 'standar');
  assert.equal(coldStart(sim, 15), true);
});

test('Uji grounding magneto: OFF sebentar di langsam lalu KEDUANYA, mesin tetap hidup', () => {
  const sim = make({}), { switches } = sim.controls;
  run(sim, 5);
  switches.magnetos = 0;
  let window = 0;
  run(sim, 4, () => { if (sim.state.engine.rpm > RUN_UP.stallRpm && sim.state.engine.stoppedFor < RUN_UP.restartSeconds) window += DT; });
  console.log(`  mesin masih bisa hidup lagi ${window.toFixed(1)} detik setelah magneto OFF`);
  assert.ok(window > 1.2, 'pemain punya waktu untuk mengembalikan magneto');
  sim.controls.switches.magnetos = 3; run(sim, 2);
  assert.equal(sim.state.engine.running, false, 'terlambat: mesin sudah berhenti');
  assert.equal(sim.state.runUp.groundingPassed, false);

  const again = make({ engineRunning: false });
  assert.ok(coldStart(again, 3.5), 'mesin dingin yang baru hidup');
  assert.ok(again.state.engine.oilTempF < 120, `oli masih dingin ${again.state.engine.oilTempF.toFixed(0)} °F`);
  run(again, 3);
  again.controls.switches.magnetos = 0; run(again, 1);
  again.controls.switches.magnetos = 3; run(again, 3);
  assert.ok(again.state.engine.running, 'mesin hidup lagi');
  assert.ok(again.state.runUp.groundingPassed);
});

test('Rem parkir menahan pesawat saat run-up dan gas penuh', () => {
  for (const throttle of [0.55, 1]) {
    const sim = make({});
    sim.controls.throttle = throttle; run(sim, 40);
    console.log(`  ${sim.state.engine.rpm.toFixed(0)} RPM: bergeser ${sim.state.position.x.toFixed(2)} m dalam 40 detik`);
    assert.ok(sim.state.position.x < 1);
  }
});

test('Suara starter: hanya saat starter memutar mesin yang mati, denyutnya mengikuti putaran', () => {
  const sim = make({ engineRunning: false }), { switches } = sim.controls;
  switches.starter = true; run(sim, 0.5);
  assert.equal(crankingSound(sim).level, 0, 'tanpa listrik starter diam');
  switches.master = true; run(sim, 1);
  const cranking = crankingSound(sim);
  console.log(`  memutar ${sim.state.engine.rpm.toFixed(0)} RPM, denyut ${cranking.pulseHz.toFixed(1)} Hz`);
  assert.equal(cranking.level, 1);
  assert.ok(Math.abs(cranking.pulseHz - sim.state.engine.rpm / 30) < 0.5);
  switches.starter = false; run(sim, 0.2);
  assert.equal(crankingSound(sim).level, 0);
  const warm = make({});
  warm.controls.switches.starter = true; run(warm, 0.5);
  assert.equal(crankingSound(warm).level, 0, 'mesin sudah hidup');
});

test('Realistis: di 7.500 kaki campuran kaya membuang tenaga; dikurangi sampai RPM tertinggi', () => {
  const sim = make({ altitudeM: 7500 * 0.3048, speedKt: 105 });
  const cruise = CHECKLISTS.find((list) => list.name === 'Jelajah')!.items.find((item) => item.label === 'Campuran')!;
  const hold = (seconds: number) => run(sim, seconds, () => { sim.controls.stick.pitch = Math.max(-1, Math.min(1, -sim.derived.climbFpm * 0.0008 - sim.state.rates.y)); });
  sim.controls.throttle = 0.8; sim.controls.mixture = 1; hold(20);
  const richRpm = sim.state.engine.rpm;
  assert.equal(isMixtureForPower(sim.state.engine), false);
  assert.equal(cruise.ok(sim), false);
  let best = { mixture: 1, rpm: 0 };
  for (let mixture = 1; mixture >= 0.55; mixture -= 0.025) {
    sim.controls.mixture = mixture; hold(3);
    if (sim.state.engine.rpm > best.rpm) best = { mixture, rpm: sim.state.engine.rpm };
  }
  sim.controls.mixture = best.mixture; hold(5);
  console.log(`  kaya ${richRpm.toFixed(0)} RPM, terbaik ${sim.state.engine.rpm.toFixed(0)} RPM pada campuran ${best.mixture.toFixed(2)}`);
  const gain = sim.state.engine.rpm - richRpm;
  assert.ok(gain >= 50 && gain <= 110, `naik ${gain.toFixed(0)} RPM, C172 sekitar 50–100`);
  assert.ok(isMixtureForPower(sim.state.engine) && cruise.ok(sim));
  sim.controls.mixture = 0.55; hold(3);
  assert.equal(isMixtureForPower(sim.state.engine), false, 'terlalu miskin');
});

test('Run-up: tiap magneto turun 50–150 RPM, selisih kiri-kanan kecil, checklist tercentang', () => {
  const sim = make({});
  const { switches } = sim.controls;
  const beforeTakeoff = CHECKLISTS.find((list) => list.name === 'Sebelum lepas landas')!;
  const items = () => Object.fromEntries(beforeTakeoff.items.map((item) => [item.label, item.ok(sim)]));
  run(sim, 3);
  assert.equal(items()['Magneto R'], false);
  run(sim, 12, () => { sim.controls.throttle += (RUN_UP.targetRpm - sim.state.engine.rpm) * 0.00002; });
  const both = sim.state.engine.rpm;
  assert.ok(Math.abs(both - RUN_UP.targetRpm) < 40, `gas run-up ${both.toFixed(0)} RPM`);
  assert.ok(items()['Gas run-up']);
  switches.magnetos = 1; run(sim, 4);
  switches.magnetos = 3; run(sim, 4);
  switches.magnetos = 2; run(sim, 4);
  assert.equal(items()['Magneto'], false, 'magneto belum kembali ke keduanya');
  switches.magnetos = 3; run(sim, 3);
  const { dropRight, dropLeft } = sim.state.runUp;
  console.log(`  ${both.toFixed(0)} RPM, turun R ${dropRight}, L ${dropLeft}, bergeser ${sim.state.position.x.toFixed(1)} m`);
  assert.ok(dropRight! >= 50 && dropRight! <= 150 && dropLeft! >= 50 && dropLeft! <= 150);
  assert.notEqual(dropRight, dropLeft);
  assert.ok(Math.abs(dropRight! - dropLeft!) <= RUN_UP.maxDifference);
  const after = items();
  assert.ok(after['Magneto R'] && after['Magneto L'] && after['Magneto']);
});

test('Run-up di bawah 1650 RPM tidak dihitung', () => {
  const sim = make({});
  sim.controls.throttle = 0.42; run(sim, 12);
  sim.controls.switches.magnetos = 1; run(sim, 4);
  assert.equal(sim.state.runUp.dropRight, null);
});

test('Mesin mati: melayang pada 68 KIAS sekitar 9 banding 1', () => {
  const sim = make({ altitudeM: 1200, speedKt: 72 }, 'santai');
  sim.failures.engine = true;
  run(sim, 100, () => { sim.controls.stick.pitch = Math.max(-1, Math.min(1, (sim.state.instruments.airspeedKt - 68) * 0.03 )); });
  const h = sim.derived.altitudeFt, d = sim.state.distanceM;
  run(sim, 60, () => { sim.controls.stick.pitch = Math.max(-1, Math.min(1, (sim.state.instruments.airspeedKt - 68) * 0.03 )); });
  const ratio = (sim.state.distanceM - d) / 0.3048 / (h - sim.derived.altitudeFt);
  console.log(`  rasio layang ${ratio.toFixed(1)}, ${sim.state.instruments.airspeedKt.toFixed(0)} KIAS, propeller ${sim.state.engine.rpm.toFixed(0)} RPM`);
  assert.ok(ratio > 7 && ratio < 11);
});

test('Alternator mati menguras baterai; pitot tersumbat membuat kecepatan salah saat menanjak', () => {
  const sim = make({ altitudeM: 600, speedKt: 90 }, 'santai');
  sim.controls.throttle = 1;
  sim.failures.alternator = true; sim.failures.pitot = true;
  run(sim, 10);
  console.log(`  alternator mati ${sim.state.electrical.volts.toFixed(2)} V`);
  assert.ok(sim.state.electrical.volts < 24.5);
  const before = sim.state.instruments.airspeedKt;
  run(sim, 60, () => { sim.controls.stick.pitch = 0.1; });
  assert.ok(sim.state.instruments.airspeedKt > before + 5);
});

test('Simpan dan pulihkan menghasilkan penerbangan yang sama', () => {
  const a = make({ altitudeM: 900, speedKt: 100 }); a.controls.throttle = 0.7; run(a, 5);
  const b = make({ altitudeM: 100, speedKt: 60 }); b.restore(a.serialize());
  run(a, 10); run(b, 10);
  assert.ok(Math.abs(a.state.position.x - b.state.position.x) < 1e-6);
});

test('Satu langkah fisika jauh di bawah anggaran 2 ms', () => {
  const sim = make({ altitudeM: 900, speedKt: 100 }, 'realistis', ROUGH);
  const start = performance.now(); run(sim, 60);
  const perStep = (performance.now() - start) / (60 / DT);
  console.log(`  ${perStep.toFixed(3)} ms per langkah`);
  assert.ok(perStep < 2);
});
