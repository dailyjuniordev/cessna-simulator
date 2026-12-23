/**
 * Trim otomatis untuk mode Standar. Setelah stik naik-turun dilepas, ayunan naik-turun diredam; begitu kecepatan tenang,
 * kecepatan itu dikunci. Koreksi cepat langsung ke elevator, sedangkan jarum trim bergeser pelan ke titik yang menahannya.
 */
import { clamp } from '../core/math.ts';

/** Jeda paling singkat sebelum kecepatan dikunci setelah stik dilepas dan setelah trim disetel sendiri (detik). */
const SETTLE_SECONDS = 1, SETTLE_AFTER_TRIM = 6;
/** Percepatan yang dianggap tenang, dan di atas batas lain yang dianggap jarum kecepatan masih bergerak dari nol (knot/detik). */
const SETTLED_ACCEL = 1, IMPLAUSIBLE_ACCEL = 15;
/** Koreksi per knot selisih, per knot·detik selisih yang terkumpul, dan per knot/detik percepatan (meredam phugoid), dalam satuan trim. */
const SPEED_GAIN = 0.02, DRIFT_GAIN = 0.002, ACCEL_GAIN = 0.08, MAX_CORRECTION = 0.35;
/** Seberapa cepat jarum trim mengambil alih koreksi (per detik), dan lajunya paling cepat. */
const HANDOVER = 0.25, MAX_RATE = 0.06;

export const createAutoTrimState = () => ({
  /** Kecepatan yang ditahan (knot), null saat belum dikunci. */ targetKt: null as number | null,
  settle: 0,
  /** Jeda yang berlaku sekarang (detik). */ settleNeeded: SETTLE_SECONDS,
  /** Koreksi cepat ke elevator, dalam satuan trim. */ correction: 0,
  /** Selisih kecepatan yang dijumlahkan (knot·detik), supaya kecepatan kembali tepat ke yang dikunci. */ integral: 0,
  /** Trim saat stik dilepas; perintah elevator dihitung dari sini. */ reference: 0,
  /** Kecepatan yang sudah dihaluskan dan laju perubahannya (knot/detik). */ smoothKt: null as number | null,
  accelKt: 0,
  /** Trim terakhir yang ditulis di sini; selisih berarti pemain menyetel trim sendiri. */ lastTrim: null as number | null,
});

export type AutoTrimState = ReturnType<typeof createAutoTrimState>;

/** `isOff`: di darat atau autopilot sedang memegang kemudi. */
export interface AutoTrimInput { stickPitch: number; airspeedKt: number; isOff: boolean; trim: number }

/** Mengembalikan trim baru; koreksi cepat ada di `state.correction`. */
export function stepAutoTrim(state: AutoTrimState, { stickPitch, airspeedKt, isOff, trim }: AutoTrimInput, dt: number) {
  const previous = state.smoothKt ?? airspeedKt, blend = Math.min(dt * 4, 1);
  state.smoothKt = previous + (airspeedKt - previous) * blend;
  state.accelKt += ((state.smoothKt - previous) / dt - state.accelKt) * blend;
  const isPilotTrimming = state.lastTrim !== null && Math.abs(trim - state.lastTrim) > 1e-6;
  if (isOff || airspeedKt < 45 || Math.abs(stickPitch) > 0.04 || isPilotTrimming || Math.abs(state.accelKt) > IMPLAUSIBLE_ACCEL) {
    if (state.targetKt !== null || state.settle > 0 || isPilotTrimming) state.settleNeeded = isPilotTrimming ? SETTLE_AFTER_TRIM : SETTLE_SECONDS;
    state.targetKt = null; state.settle = 0; state.correction = 0; state.integral = 0; state.reference = trim; state.lastTrim = trim;
    return trim;
  }
  state.settle += dt;
  if (state.targetKt === null && state.settle >= state.settleNeeded && Math.abs(state.accelKt) < SETTLED_ACCEL) state.targetKt = state.smoothKt;
  const error = state.targetKt === null ? 0 : state.smoothKt - state.targetKt;
  state.integral = clamp(state.integral + error * dt, -200, 200);
  const command = clamp(state.reference + clamp(error * SPEED_GAIN + state.integral * DRIFT_GAIN + state.accelKt * ACCEL_GAIN, -MAX_CORRECTION, MAX_CORRECTION), -1, 1);
  // Jarum trim mengambil alih perintah pelan-pelan; koreksi cepat menutup sisanya.
  const next = trim + clamp((command - trim) * HANDOVER * dt, -MAX_RATE * dt, MAX_RATE * dt);
  state.correction = command - next;
  state.lastTrim = next;
  return next;
}
