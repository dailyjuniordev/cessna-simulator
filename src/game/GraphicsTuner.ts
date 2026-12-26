/** Menjaga kelancaran gambar: mengukur fps, meminta penilaian `FrameGovernor`, lalu menerapkannya ke tampilan. */
import { isTouchDevice } from '../core/device.ts';
import { FrameGovernor } from '../render/FrameGovernor.ts';
import type { QualityChoice } from '../render/FrameGovernor.ts';
import { QUALITY } from '../render/SceneRenderer.ts';
import type { QualityName, SceneRenderer } from '../render/SceneRenderer.ts';

/** Lama pengukuran fps sebelum `governor` menilai, dan jeda setelah perubahan (detik). */
const REVIEW_PERIOD = 1.5, SETTLE_SECONDS = 0.5;
const HALF_RESOLUTION = 0.5;

/** Kualitas awal pilihan Otomatis. */
const autoQuality = (): QualityName => (isTouchDevice() ? 'low' : 'medium');
const rankOf = (quality: QualityName) => Object.keys(QUALITY).indexOf(quality);

export const createGovernor = (choice: QualityChoice) => new FrameGovernor(choice, autoQuality());

export class GraphicsTuner {
  readonly governor: FrameGovernor;
  private readonly view: SceneRenderer;
  /** Gambar dan detik yang terkumpul sejak penilaian terakhir. */
  private frames = { count: 0, seconds: 0 };
  /** Percobaan ?debug: resolusi dikunci, penilaian otomatis berhenti. */
  private isLocked = false;

  constructor(view: SceneRenderer, governor: FrameGovernor) {
    this.view = view;
    this.governor = governor;
  }

  /** Terapkan kualitas pilihan pemain. */
  choose(choice: QualityChoice) {
    this.governor.choose(choice, autoQuality());
    this.#apply();
    this.restart();
  }

  /** @param settle abaikan sebentar gambar berikutnya, yang masih memuat atau menyesuaikan ukuran */
  restart(settle = true) { this.frames = { count: 0, seconds: settle ? -SETTLE_SECONDS : 0 }; }

  /**
   * Catat satu gambar dan nilai fps bila waktunya tiba.
   * @param isFlying kualitas yang lebih berat ditunda sampai penerbangan berikutnya, supaya pemandangan tidak berganti di tengah terbang
   */
  measure(dt: number, isFlying: boolean) {
    const { frames, governor } = this;
    frames.seconds += dt;
    if (frames.seconds <= 0) return;
    frames.count++;
    if (frames.seconds < REVIEW_PERIOD || this.isLocked) return;
    const isChanged = governor.review(frames.count / frames.seconds);
    this.restart(isChanged);
    if (isChanged) this.#apply({ canRebuild: !isFlying || rankOf(governor.level) < rankOf(this.view.qualityName) });
  }

  /** Kunci resolusi di 50%, atau lepaskan. Mengembalikan true bila sekarang terkunci. */
  toggleHalfResolution() {
    this.isLocked = !this.isLocked;
    this.governor.resolution = this.isLocked ? HALF_RESOLUTION : 1;
    this.view.setResolution(this.governor.resolution);
    return this.isLocked;
  }

  #apply({ canRebuild = true } = {}) {
    this.view.setResolution(this.governor.resolution);
    if (canRebuild) this.view.setQuality(this.governor.level);
  }
}
