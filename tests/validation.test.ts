/**
 * Uji validasi: perilaku pesawat harus cocok dengan angka buku manual (POH) pesawat latih 180 hp.
 * Jalankan: npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import type { Assists } from '../src/config/assists.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { StartState } from '../src/sim/Simulation.ts';
import type { WeatherState } from '../src/sim/WindField.ts';
import { WindField } from '../src/sim/WindField.ts';
import { clamp } from '../src/core/math.ts';
import { DEG, FT, LB } from '../src/core/units.ts';

const DT = 1 / 120;
const CALM = { windFromDeg: 0, windKt: 0, gustKt: 0, turbulence: 0, thermals: 0, qnhHpa: 1013.25, tempOffsetC: 0 };
const flat = { sample: () => ({ height: 0, normal: { x: 0, y: 0, z: -1 }, surface: 'asphalt' }) };

/** Pesawat pada bobot maksimum 2.550 lb di udara standar tanpa angin. */
function fly(start: Partial<StartState> = {}, assists: Assists = REALISM.realistis, weather: WeatherState = CALM) {
  const fuelGallons = 40;
  const load = 2550 * LB - WALET_180.mass.emptyKg - fuelGallons * 6 * LB;
  return new Simulation({
    aircraft: WALET_180, terrain: flat, wind: new WindField(weather), assists: { ...assists, autoMixture: true, damage: false },
    start: { position: { x: 0, y: 0 }, headingDeg: 0, fuelGallons, payloadKg: { front: load * 0.62, rear: load * 0.38 }, ...start },
  });
}
const calibratedKt = (sim: Simulation) => Math.sqrt((sim.derived.trueAirspeedKt ** 2) * densityRatio(-sim.state.position.z));
const densityRatio = (altitude: number) => Math.pow(1 - 2.25577e-5 * altitude, 4.2559);

/**
 * Pilot uji. Lingkar luar memilih sudut hidung dari laju naik atau kecepatan;
 * lingkar dalam menahan sudut itu dengan elevator.
 */
interface PilotTarget { climbFpm?: number | null; speedKt?: number | null; bankDeg?: number }
/** Ingatan pilot uji antar langkah. */
interface PilotMemory { yaw?: number; pitch?: number; speed?: number; pull?: number; lift?: number }

