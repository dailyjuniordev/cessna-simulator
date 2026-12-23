/** Rekaman penerbangan terakhir dan pemutarannya untuk siaran ulang. */
import type { Controls } from '../sim/controls.ts';
import type { SimState } from '../sim/Simulation.ts';

/** Salinan keadaan simulasi pada satu saat. */
export interface ReplayFrame { time: number; state: SimState; controls: Controls }
/** Saat roda menyentuh tanah dan laju turunnya. */
export interface ReplayMark { time: number; fpm: number }
export interface ReplaySpan { start: number; end: number }

const RATE_HZ = 20, KEEP_SECONDS = 90;
/** Siaran ulang dimulai sekian detik sebelum sentuhan pertama, dan paling lama sepanjang `LONGEST`. */
const LEAD_SECONDS = 20, LONGEST = 45, SHORTEST = 2;

/** Simpan keadaan simulasi 20 kali per detik selama 90 detik terakhir. */
export class FlightRecorder {
  frames: ReplayFrame[] = [];
  marks: ReplayMark[] = [];

  clear() { this.frames = []; this.marks = []; }

  /** @param isForced rekam walau belum waktunya, misalnya tepat saat menyentuh atau menabrak */
  record({ state, controls }: { state: SimState; controls: Controls }, isForced = false) {
    const last = this.frames.at(-1);
    if (last && state.time - last.time < (isForced ? 1e-9 : 1 / RATE_HZ - 1e-9)) return;
    this.frames.push({ time: state.time, ...structuredClone({ state, controls }) });
    const oldest = state.time - KEEP_SECONDS;
    if (this.frames[0].time < oldest) this.frames = this.frames.filter((frame) => frame.time >= oldest);
    if (this.marks[0]?.time < oldest) this.marks = this.marks.filter((mark) => mark.time >= oldest);
  }

  touchdown(time: number, fpm: number) { this.marks.push({ time, fpm }); }

  /** Bagian yang diputar: menjelang sentuhan pertama sampai sesudahnya, atau detik-detik terakhir bila tidak mendarat. */
  span(): ReplaySpan | null {
    const first = this.frames[0]?.time, last = this.frames.at(-1)?.time;
    if (first === undefined || last === undefined) return null;
    const focus = this.marks[0]?.time ?? last;
    const start = Math.max(first, Math.min(focus - LEAD_SECONDS, last - SHORTEST)), end = Math.min(last, start + LONGEST);
    return end - start >= SHORTEST ? { start, end } : null;
  }

  /** Dua cuplikan yang mengapit waktu `time`, dan bobot di antaranya (0 = `before`). */
  at(time: number) {
    const { frames } = this;
    let low = 0, high = frames.length - 1;
    while (high - low > 1) { const middle = (low + high) >> 1; if (frames[middle].time <= time) low = middle; else high = middle; }
    const before = frames[low], after = frames[high];
    const blend = after.time > before.time ? Math.min(Math.max((time - before.time) / (after.time - before.time), 0), 1) : 0;
    return { before, after, blend };
  }

  /** Titik-titik jalur dalam rentang, untuk digambar sebagai garis. */
  path({ start, end }: ReplaySpan) {
    return this.frames.filter((frame) => frame.time >= start - 5 && frame.time <= end).map((frame) => frame.state.position);
  }
}

export const REPLAY_SPEEDS = [1, 0.5, 0.25] as const;
export type ReplaySpeed = (typeof REPLAY_SPEEDS)[number];

/** Jam siaran ulang: putar, jeda, geser, dan atur kecepatan. */
export class ReplayPlayer {
  readonly span: ReplaySpan;
  time: number;
  speed: ReplaySpeed = 1;
  isPlaying = true;

  constructor(span: ReplaySpan) {
    this.span = span;
    this.time = span.start;
  }

  /** @returns waktu sebelum maju, untuk mengenali sentuhan yang baru dilewati */
  advance(dt: number) {
    const before = this.time;
    if (!this.isPlaying) return before;
    this.time = Math.min(this.span.end, this.time + dt * this.speed);
    if (this.time >= this.span.end) this.isPlaying = false;
    return before;
  }

  /** Putar dari awal lagi bila sudah sampai akhir. */
  toggle() {
    if (!this.isPlaying && this.time >= this.span.end) this.time = this.span.start;
    this.isPlaying = !this.isPlaying;
  }

  seek(time: number) { this.time = Math.min(Math.max(time, this.span.start), this.span.end); }
}
