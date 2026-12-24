/** Mesin injeksi 4 silinder dan propeller bilah tetap. RPM lahir dari keseimbangan torsi. */
import { approach, clamp, lookup } from '../core/math.ts';
import { HP, LB } from '../core/units.ts';
import type { AircraftConfig } from '../config/aircraft.ts';
import type { Air } from './atmosphere.ts';

const RPM = 60 / (2 * Math.PI);
/**
 * Mesin dingin butuh bahan bakar di silinder: pompa bantu menyala `seconds` detik dengan campuran kaya.
 * Mesin mau hidup selama isinya masih `needed` detik; bahan bakar menguap `evaporatePerSecond` detik tiap detik.
 * Lebih dari `flooded` detik membuat mesin kebanjiran. Starter dengan gas penuh dan campuran idle cut-off
 * membuang `clearPerSecond` detik tiap detik.
 */
export const PRIME = { seconds: 3, needed: 1.5, flooded: 8, evaporatePerSecond: 1 / 40, clearPerSecond: 1.2, warmOilF: 120 };

/** Kebanjiran bahan bakar hanya terjadi bila priming tidak otomatis. */
/** Mesin yang baru berhenti dan masih berputar hidup lagi begitu ada percikan, selama sekian detik. */
export const RESTART_SECONDS = 2.5;

/** Bagian tenaga terbaik yang dihasilkan campuran sekarang (0–1). */
export const mixturePower = (engine: { mixtureRatio: number }) => lookup(MIXTURE_POWER, engine.mixtureRatio);
/** Campuran sudah diatur untuk tenaga terbaik: hampir puncak dan tidak di sisi miskin. */
export const isMixtureForPower = (engine: { mixtureRatio: number }) => engine.mixtureRatio >= 1 && mixturePower(engine) >= 0.98;

export const isFlooded = (engine: { prime: number }, autoPrime: boolean) => !autoPrime && engine.prime > PRIME.flooded;
/**
 * Rasio bahan bakar–udara (1 = puncak EGT) terhadap tenaga.
 * Kaya penuh di 3.000 kaki (rasio 1,42) hilang sekitar 2%, di 7.500 kaki (1,63) sekitar 5–6%: dikurangi sampai RPM tertinggi menambah sekitar 50–100 RPM, seperti C172.
 */
const MIXTURE_POWER = [[0.62, 0], [0.72, 0.55], [0.85, 0.85], [1, 0.965], [1.12, 1], [1.3, 0.995], [1.45, 0.98], [1.65, 0.94], [1.9, 0.86], [2.3, 0.6]];

export const createEngineState = (running: boolean) => ({
  rpm: running ? 750 : 0, running, horsepower: 0, fuelFlowGph: 0, thrust: 0, torque: 0,
  egtF: running ? 1100 : 85, oilTempF: running ? 160 : 85, oilPressure: running ? 60 : 0, crankTime: 0, wear: 0,
  /** Detik pompa bantu mengisi silinder sebelum start. */
  prime: 0,
  /** Detik sejak mesin berhenti. */
  stoppedFor: running ? 0 : 1e9,
  /** Rasio bahan bakar–udara terhadap puncak EGT (1 = puncak). */
  mixtureRatio: 1.15,
});

export type EngineState = ReturnType<typeof createEngineState>;

export interface EngineInput {
  throttle: number;
  mixture: number;
  magnetos: number;
  starter: boolean;
  hasFuel: boolean;
  hasStarterPower: boolean;
  failed: boolean;
  autoMixture: boolean;
  /** Pompa bantu menyala dan mendapat listrik. */
  fuelPump: boolean;
  autoPrime: boolean;
}

