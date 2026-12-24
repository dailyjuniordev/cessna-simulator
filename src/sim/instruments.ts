/**
 * Instrumen membaca sensor, bukan keadaan pesawat yang sebenarnya.
 * Pitot tersumbat, statis tersumbat, dan vakum hilang menghasilkan penunjukan yang salah.
 */
import { approach, clamp, lookup, wrap180, wrap360 } from '../core/math.ts';
import { DEG, FT, KT } from '../core/units.ts';
import { RHO0, indicatedAltitude } from './atmosphere.ts';
import type { AircraftConfig } from '../config/aircraft.ts';
import type { Euler, Vec3 } from '../core/math.ts';
import type { Air } from './atmosphere.ts';

/** Keadaan sebenarnya yang dirasakan sensor. */
/** Vakum terendah (inHg) yang masih memutar giro dengan penuh. */
const GYRO_MIN_VACUUM = 2;
export interface SensorTruth { air: Air; qbar: number; euler: Euler; rates: Vec3; acceleration: Vec3; rpm: number; stallMargin: number }
export interface InstrumentSystems {
  hasPower: boolean;
  pitotBlocked: boolean;
  staticBlocked: boolean;
  alternateStatic: boolean;
  vacuumFailed: boolean;
  airspeedCalibration: AircraftConfig['airspeedCalibration'];
}

export const createInstrumentState = (headingDeg: number) => ({
  airspeedKt: 0, altitudeFt: 0, verticalSpeedFpm: 0, pitchDeg: 0, rollDeg: 0, headingDeg, compassDeg: headingDeg,
  turnRateDeg: 0, slip: 0, gLoad: 1, vacuum: 0, altimeterHpa: 1013,
  gyroSpin: 1, gyroDrift: 0, pitotPressure: NaN, staticPressure: NaN, lastAltitudeFt: NaN, isStallWarning: false,
});

export type InstrumentState = ReturnType<typeof createInstrumentState>;

export function stepInstruments(inst: InstrumentState, truth: SensorTruth, systems: InstrumentSystems, dt: number) {
  // --- Pitot-statis ---
  const isStaticOpen = !systems.staticBlocked || systems.alternateStatic;
  if (Number.isNaN(inst.staticPressure) || isStaticOpen) inst.staticPressure = truth.air.pressure;
  if (Number.isNaN(inst.pitotPressure) || !systems.pitotBlocked) inst.pitotPressure = truth.air.pressure + truth.qbar;
  const impact = Math.max(inst.pitotPressure - inst.staticPressure, 0);
  const calibrated = Math.sqrt((2 * impact) / RHO0) / KT;
  inst.airspeedKt = approach(inst.airspeedKt, lookup(systems.airspeedCalibration, calibrated), 0.25, dt);

  const altitudeFt = indicatedAltitude(inst.staticPressure, inst.altimeterHpa) / FT;
  if (Number.isNaN(inst.lastAltitudeFt)) inst.lastAltitudeFt = altitudeFt;
  const rawRate = (altitudeFt - inst.lastAltitudeFt) / dt * 60;
  inst.lastAltitudeFt = altitudeFt;
  inst.altitudeFt = altitudeFt;
  inst.verticalSpeedFpm = approach(inst.verticalSpeedFpm, clamp(rawRate, -4000, 4000), 1.6, dt);

  // --- Vakum dan giro ---
  inst.vacuum = approach(inst.vacuum, systems.vacuumFailed ? 0 : clamp(truth.rpm / 260, 0, 5.1), 1, dt);
  // Giro tetap berputar pada vakum putaran langsam; baru melambat bila vakum hampir habis.
  const isSpinning = inst.vacuum > GYRO_MIN_VACUUM;
  inst.gyroSpin = approach(inst.gyroSpin, isSpinning ? 1 : 0, isSpinning ? 12 : 100, dt);
  const sag = 1 - inst.gyroSpin;
  inst.rollDeg = truth.euler.roll / DEG * (1 - sag * 0.4) + sag * 38;
  inst.pitchDeg = truth.euler.pitch / DEG * (1 - sag * 0.4) - sag * 14;
  const trueHeading = wrap360(truth.euler.yaw / DEG);
  inst.gyroDrift += (0.0011 + sag * 0.9) * dt;
  inst.headingDeg = wrap360(trueHeading + inst.gyroDrift);

  // --- Kompas magnetik: salah saat berbelok dan berakselerasi (belahan bumi selatan) ---
  const turnError = 12 * Math.sin(truth.euler.roll) * Math.cos(truth.euler.yaw);
  const accelError = -1.6 * truth.acceleration.x * Math.sin(truth.euler.yaw);
  const compassTarget = wrap360(trueHeading + turnError + clamp(accelError, -8, 8));
  inst.compassDeg = wrap360(inst.compassDeg + wrap180(compassTarget - inst.compassDeg) * (1 - Math.exp(-dt / 0.8)));

  // --- Giro listrik dan bola selip ---
  const turnRate = systems.hasPower ? (truth.rates.z * Math.cos(truth.euler.roll) + truth.rates.y * Math.sin(truth.euler.roll)) / DEG : 0;
  inst.turnRateDeg = approach(inst.turnRateDeg, turnRate, 0.35, dt);
  inst.gLoad = approach(inst.gLoad, -truth.acceleration.z / 9.80665, 0.12, dt);
  const ball = Math.atan2(truth.acceleration.y, Math.max(-truth.acceleration.z, 1)) / DEG;
  inst.slip = approach(inst.slip, clamp(-ball / 9, -1, 1), 0.3, dt);

  inst.isStallWarning = truth.stallMargin < 0.085 && truth.qbar > 180;
}

/** Penyetelan ulang indikator arah terhadap kompas. */
export const alignHeading = (inst: InstrumentState) => { inst.gyroDrift = 0; };
