/**
 * Bantuan pilot. Fisika tidak berubah antar tingkat realisme; hanya cara input diterjemahkan.
 * Santai: stik memutar sayap dan hidung, lalu sikapnya ditahan saat stik dilepas. Standar: kemudi langsung dengan rudder otomatis.
 */
import { clamp } from '../core/math.ts';
import { DEG } from '../core/units.ts';
import type { Assists } from '../config/assists.ts';
import type { Euler, Vec3 } from '../core/math.ts';

export interface Stick { pitch: number; roll: number; yaw: number }
export interface AssistFlight {
  euler: Euler;
  rates: Vec3;
  beta: number;
  groundSpeed: number;
  airspeedKt: number;
  onGround: boolean;
  assists: Assists;
  stallMargin: number;
  /** Tarikan stik yang sedang ditahan autopilot, null saat autopilot mati. */
  autopilotPull: number | null;
}

/** Mode Santai: kekuatan aileron saat stik ditekan, perkiraan sisa putaran saat dilepas, batas miring, dan miring kecil yang didatarkan sendiri. */
const ROLL_AUTHORITY = 0.6, BANK_LEAD_SECONDS = 0.12, MAX_BANK = 40 * DEG, LEVEL_BELOW = 5 * DEG, LEVEL_RATE = 4 * DEG;
/** Mode Santai: kekuatan elevator saat stik ditekan, perkiraan sisa gerak hidung saat dilepas, dan batas sudut hidung. */
const PITCH_AUTHORITY = 0.3, PITCH_LEAD_SECONDS = 0.15, MAX_NOSE_UP = 17 * DEG, MAX_NOSE_DOWN = 18 * DEG;

export const createAssistState = () => ({
  pitchHold: 0, bankHold: 0, trimIntegral: 0, rudderIntegral: 0,
  /** Seberapa penuh rudder otomatis bekerja (0–1); turun ke 0 saat pemain menekan rudder, lalu pulih pelan. */ rudderBlend: 1,
  /** Arah yang ditahan di darat dan di udara (radian). */ groundHeading: null as number | null,
  airHeading: null as number | null,
});

export type AssistState = ReturnType<typeof createAssistState>;

/** Terjemahkan stik pemain menjadi perintah kemudi sesuai tingkat realisme. */
export function applyAssists(state: AssistState, stick: Stick, flight: AssistFlight, dt: number): Stick {
  const { assists, euler, rates } = flight;
  let { pitch, roll, yaw } = stick;

  if (assists.attitudeHold && flight.autopilotPull === null && !flight.onGround && flight.airspeedKt > 35) {
    // Selama stik ditekan sayap diputar langsung; saat dilepas sudut miringnya ditahan. Miring kecil didatarkan pelan supaya terbang lurus mudah.
    const isRolling = Math.abs(stick.roll) > 0.04, isPastLimit = Math.abs(euler.roll) > MAX_BANK && Math.sign(stick.roll) === Math.sign(euler.roll);
    if (isRolling) state.bankHold = clamp(euler.roll + rates.x * BANK_LEAD_SECONDS, -MAX_BANK, MAX_BANK);
    else if (Math.abs(state.bankHold) < LEVEL_BELOW) state.bankHold -= clamp(state.bankHold, -LEVEL_RATE * dt, LEVEL_RATE * dt);
    const bankGoal = state.bankHold + holdAirHeading(state, stick, flight);
    roll = isRolling && !isPastLimit ? stick.roll * ROLL_AUTHORITY - rates.x * 0.2 : clamp((bankGoal - euler.roll) * 1.7 - rates.x * 0.75, -1, 1);
    // Hidung digerakkan langsung selama stik ditekan (di atas elevator penahan), lalu sudutnya ditahan saat dilepas.
    const limited = flight.stallMargin < 0.09 ? Math.min(stick.pitch, -0.25) : stick.pitch;
    const isPitching = Math.abs(limited) > 0.04;
    const isPitchPastLimit = (limited > 0 && euler.pitch > MAX_NOSE_UP) || (limited < 0 && euler.pitch < -MAX_NOSE_DOWN);
    const turnPull = Math.abs(euler.roll) * 0.05;
    if (isPitching && !isPitchPastLimit) {
      state.pitchHold = clamp(euler.pitch + rates.y * PITCH_LEAD_SECONDS, -MAX_NOSE_DOWN, MAX_NOSE_UP);
      pitch = clamp(state.trimIntegral + limited * PITCH_AUTHORITY - rates.y * 0.4 + turnPull, -1, 1);
    } else {
      // Hidung diturunkan perlahan bila pesawat terlalu lambat dan pemain tidak sedang menarik.
      const easing = flight.airspeedKt < 66 && stick.pitch < 0.1 && state.pitchHold > -3 * DEG ? -1.8 * DEG * dt : 0;
      state.pitchHold = clamp(state.pitchHold + easing, -MAX_NOSE_DOWN, MAX_NOSE_UP);
      const error = state.pitchHold - euler.pitch;
      state.trimIntegral = clamp(state.trimIntegral + error * 1.1 * dt, -0.7, 0.7);
      pitch = clamp(error * 2.6 + state.trimIntegral - rates.y * 1.1 + turnPull, -1, 1);
    }
  } else {
    state.pitchHold = euler.pitch;
    state.bankHold = clamp(euler.roll, -MAX_BANK, MAX_BANK);
    state.trimIntegral = flight.autopilotPull ?? 0;
    state.airHeading = null;
  }

  if (assists.autoRudder > 0) {
    state.rudderIntegral = flight.onGround ? 0 : clamp(state.rudderIntegral + flight.beta * 5 * dt, -0.6, 0.6);
    // Di udara, rudder otomatis mengalah selama pemain sendiri menekan rudder.
    const isPilotYawing = !flight.onGround && Math.abs(stick.yaw) > 0.05;
    if (isPilotYawing) state.rudderIntegral = 0;
    state.rudderBlend = isPilotYawing ? 0 : Math.min(state.rudderBlend + dt, 1);
    const coordination = flight.onGround ? holdGroundHeading(state, stick, flight) : (flight.beta * 8 + state.rudderIntegral - rates.z * 0.35 * Math.cos(euler.roll)) * state.rudderBlend;
    yaw = clamp(stick.yaw + coordination * assists.autoRudder, -1, 1);
  }
  if (!flight.onGround || Math.abs(stick.yaw) > 0.05 || Math.abs(flight.groundSpeed) < 1) state.groundHeading = null;
  return { pitch, roll, yaw };
}

/** Di darat, pedal menahan arah terakhir selama pemain tidak menyentuh rudder. */
function holdGroundHeading(state: AssistState, stick: Stick, { euler, rates }: AssistFlight) {
  if (Math.abs(stick.yaw) > 0.05) return 0;
  state.groundHeading ??= euler.yaw;
  return clamp(angleBetween(euler.yaw, state.groundHeading) * 9 - rates.z * 2.6, -1, 1);
}

/** Mode Santai: sayap datar, stik dan rudder dilepas berarti arah ditahan. */
function holdAirHeading(state: AssistState, stick: Stick, { euler }: AssistFlight) {
  if (Math.abs(stick.roll) > 0.04 || Math.abs(stick.yaw) > 0.05 || Math.abs(euler.roll) > 5 * DEG) { state.airHeading = null; return 0; }
  state.airHeading ??= euler.yaw;
  return clamp(angleBetween(euler.yaw, state.airHeading) * 1.4, -4 * DEG, 4 * DEG);
}

const angleBetween = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