/** @param axialSpeed kecepatan udara searah propeller (m/s) */
export function stepPowerplant(config: AircraftConfig, engine: EngineState, input: EngineInput, air: Air, axialSpeed: number, dt: number) {
  const spec = config.engine;
  const ratio = input.autoMixture && input.mixture > 0.1 ? 1.15 : (1.3 * input.mixture) / air.sigma;
  engine.mixtureRatio = ratio;
  const canFire = input.magnetos > 0 && input.hasFuel && !input.failed && ratio > 0.62;

  // Starter memutar mesin; mesin menyala setelah berputar sebentar dengan bahan bakar dan percikan.
  const cranking = input.starter && input.hasStarterPower && engine.rpm < 500;
  engine.crankTime = cranking ? engine.crankTime + dt : 0;
  const isClearing = cranking && input.throttle > 0.8 && input.mixture < 0.1;
  if (engine.running) engine.prime = 0;
  else if (input.fuelPump && input.hasFuel && input.mixture > 0.5) engine.prime += dt;
  else engine.prime = Math.max(engine.prime - dt * (isClearing ? PRIME.clearPerSecond : PRIME.evaporatePerSecond), 0);
  const isStillTurning = engine.stoppedFor < RESTART_SECONDS && engine.rpm > 280;
  const isPrimed = !isFlooded(engine, input.autoPrime)
    && (input.autoPrime || engine.prime >= PRIME.needed || engine.oilTempF > PRIME.warmOilF || engine.rpm > 450 || isStillTurning);
  if (!engine.running && canFire && isPrimed && (engine.crankTime > 0.9 || engine.rpm > 450 || isStillTurning)) engine.running = true;
  if (engine.running && (!canFire || engine.rpm < 280)) engine.running = engine.crankTime > 0.9 && canFire;
  engine.stoppedFor = engine.running ? 0 : engine.stoppedFor + dt;

  const map = spec.idleMap + (1 - spec.idleMap) * Math.pow(clamp(input.throttle, 0, 1), 1.15);
  // Torsi terindikasi sebanding dengan kerapatan udara; setelah dikurangi gesekan, tenaga di poros
  // mengikuti hubungan Gagg–Farrar (1,132σ − 0,132).
  const shape = 1 - 0.1 * ((engine.rpm - 2300) / 1700) ** 2;
  const magnetoFactor = input.magnetos === 3 ? 1 : input.magnetos === 1 ? spec.singleMagneto.right : spec.singleMagneto.left;
  const mixtureFactor = lookup(MIXTURE_POWER, ratio);
  const indicated = engine.running ? spec.peakTorque * shape * map * air.sigma * mixtureFactor * magnetoFactor * (1 - engine.wear) : 0;
  const friction = engine.rpm > 1 ? spec.frictionBase + spec.frictionPerRpm * engine.rpm : 0;
  const starterTorque = cranking ? 190 * (1 - engine.rpm / 500) : 0;

  const { diameter: d } = config.propeller;
  const n = Math.max(engine.rpm / 60, 0.8);
  const advance = clamp(axialSpeed / (n * d), 0, 2);
  engine.thrust = lookup(config.propeller.CT, advance) * air.density * n * n * d ** 4;
  engine.torque = (lookup(config.propeller.CP, advance) * air.density * n * n * d ** 5) / (2 * Math.PI);

  const shaft = indicated - friction;
  const omega = engine.rpm / RPM + ((shaft + starterTorque - engine.torque) / spec.rotatingInertia) * dt;
  engine.rpm = Math.max(omega * RPM, 0);
  engine.horsepower = Math.max((shaft * engine.rpm) / RPM / HP, 0);
  engine.fuelFlowGph = engine.running ? ((engine.horsepower + 9) * spec.fuelLbPerHpHour * Math.max(ratio, 0.8)) / 1.15 / 6 : 0;

  // Suhu dan tekanan untuk instrumen.
  const ambientF = (air.temperature - 273.15) * 1.8 + 32;
  const heat = engine.horsepower / spec.maxHp;
  const cooling = clamp(axialSpeed / 45, 0.25, 1.4);
  approachInto(engine, 'egtF', engine.running ? 1050 + 420 * Math.sqrt(heat) - 700 * Math.abs(ratio - 1) ** 1.5 : ambientF, 4, dt);
  approachInto(engine, 'oilTempF', engine.running ? ambientF + 60 + (heat * 62) / Math.sqrt(cooling) : ambientF, engine.running ? 160 : 900, dt);
  approachInto(engine, 'oilPressure', engine.running ? clamp(35 + engine.rpm / 65 - (engine.oilTempF - 180) * 0.1, 10, 95) : 0, 1.2, dt);
  if (engine.rpm > spec.maxRpm * 1.06 || engine.oilTempF > 245) engine.wear = Math.min(engine.wear + dt * 0.002, 0.6);
}

type NumericField = { [K in keyof EngineState]: EngineState[K] extends number ? K : never }[keyof EngineState];
const approachInto = (target: EngineState, key: NumericField, value: number, tau: number, dt: number) => { target[key] = approach(target[key], value, tau, dt); };

/** Massa bahan bakar yang dipakai dalam satu langkah (galon). */
export const fuelBurned = (engine: EngineState, dt: number) => (engine.fuelFlowGph * dt) / 3600;
export const gallonsToKg = (gallons: number) => gallons * 6 * LB;
