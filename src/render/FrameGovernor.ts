import type { QualityName } from './SceneRenderer.ts';

export type QualityChoice = QualityName | 'auto';

const LEVELS: QualityName[] = ['low', 'medium', 'high'];
export const QUALITY_CHOICES: readonly QualityChoice[] = ['auto', ...LEVELS];
/** Di bawah ini gambar terasa tersendat; di atas ini cukup lega untuk menaikkan ketajaman (fps). */
const SLOW = 48, SMOOTH = 57;
const MIN_RESOLUTION = 0.5, DROP = 0.1, RISE = 0.05;
/** Periode lancar berturut-turut sebelum kualitas otomatis dinaikkan. */
const PATIENCE = 8;

/**
 * Menjaga gambar mendekati 60 fps: turunkan resolusi saat tersendat, naikkan lagi saat lega.
 * Pada pilihan Otomatis, kualitas ikut turun bila resolusi sudah rendah, dan naik setelah lama lancar.
 * Layar yang dikunci di 30 Hz tidak dikejar: bila menurunkan resolusi tidak menambah fps, resolusi dikembalikan.
 */
export class FrameGovernor {
  resolution = 1;
  choice: QualityChoice;
  level: QualityName;
  private smoothFor = 0;
  /** Kualitas yang pernah terlalu berat, tidak dicoba lagi secara otomatis. */
  private ceiling = LEVELS.length;
  private lastDrop: { fps: number; resolution: number } | null = null;
  /** fps saat menurunkan resolusi tidak membantu; jangan coba lagi kecuali makin lambat. */
  private capped: number | null = null;

  constructor(choice: QualityChoice, autoLevel: QualityName) {
    this.choice = choice;
    this.level = choice === 'auto' ? autoLevel : choice;
  }

  /** Pemain memilih kualitas: mulai lagi dari resolusi penuh. */
  choose(choice: QualityChoice, autoLevel: QualityName) {
    this.choice = choice;
    this.level = choice === 'auto' ? autoLevel : choice;
    this.resolution = 1;
    this.smoothFor = 0;
    this.ceiling = LEVELS.length;
    this.lastDrop = this.capped = null;
  }

  /**
   * Nilai rata-rata fps satu periode, lalu ubah `resolution` atau `level` bila perlu.
   * Periode harus dimulai setelah perubahan sebelumnya berlaku, supaya hasilnya tidak tercampur.
   * @returns apakah ada yang berubah
   */
  review(fps: number) {
    const before = `${this.level}@${this.resolution}`;
    this.#decide(fps);
    return `${this.level}@${this.resolution}` !== before;
  }

  #decide(fps: number) {
    const drop = this.lastDrop;
    this.lastDrop = null;
    if (drop && fps < drop.fps * 1.05) { this.resolution = drop.resolution; this.capped = fps; return; }
    if (this.capped !== null && (fps > SMOOTH || fps < this.capped - 6)) this.capped = null;

    const rank = LEVELS.indexOf(this.level), isAuto = this.choice === 'auto';
    if (fps < SLOW) {
      this.smoothFor = 0;
      if (this.capped !== null) return;
      if (isAuto && rank > 0 && this.resolution <= 0.75) {
        this.ceiling = rank;
        this.level = LEVELS[rank - 1];
        this.resolution = 1;
      } else if (this.resolution > MIN_RESOLUTION) {
        this.lastDrop = { fps, resolution: this.resolution };
        this.resolution = Math.max(MIN_RESOLUTION, round(this.resolution - DROP));
      }
    } else if (fps > SMOOTH) {
      if (this.resolution < 1) { this.resolution = Math.min(1, round(this.resolution + RISE)); this.smoothFor = 0; return; }
      if (!isAuto || rank + 1 >= this.ceiling) return;
      if (++this.smoothFor >= PATIENCE) { this.level = LEVELS[rank + 1]; this.smoothFor = 0; }
    } else this.smoothFor = 0;
  }
}

const round = (value: number) => Math.round(value * 100) / 100;
