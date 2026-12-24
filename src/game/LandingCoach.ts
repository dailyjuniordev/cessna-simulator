/** Petunjuk singkat selama pendekatan ke landasan tujuan, untuk mode dengan `landingHelp`. */
import { wrap180 } from '../core/math.ts';
import type { Simulation } from '../sim/Simulation.ts';
import type { NavReading } from './Navigation.ts';

export type LandingError = 'slow' | 'low' | 'fast' | 'high' | 'left' | 'right';

const TEXT = {
  keyboard: {
    slow: 'Terlalu pelan. Tambah gas (R), turunkan hidung sedikit',
    low: 'Terlalu rendah. Tambah gas (R)',
    fast: 'Terlalu cepat. Kurangi gas (F)',
    high: 'Terlalu tinggi. Kurangi gas (F) dan biarkan pesawat turun',
    left: 'Landasan ada di kanan. Belok sedikit ke kanan (D)',
    right: 'Landasan ada di kiri. Belok sedikit ke kiri (A)',
    flare: 'Gas habis (F), ratakan, lalu tahan hidung sedikit naik (S)',
  },
  touch: {
    slow: 'Terlalu pelan. Tambah gas, turunkan hidung',
    low: 'Terlalu rendah. Tambah gas',
    fast: 'Terlalu cepat. Kurangi gas',
    high: 'Terlalu tinggi. Kurangi gas dan biarkan pesawat turun',
    left: 'Landasan ada di kanan. Geser stik sedikit ke kanan',
    right: 'Landasan ada di kiri. Geser stik sedikit ke kiri',
    flare: 'Gas habis, ratakan, lalu tahan hidung sedikit naik',
  },
};
const ENGINE_OUT = { slow: 'Terlalu pelan. Turunkan hidung sedikit dan jaga 68 knot', flare: 'Ratakan, lalu tahan hidung sedikit naik' };

/** Kesalahan harus bertahan `hold` detik; jeda antar petunjuk `gap` detik; tiap jenis paling banyak `repeat` kali. */
const PACE = { hold: 1.5, gap: 8, repeat: 3 };
/** Batas pendekatan: tinggi (kaki), jarak (NM), dan selisih arah terhadap landasan (derajat). */
const APPROACH = { ceilingFt: 1500, rangeNm: 6, headingDeg: 45 };
const FLARE = { heightFt: 35, rangeNm: 0.4 };

/** Kesalahan paling penting saat ini, atau null bila pendekatan baik atau pemain sudah mengoreksinya. */
export function approachError(sim: Simulation, nav: NavReading): LandingError | null {
  const { state, derived } = sim, speed = state.instruments.airspeedKt, height = derived.heightFt;
  if (speed < 57) return 'slow';
  if (!state.engine.running) return null;
  if (nav.glideslope !== null && height > 150 && nav.glideslope > 0.95 && derived.climbFpm < -200) return 'low';
  if (speed > (height < 600 ? 80 : 100)) return 'fast';
  if (nav.glideslope !== null && height > 150 && nav.glideslope < -0.95 && derived.climbFpm > -800) return 'high';
  if (nav.localizer !== null && height > 150 && Math.abs(nav.localizer) > 0.5) {
    const side = Math.sign(nav.localizer), isClosing = wrap180(derived.trackDeg - nav.courseDeg) * side > 3;
    if (!isClosing) return side > 0 ? 'left' : 'right';
  }
  return null;
}

export class LandingCoach {
  readonly device: 'keyboard' | 'touch';
  private error: LandingError | null = null;
  private held = 0;
  private sinceTip = Infinity;
  private counts: Partial<Record<LandingError, number>> = {};
  private hasFlared = false;

  constructor(device: 'keyboard' | 'touch') { this.device = device; }

  reset() { this.error = null; this.held = 0; this.sinceTip = Infinity; this.counts = {}; this.hasFlared = false; }

  /** Periksa pendekatan; kembalikan teks petunjuk bila saatnya muncul. */
  update(sim: Simulation, nav: NavReading, dt: number): string | null {
    const { state, derived } = sim;
    this.sinceTip += dt;
    if (!sim.assists.landingHelp || state.autopilot.engaged) return null;
    if (state.onGround) { this.reset(); return null; }
    const isApproach = nav.localizer !== null && nav.distanceNm < APPROACH.rangeNm && derived.heightFt < APPROACH.ceilingFt
      && derived.climbFpm < 200 && Math.abs(wrap180(state.instruments.headingDeg - nav.courseDeg)) < APPROACH.headingDeg;
    if (!isApproach) { this.error = null; this.held = 0; return null; }

    const text = state.engine.running ? TEXT[this.device] : { ...TEXT[this.device], ...ENGINE_OUT };
    if (derived.heightFt < FLARE.heightFt && nav.distanceNm < FLARE.rangeNm) {
      if (this.hasFlared) return null;
      this.hasFlared = true;
      return text.flare;
    }
    const error = approachError(sim, nav);
    this.held = error !== null && error === this.error ? this.held + dt : 0;
    this.error = error;
    if (!error || this.held < PACE.hold || this.sinceTip < PACE.gap || (this.counts[error] ?? 0) >= PACE.repeat) return null;
    this.counts[error] = (this.counts[error] ?? 0) + 1;
    this.sinceTip = 0;
    return text[error];
  }
}
