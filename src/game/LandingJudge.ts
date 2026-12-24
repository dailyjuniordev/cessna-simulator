/** Menilai pendaratan dari data penerbangan: 100 poin menurut spesifikasi. */
import { clamp, wrap180 } from '../core/math.ts';
import { FT, NM } from '../core/units.ts';
import type { Simulation, SimEvent } from '../sim/Simulation.ts';
import type { World } from '../world/World.ts';

type Touchdown = Extract<SimEvent, { type: 'touchdown' }>;
interface NearEnd { distance: number; before: number; right: number; id: string; code: string; headingDeg: number; elevation: number; width: number; length: number }
interface Landing extends Touchdown { x: number; y: number; headingDeg: number; near: NearEnd | null }

export interface LandingResult {
  total: number;
  verdict: string;
  place: string;
  code: string | null;
  isOnRunway: boolean;
  fpm: number;
  /** Satu saran untuk percobaan berikutnya. */
  tip: string;
  rows: Array<{ label: string; value: string; points: number; max: number }>;
}

const AIM_POINT = 300, TARGET_SPEED = 65;
/** Poin penuh sampai `good`, nol mulai `bad`. */
const grade = (value: number, good: number, bad: number, points: number) => Math.round(points * clamp((bad - value) / (bad - good), 0, 1));

/**
 * Nilai titik sentuh, `meters` dari target (positif = setelahnya). Mengikuti standar ujian pilot FAA:
 * poin penuh dari target sampai 400 kaki setelahnya. Menyentuh sebelum target lebih cepat kehilangan poin.
 */
export const touchPointScore = (meters: number, points: number) =>
  meters >= 0 ? grade(meters, 400 * FT, 600, points) : grade(-meters, 10, 150, points);

/** Data pendaratan yang menentukan arah saran. */
export interface TipContext { isOnRunway: boolean; point: number; speed: number }
const TIPS: Record<string, (context: TipContext) => string> = {
  'Laju turun saat menyentuh': () => 'Ratakan hidung sedikit lebih awal, lalu tahan sampai roda menyentuh dengan halus.',
  'Titik sentuh': ({ point }) => (point < 0 ? 'Tambah sedikit gas kalau tampak akan mendarat sebelum target.' : 'Kurangi gas lebih awal supaya tidak melayang terlalu jauh.'),
  'Garis tengah': () => 'Luruskan pesawat dengan garis tengah sejak jauh, lalu cukup koreksi kecil.',
  'Kecepatan pendekatan': ({ speed }) => (speed > TARGET_SPEED ? `Kurangi gas lebih awal supaya kecepatan sekitar ${TARGET_SPEED} knot sebelum landasan.` : `Tambah sedikit gas dan jaga kecepatan sekitar ${TARGET_SPEED} knot sampai di atas landasan.`),
  'Sudut 3° terjaga': () => 'Ikuti lampu PAPI: dua merah dan dua putih berarti sudutnya pas.',
  'Hidung lurus': () => 'Sebelum roda menyentuh, luruskan hidung dengan arah landasan.',
  Memantul: () => 'Kalau pesawat memantul, tahan hidung sedikit naik dan jangan mendorong kemudi.',
};
/** Kehilangan poin sekecil ini tidak perlu saran. */
const SMALL_LOSS = 3;

/** Saran dari aspek yang paling banyak kehilangan poin, atau pujian bila semuanya sudah rapi. */
export function landingTip(rows: LandingResult['rows'], context: TipContext) {
  if (!context.isOnRunway) return 'Arahkan pesawat ke landasan sejak jauh. Kalau belum lurus saat sudah rendah, tambah gas dan coba lagi.';
  const worst = rows.reduce((a, b) => (b.max - b.points > a.max - a.points ? b : a));
  return worst.max - worst.points <= SMALL_LOSS ? 'Semua aspek sudah rapi. Coba misi lain atau cuaca yang lebih menantang.' : TIPS[worst.label](context);
}

export class LandingJudge {
  readonly world: World;
  bounces = 0;
  landing: Landing | null = null;
  samples = { inside: 0, total: 0, speed: 0, speedCount: 0 };

  constructor(world: World) { this.world = world; }

  reset() { this.samples = { inside: 0, total: 0, speed: 0, speedCount: 0 }; this.landing = null; this.bounces = 0; }

