/**
 * Instrumen membaca sensor, bukan keadaan pesawat yang sebenarnya.
 * Pitot tersumbat, statis tersumbat, dan vakum hilang menghasilkan penunjukan yang salah.
 */
import { approach, clamp, lookup, wrap180, wrap360 } from '../core/math.js';
import { DEG, FPM, FT, KT } from '../core/units.js';
import { RHO0, indicatedAltitude } from './atmosphere.js';

export const createInstrumentState = (headingDeg) => ({
  airspeedKt: 0, altitudeFt: 0, verticalSpeedFpm: 0, pitchDeg: 0, rollDeg: 0, headingDeg, compassDeg: headingDeg,
  turnRateDeg: 0, slip: 0, gLoad: 1, vacuum: 0, altimeterHpa: 1013,
  gyroSpin: 1, gyroDrift: 0, pitotPressure: NaN, staticPressure: NaN, lastAltitudeFt: NaN, isStallWarning: false,
});

/**
 * @param {ReturnType<typeof createInstrumentState>} inst
 * @param {object} truth {air, qbar, euler, rates, acceleration, alpha, stallMargin, rpm}
 * @param {object} systems {hasPower, pitotBlocked, staticBlocked, alternateStatic, vacuumFailed, handbookCalibration}
 */
export function stepInstruments(inst, truth, systems, dt) {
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
  inst.gyroSpin = approach(inst.gyroSpin, inst.vacuum > 3 ? 1 : 0, inst.vacuum > 3 ? 12 : 100, dt);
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
export const alignHeading = (inst) => { inst.gyroDrift = 0; };
export const feetPerMinute = (metersPerSecond) => metersPerSecond / FPM;
