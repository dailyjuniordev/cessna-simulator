/** Autopilot dua sumbu. Tidak mengatur gas: laju naik yang terlalu besar tetap bisa membuat stall. */
import { clamp, wrap180 } from '../core/math.ts';
import { DEG } from '../core/units.ts';
import type { InstrumentState } from './instruments.ts';

export const createAutopilotState = () => ({
  engaged: false, lateral: 'HDG' as 'HDG' | 'NAV' | 'ROL', vertical: 'ALT' as 'ALT' | 'VS', headingBug: 0, targetAltitudeFt: 2000,
  /** Arah sudah dipilih pemain atau diisi saat autopilot pertama kali menyala. */ hasHeadingBug: false,
  /** Ketinggian target sudah dipilih pemain atau diisi saat autopilot pertama kali menyala. */ hasTargetAltitude: false,
  targetFpm: 500, elevator: 0, integral: 0,
  /** Lama pemain melawan autopilot dengan stik (detik). */ overrideSeconds: 0,
});

export type AutopilotState = ReturnType<typeof createAutopilotState>;

/** Simpangan stik yang dianggap melawan autopilot, dan lamanya (detik) sampai autopilot lepas. Batas naik-turun lebih kecil karena stik sudah dikecilkan saat cepat. */
const OVERRIDE = { pitch: 0.12, roll: 0.25, seconds: 0.25 };

/** Apakah pemain cukup lama menggerakkan stik sehingga autopilot harus lepas. */
export function isOverridden(ap: AutopilotState, stick: { pitch: number; roll: number }, dt: number) {
  const isMoving = Math.abs(stick.pitch) > OVERRIDE.pitch || Math.abs(stick.roll) > OVERRIDE.roll;
  ap.overrideSeconds = isMoving ? ap.overrideSeconds + dt : 0;
  return ap.overrideSeconds > OVERRIDE.seconds;
}

/** Seberapa cepat autopilot memindahkan tarikannya ke trim (per detik), dan laju trim paling cepat. */
const TRIM_HANDOVER = 0.25, TRIM_MAX_RATE = 0.05;

/**
 * Pindahkan tarikan autopilot ke trim sedikit demi sedikit, supaya kemudi sudah ringan saat autopilot dilepas.
 * @param stickPerTrim tarikan stik yang setara dengan satu satuan trim
 * @returns trim baru
 */
export function trimForAutopilot(ap: AutopilotState, trim: number, stickPerTrim: number, dt: number) {
  const next = clamp(trim + clamp((ap.integral / stickPerTrim) * TRIM_HANDOVER, -TRIM_MAX_RATE, TRIM_MAX_RATE) * dt, -1, 1);
  ap.integral -= (next - trim) * stickPerTrim;
  return next;
}

/**
 * Nyalakan autopilot pada keadaan terbang saat ini.
 * @param elevator tarikan stik yang sedang menahan pesawat, di luar trim
 */
export function engageAutopilot(ap: AutopilotState, inst: InstrumentState, elevator: number) {
  ap.engaged = true;
  ap.integral = elevator;
  ap.overrideSeconds = 0;
}

/**
 * Perintah kemudi −1…1 dari autopilot.
 * @param rates laju roll dan pitch (rad/s)
 * @param desiredTrackDeg arah menuju titik navigasi, sudah dikoreksi angin
 */
export function stepAutopilot(ap: AutopilotState, inst: InstrumentState, rates: { x: number; y: number }, desiredTrackDeg: number | null, dt: number): { roll: number; pitch: number } {
  const headingGoal = ap.lateral === 'NAV' && desiredTrackDeg !== null ? desiredTrackDeg : ap.headingBug;
  const bankGoal = ap.lateral === 'ROL' ? 0 : clamp(wrap180(headingGoal - inst.headingDeg) * 1.2, -22, 22);
  const roll = clamp((bankGoal - inst.rollDeg) * 0.028 - (rates.x / DEG) * 0.022, -0.6, 0.6);

  const altitudeError = ap.targetAltitudeFt - inst.altitudeFt;
  let climbGoal = clamp(altitudeError * 5, -600, 600);
  if (ap.vertical === 'VS') {
    climbGoal = ap.targetFpm;
    if (Math.abs(altitudeError) < 150 && Math.sign(altitudeError) === Math.sign(ap.targetFpm)) ap.vertical = 'ALT';
  }
  const pitchGoal = clamp((climbGoal - inst.verticalSpeedFpm) * 0.006, -7, 7);
  const error = pitchGoal - (rates.y / DEG) * 1.6;
  ap.integral = clamp(ap.integral + error * 0.016 * dt, -0.8, 0.8);
  return { roll, pitch: clamp(ap.integral + error * 0.02, -0.8, 0.8) };
}