  /** Rekam kestabilan pendekatan di bawah 500 kaki. */
  track(sim: Simulation) {
    const { heightFt } = sim.derived;
    if (sim.state.onGround) return;
    if (heightFt > 900) { this.samples = { inside: 0, total: 0, speed: 0, speedCount: 0 }; this.landing = null; this.bounces = 0; return; }
    if (heightFt > 500 || heightFt < 40 || this.landing) return;
    const near = this.#nearestEnd(sim, true);
    if (!near || near.before < 0) return;
    const angle = Math.atan2(-sim.state.position.z - near.elevation, near.before + AIM_POINT) * 57.2958;
    this.samples.total++;
    if (Math.abs(angle - 3) < 0.6) this.samples.inside++;
    if (heightFt < 200) { this.samples.speed += sim.state.instruments.airspeedKt; this.samples.speedCount++; }
  }

  touchdown(sim: Simulation, event: Touchdown) {
    if (this.landing) { this.bounces++; this.landing.fpm = Math.max(this.landing.fpm, event.fpm); return; }
    this.landing = { ...event, x: sim.state.position.x, y: sim.state.position.y, headingDeg: (sim.derived.euler.yaw * 57.2958 + 360) % 360, near: this.#nearestEnd(sim, false) };
  }

  result(): LandingResult | null {
    const { landing, samples } = this;
    if (!landing) return null;
    const near = landing.near, isOnRunway = near && Math.abs(near.right) < near.width / 2 + 2 && near.before < 0 && -near.before < near.length;
    const speed = samples.speedCount ? samples.speed / samples.speedCount : landing.speedKt + 6;
    const steady = samples.total ? samples.inside / samples.total : 0;
    const row = (label: string, value: string, points: number, max: number) => ({ label, value, points, max });
    const rows = [row('Laju turun saat menyentuh', `${Math.round(landing.fpm)} kaki/menit`, grade(landing.fpm, 120, 600, 30), 30)];
    if (isOnRunway) {
      const point = -near.before - AIM_POINT, turned = Math.abs(wrap180(landing.headingDeg - near.headingDeg));
      rows.push(row('Titik sentuh', `${Math.abs(Math.round(point))} m ${point >= 0 ? 'setelah' : 'sebelum'} target`, touchPointScore(point, 20), 20));
      rows.push(row('Garis tengah', `meleset ${Math.abs(near.right).toFixed(1)} m`, grade(Math.abs(near.right), 2, 18, 15), 15));
      rows.push(row('Kecepatan pendekatan', `${Math.round(speed)} knot`, grade(Math.abs(speed - TARGET_SPEED), 5, 22, 15), 15));
      rows.push(row('Sudut 3° terjaga', `${Math.round(steady * 100)}% waktu`, grade(1 - steady, 0.3, 1, 10), 10));
      rows.push(row('Hidung lurus', `selisih ${turned.toFixed(0)}°`, grade(turned, 3, 14, 10), 10));
    }
    if (this.bounces > 1) rows.push(row('Memantul', `${this.bounces} kali`, -10, 0));
    const total = clamp(rows.reduce((sum, item) => sum + item.points, 0), 0, 100);
    const verdict = !isOnRunway ? 'Mendarat di luar landasan' : total >= 85 ? 'Pendaratan yang sangat rapi' : total >= 65 ? 'Pendaratan bagus' : total >= 40 ? 'Selamat, tapi masih kasar' : 'Perlu latihan lagi';
    return { total, verdict, place: near ? `${near.code} landasan ${near.id}` : 'Lapangan terbuka', code: near?.code ?? null, isOnRunway: Boolean(isOnRunway), fpm: landing.fpm, rows, tip: landingTip(rows, { isOnRunway: Boolean(isOnRunway), point: near ? -near.before - AIM_POINT : 0, speed }) };
  }

  #nearestEnd(sim: Simulation, isApproaching: boolean): NearEnd | null {
    const { x, y } = sim.state.position, heading = sim.derived.trackDeg;
    let best: NearEnd | null = null;
    for (const airport of this.world.airports) for (const runway of airport.runways) for (const end of [runway.low, runway.high]) {
      if (Math.abs(wrap180(end.headingDeg - heading)) > 50) continue;
      const at = this.world.runwayPosition(end, x, y), before = -at.along;
      const distance = Math.hypot(at.right * 4, isApproaching ? before : Math.max(before, 0, at.along - runway.length));
      if (distance < 3 * NM && (!best || distance < best.distance)) best = { distance, before, right: at.right, id: end.id, code: airport.code, headingDeg: end.headingDeg, elevation: airport.elevation, width: runway.width, length: runway.length };
    }
    return best;
  }
}
