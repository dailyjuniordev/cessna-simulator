/** Angin rata-rata per ketinggian, hembusan, turbulensi, termal, dan angin pegunungan. */
import { clamp, vec } from '../core/math.ts';
import { DEG, KT } from '../core/units.ts';
import { createRandom } from '../core/random.ts';
import type { Vec3 } from '../core/math.ts';

export interface WeatherState {
  /** Arah datang angin permukaan (derajat sejati). */
  windFromDeg: number;
  /** Kecepatan angin permukaan. */
  windKt: number;
  /** Tambahan hembusan. */
  gustKt: number;
  /** 0–1 */
  turbulence: number;
  /** 0–1 */
  thermals: number;
  qnhHpa: number;
  /** Selisih suhu dari ISA. */
  tempOffsetC: number;
}

export class WindField {
  weather: WeatherState;
  private readonly random: ReturnType<typeof createRandom>;
  private readonly filters = { u: 0, v: 0, w: 0, roll: 0, gust: 0 };

  constructor(weather: WeatherState, seed = 7) {
    this.weather = weather;
    this.random = createRandom(seed);
  }

  /** Angin rata-rata pada ketinggian di atas tanah (m/s, NED). */
  meanAt(agl: number) {
    const { windFromDeg, windKt } = this.weather;
    const height = clamp(agl, 1, 1200);
    const speed = windKt * KT * Math.pow(height / 10, 0.12);
    const from = (windFromDeg - 18 * clamp(height / 900, 0, 1)) * DEG;
    return vec(-Math.cos(from) * speed, -Math.sin(from) * speed, 0);
  }

  /** Angin total di posisi pesawat, termasuk komponen acak. */
  step(position: { x: number; y: number }, agl: number, airspeed: number, groundNormal: Vec3, dt: number) {
    const { turbulence, thermals, gustKt, windKt } = this.weather;
    const mean = this.meanAt(agl);
    const f = this.filters;

    // Turbulensi: derau putih lewat saringan orde satu dengan skala panjang bergaya Dryden.
    const scaleLength = clamp(agl, 30, 530);
    const rate = Math.max(airspeed, 15) / scaleLength;
    const decay = Math.exp(-rate * dt), kick = Math.sqrt(1 - decay * decay);
    const sigma = turbulence * (1.2 + 0.08 * windKt) * 1.9;
    f.u = f.u * decay + kick * this.random.normal() * sigma;
    f.v = f.v * decay + kick * this.random.normal() * sigma;
    f.w = f.w * decay + kick * this.random.normal() * sigma * 0.75;
    const rollDecay = Math.exp(-dt * 2.2);
    f.roll = f.roll * rollDecay + Math.sqrt(1 - rollDecay * rollDecay) * this.random.normal() * sigma * 0.055;
    const gustDecay = Math.exp(-dt / 2.5);
    f.gust = f.gust * gustDecay + Math.sqrt(1 - gustDecay * gustDecay) * this.random.normal() * 0.5;

    const gust = 1 + (windKt > 0 ? Math.max(f.gust, 0) * (gustKt / windKt) : 0);
    const lift = thermals * this.#thermalAt(position, agl) + this.#ridgeLift(mean, groundNormal, agl);
    const nearGround = clamp(agl / 20, 0.25, 1);
    return {
      velocity: vec(mean.x * gust + f.u * nearGround, mean.y * gust + f.v * nearGround, (f.w - lift) * nearGround),
      rollRate: f.roll,
    };
  }

  #thermalAt(position: { x: number; y: number }, agl: number) {
    const cell = Math.sin(position.x / 610) * Math.sin(position.y / 540) + 0.5 * Math.sin(position.x / 233 + 1.7) * Math.sin(position.y / 271);
    return 2.6 * (Math.max(cell - 0.25, 0) - 0.12) * clamp(agl / 250, 0, 1) * clamp((1900 - agl) / 700, 0, 1);
  }

  /** Udara naik di lereng yang menghadap angin dan turun di sisi sebaliknya. */
  #ridgeLift(mean: Vec3, normal: Vec3, agl: number) {
    const slopeRise = -(mean.x * normal.x + mean.y * normal.y) / Math.max(-normal.z, 0.3);
    return clamp(slopeRise, -6, 6) * Math.exp(-agl / 500);
  }
}
