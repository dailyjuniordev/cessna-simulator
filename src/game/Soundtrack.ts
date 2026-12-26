/** Memilih kapan lagu tema diputar: berulang di menu, sesekali saat terbang, dan sekali setelah mendarat dengan baik. */
import type { SongPart } from '../audio/themeSong.ts';

/** Menunggu sebelum lagu pertama dalam penerbangan, lalu jeda dari awal satu lagu ke awal berikutnya (detik). */
const FIRST_WAIT = 25, REPEAT_WAIT = 150;
/** Volume saat ada pesan atau peringatan, supaya tetap terdengar jelas. */
const DUCKED = 0.25;

/** Bagian pemutar yang dipakai di sini; di tes diganti objek biasa. */
export interface SongPlayer { isReady: boolean; prepare(part: SongPart): void; play(part: SongPart): unknown; stop(): void; setLevel(level: number): void }

export interface SoundtrackMoment {
  mode: 'menu' | 'flying' | 'over' | 'replay';
  isPaused: boolean;
  /** Ada pesan atau peringatan yang harus terdengar. */
  isAlerting: boolean;
}

export class Soundtrack {
  private readonly player: SongPlayer;
  private volume = 0;
  private place: SoundtrackMoment['mode'] | null = null;
  private wait = FIRST_WAIT;
  /** Jingle sedang mengiringi dialog hasil, jadi jeda tidak membungkamnya. */
  private isCelebrating = false;

  constructor(player: SongPlayer) { this.player = player; }

  /** Volume 0 mematikan musik. */
  setVolume(volume: number) {
    this.volume = volume;
    if (volume > 0) { this.player.prepare('menu'); return; }
    this.player.stop();
    this.place = null;
  }

  /** Penerbangan baru: lagu dari penerbangan sebelumnya berhenti dan hitungannya mulai lagi. */
  startFlight() {
    this.place = null;
    if (this.volume > 0) this.player.prepare('landing');
  }

  /** Jingle setelah mendarat mulus atau mendapat bintang. */
  celebrate() {
    if (this.volume <= 0 || !this.player.isReady) return;
    this.isCelebrating = true;
    this.player.play('landing');
  }

  /** @param dt waktu nyata sejak gambar sebelumnya (detik) */
  update(dt: number, { mode, isPaused, isAlerting }: SoundtrackMoment) {
    if (this.volume <= 0 || !this.player.isReady) return;
    if (mode !== this.place) this.#enter(mode);
    if (mode !== 'flying') { this.player.setLevel(this.volume); return; }
    if (isPaused) { this.player.setLevel(this.isCelebrating ? this.volume : 0); return; }
    this.isCelebrating = false;
    this.player.setLevel(isAlerting ? this.volume * DUCKED : this.volume);
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = REPEAT_WAIT;
    this.player.play('flight');
  }

  #enter(mode: SoundtrackMoment['mode']) {
    const last = this.place;
    this.place = mode;
    if (mode === 'menu') this.player.play('menu');
    else if (!this.isCelebrating) this.player.stop();
    if (mode === 'flying' && last !== 'over') this.wait = FIRST_WAIT;
    if (mode !== 'over') this.isCelebrating = false;
  }
}
