/** Mencatat awal dan akhir tiap penerbangan untuk statistik anonim, supaya terlihat di langkah mana pemain berhenti. */
import type { CrashCause } from '../sim/Simulation.ts';
import type { LandingResult } from './LandingJudge.ts';
import { starsFor } from './Progress.ts';

export class FlightStats {
  private readonly track: (event: string) => void;
  /** Misi yang sedang diterbangkan dan belum punya hasil. */
  private mission: string | null = null;

  constructor(track: (event: string) => void) { this.track = track; }

  start(mission: string) {
    this.mission = mission;
    this.track(`mulai/${mission}`);
  }

  landed(mission: string, result: Pick<LandingResult, 'isOnRunway' | 'total'>) { this.#end(`mendarat/${mission}/${result.isOnRunway ? `bintang-${starsFor(result.total)}` : 'luar-landasan'}`); }
  finished(mission: string) { this.#end(`selesai/${mission}`); }
  crashed(mission: string, cause: CrashCause) { this.#end(`kecelakaan/${mission}/${cause}`); }

  /**
   * Pemain keluar atau mengulang sebelum ada hasil. Diabaikan bila penerbangan sudah berakhir.
   * @param step langkah yang sedang dikerjakan, mulai dari 1; null bila misi tidak punya langkah tersisa
   */
  left(step: number | null) {
    if (this.mission) this.#end(`berhenti/${this.mission}${step === null ? '' : `/langkah-${step}`}`);
  }

  #end(event: string) {
    this.mission = null;
    this.track(event);
  }
}