function pilot(sim: Simulation, { climbFpm = null, speedKt = null, bankDeg = 0 }: PilotTarget, memory: PilotMemory) {
  const { euler, climbFpm: climb } = sim.derived, { rates, beta } = sim.state, { stick } = sim.controls;
  stick.roll = clamp((bankDeg * DEG - euler.roll) * 2.5 - rates.x * 0.8, -1, 1);
  memory.yaw = clamp((memory.yaw ?? 0) + beta * 2.5 * DT, -1, 1);
  stick.yaw = clamp(memory.yaw + beta * 4, -1, 1);

  memory.pitch ??= euler.pitch;
  memory.speed ??= calibratedKt(sim);
  const speed = calibratedKt(sim), trend = (speed - memory.speed) / DT;
  memory.speed = speed;
  const error = climbFpm !== null ? (climbFpm - climb) * 0.00006 : (speed - (speedKt ?? speed)) * 0.006 + trend * 0.02;
  memory.pitch = clamp(memory.pitch + error * DT * 2, -25 * DEG, 32 * DEG);
  const pitchError = memory.pitch + (climbFpm !== null ? error * 2 : 0) - euler.pitch;
  memory.pull = clamp((memory.pull ?? 0) + pitchError * 4 * DT, -1, 1);
  stick.pitch = clamp(memory.pull + pitchError * 3 - rates.y * 0.9, -1, 1);
}
function run(sim: Simulation, seconds: number, target?: PilotTarget, memory: PilotMemory = {}) {
  for (let i = 0; i < seconds / DT; i++) { if (target) pilot(sim, target, memory); sim.step(DT); }
  return memory;
}
const near = (actual: number, expected: number, tolerance: number, label: string) => {
  console.log(`  ${label}: ${actual.toFixed(1)} (target ${expected} ± ${tolerance})`);
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual.toFixed(1)} di luar ${expected} ± ${tolerance}`);
};

/** Kurangi kecepatan 1 knot per detik dengan ketinggian tetap sampai pesawat tak sanggup menahan. */
function stallSpeed(flapDetent: number, bankDeg = 0) {
  const sim = fly({ altitudeM: 900, speedKt: bankDeg ? 105 : 75 });
  sim.controls.flapDetent = flapDetent;
  sim.controls.throttle = bankDeg ? 1 : 0.35;
  const memory = run(sim, 9, { climbFpm: 0, bankDeg });
  sim.controls.throttle = 0;
  let lowest = 999;
  for (let t = 0; t < 60 && sim.state.stalled < 0.12; t += DT) {
    pilot(sim, { climbFpm: 0, bankDeg }, memory); sim.step(DT); lowest = calibratedKt(sim);
  }
  return lowest;
}

test('Stall tanpa flap: 53 KCAS', () => near(stallSpeed(0), 53, 2, 'stall flap 0'));
test('Stall flap penuh: 48 KCAS', () => near(stallSpeed(3), 48, 2, 'stall flap 30'));
test('Stall pada kemiringan 60°: 75 KCAS', () => near(stallSpeed(0, 60), 75, 4, 'stall 60°'));

test('Kecepatan maksimum di permukaan laut: 126 knot', () => {
  const sim = fly({ altitudeM: 30, speedKt: 115 });
  sim.controls.throttle = 1;
  run(sim, 120, { climbFpm: 0 });
  near(sim.derived.trueAirspeedKt, 126, 3, 'Vmax');
  near(sim.state.engine.rpm, 2700, 90, 'RPM pada Vmax');
});

test('Jelajah 75% di 8.500 kaki: 124 knot', () => {
  const sim = fly({ altitudeM: 8500 * FT, speedKt: 120 });
  sim.controls.throttle = 1;
  run(sim, 150, { climbFpm: 0 });
  near(sim.state.engine.horsepower / 1.8, 75, 3, 'tenaga %');
  near(sim.derived.trueAirspeedKt, 124, 3, 'jelajah KTAS');
});

const climbAt = (altitudeFt: number, speedKt: number) => {
  const sim = fly({ altitudeM: altitudeFt * FT, speedKt: speedKt * 1.1 });
  sim.controls.throttle = 1;
  const memory = run(sim, 40, { speedKt });
  const start = sim.derived.altitudeFt;
  run(sim, 20, { speedKt }, memory);
  return (sim.derived.altitudeFt - start) * 3;
};
test('Laju tanjak di permukaan laut: 730 kaki/menit', () => near(climbAt(100, 74), 730, 50, 'tanjak'));
test('Tanjak tersisa di 14.000 kaki: sekitar 100 kaki/menit', () => near(climbAt(13900, 71), 100, 90, 'tanjak 14.000 kaki'));

test('RPM diam gas penuh: 2.300–2.400', () => {
  const sim = fly();
  sim.controls.throttle = 1;
  run(sim, 6);
  near(sim.state.engine.rpm, 2350, 50, 'RPM diam');
});

test('Lepas landas: 960 kaki lari darat, 1.630 kaki melewati 50 kaki', () => {
  const sim = fly();
  sim.controls.flapDetent = 1;
  run(sim, 4);
  sim.controls.throttle = 1;
  run(sim, 3);
  sim.controls.switches.parkingBrake = false;
  const start = sim.state.position.x;
  let roll = 0, memory: PilotMemory = {};
  for (let t = 0; t < 60 && sim.derived.heightFt < 54; t += DT) {
    const speed = sim.state.instruments.airspeedKt;
    if (sim.state.onGround) {
      sim.controls.stick.yaw = clamp(-sim.derived.euler.yaw * 6 - sim.state.rates.z * 3, -1, 1);
      sim.controls.stick.pitch = speed > 41 ? clamp((9 * DEG - sim.derived.euler.pitch) * 4 + 0.1, 0, 1) : 0.1;
      roll = (sim.state.position.x - start) / FT;
    } else {
      memory.lift ??= speed;
      memory.pull ??= sim.controls.stick.pitch * 0.4;
      pilot(sim, { speedKt: 62 }, memory);
    }
    sim.step(DT);
  }
  console.log(`  lepas landas pada ${memory.lift?.toFixed(0)} KIAS`);
  near(roll, 960, 96, 'lari darat (kaki)');
  near((sim.state.position.x - start) / FT, 1630, 163, 'melewati 50 kaki');
});

test('Lari mendarat setelah menyentuh: 575 kaki', () => {
  const sim = fly({ altitudeM: 1.6, speedKt: 47 });
  sim.controls.flapDetent = 3; sim.state.surfaces.flaps = 30;
  run(sim, 1.5);
  const start = sim.state.position.x;
  sim.controls.brakeLeft = sim.controls.brakeRight = 0.75;
  for (let t = 0; t < 40 && sim.derived.groundSpeedKt > 1; t += DT) {
    sim.controls.stick.yaw = clamp(-sim.derived.euler.yaw * 5 - sim.state.rates.z * 2, -1, 1);
    sim.controls.stick.pitch = 0.5;
    sim.step(DT);
  }
  near((sim.state.position.x - start) / FT, 575, 120, 'lari mendarat (kaki)');
});

test('Belokan standar pada 100 KTAS: 3° per detik di kemiringan 15°', () => {
  const sim = fly({ altitudeM: 600, speedKt: 100 });
  sim.controls.throttle = 0.62;
  run(sim, 25, { climbFpm: 0, bankDeg: 15.4 });
  near(sim.state.instruments.turnRateDeg, 3 * (100 / sim.derived.trueAirspeedKt), 0.25, 'laju belok');
});

test('Phugoid pada 100 KTAS: sekitar 27 detik dan mereda', () => {
  const sim = fly({ altitudeM: 900, speedKt: 100 });
  sim.controls.throttle = 0.7;
  const memory = run(sim, 60, { climbFpm: 0 });
  const held = sim.controls.stick.pitch;
  const trimmed = sim.derived.trueAirspeedKt;
  for (let i = 0; i < 2 / DT; i++) { pilot(sim, { climbFpm: 0 }, memory); sim.controls.stick.pitch = held + 0.05; sim.step(DT); }
  const crossings = [], peaks = [];
  let previous = 0, peak = 0;
  for (let t = 0; t < 110; t += DT) {
    pilot(sim, { climbFpm: 0 }, memory); sim.controls.stick.pitch = held; sim.step(DT);
    const climb = sim.derived.climbFpm;
    if (previous < 0 && climb >= 0) crossings.push(t);
    if (Math.sign(previous) !== Math.sign(climb)) { peaks.push(peak); peak = 0; }
    peak = Math.max(peak, Math.abs(climb)); previous = climb;
  }
  console.log(`  ${trimmed.toFixed(0)} KTAS, puncak ${peaks.map(Math.round)}`);
  const period = (crossings.at(-1)! - crossings[0]) / (crossings.length - 1);
  // Rumus Lanchester (π√2·V/g) dikoreksi redaman pitch: 1,19 kali lebih panjang untuk pesawat ini.
  near(period, 23.3 * 1.19 * (trimmed / 100), 5, 'periode phugoid (detik)');
  assert.ok(peaks[4] < peaks[1], `osilasi harus mereda: ${peaks.map(Math.round)}`);
});

test('Spin: masuk dengan rudder penuh, berhenti dengan prosedur POH', () => {
  const sim = fly({ altitudeM: 2400, speedKt: 62, payloadKg: { front: 150, rear: 0 }, fuelGallons: 30 });
  const { stick } = sim.controls;
  for (let i = 0; i < 14 / DT; i++) { stick.pitch = Math.min(i * DT * 0.3, 1); stick.yaw = i * DT > 3 ? 1 : 0; stick.roll = 0; sim.step(DT); }
  const spinRate = Math.abs(sim.state.rates.z) / DEG, stalled = sim.state.stalled;
  console.log(`  laju putar ${spinRate.toFixed(0)}°/dtk, stall ${(stalled * 100).toFixed(0)}%, α ${(sim.state.alpha / DEG).toFixed(0)}°`);
  assert.ok(spinRate > 40 && stalled > 0.2, 'pesawat harus berputar dalam keadaan stall');
  let turned = 0, seconds = 0;
  while (Math.abs(sim.state.rates.z) > 15 * DEG && seconds < 15) {
    stick.yaw = -1; stick.roll = 0; stick.pitch = seconds > 0.4 ? -0.6 : 1;
    sim.step(DT); turned += (Math.hypot(sim.state.rates.x, sim.state.rates.z) / DEG) * DT; seconds += DT;
  }
  near(turned / 360, 1, 1, 'putaran sampai berhenti');
});

test('Pesawat yang sudah di-trim terbang lurus tanpa dipegang selama 60 detik', () => {
  const sim = fly({ altitudeM: 900, speedKt: 100 });
  sim.controls.throttle = 0.62;
  run(sim, 90, { climbFpm: 0 });
  const held = { ...sim.controls.stick }, altitude = sim.derived.altitudeFt;
  sim.controls.trim = (held.pitch * WALET_180.surfaces.elevatorUp) / WALET_180.surfaces.trimRange;
  sim.controls.stick.pitch = 0;
  for (let i = 0; i < 60 / DT; i++) sim.step(DT);
  near(sim.derived.altitudeFt - altitude, 0, 100, 'perubahan ketinggian (kaki)');
  assert.ok(Math.abs(sim.derived.euler.roll) < 25 * DEG);
});

test('Parkir diam dengan rem tangan', () => {
  const sim = fly();
  run(sim, 20);
  near(sim.derived.groundSpeedKt, 0, 0.2, 'laju saat parkir');
  assert.equal(sim.state.crashed, null);
});
