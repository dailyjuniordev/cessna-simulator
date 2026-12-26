/** Memutar lagu tema. Tiap bagian dirender sekali ke buffer saat pertama dibutuhkan, lalu diputar dengan volume yang bisa dikecilkan. */
import { renderSong } from './renderSong.ts';
import { SONGS } from './themeSong.ts';
import type { SongPart } from './themeSong.ts';

/** Keras tiap bagian terhadap volume utama: di menu jadi latar, saat terbang di bawah suara mesin. */
const LEVELS: Record<SongPart, number> = { menu: 0.25, flight: 0.6, landing: 0.3 };
/** Tetapan waktu perubahan volume (detik). */
const FADE = 0.35;
/** Bagian lama dibiarkan mengecil selama ini sebelum dihentikan (detik). */
const FADE_OUT = 1.5;

export class MusicPlayer {
  private context: AudioContext | null = null;
  private part: SongPart | null = null;
  private playing: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private level = 0;
  private readonly songs = new Map<SongPart, Promise<AudioBuffer>>();

  /** Pakai konteks suara yang sudah dinyalakan lewat ketukan pemain. */
  connect(context: AudioContext | null) { this.context = context; }

  get isReady() { return this.context !== null; }

  /** Render lebih dulu, supaya bagian ini langsung terdengar saat diputar. Tidak perlu ketukan pemain. */
  prepare(part: SongPart) { void this.#load(part); }

  /** Mulai satu bagian dari awal, menggantikan yang sedang diputar. */
  async play(part: SongPart) {
    const { context } = this;
    if (!context) return;
    this.stop();
    this.part = part;
    const buffer = await this.#load(part);
    if (!buffer || this.part !== part || this.playing) return;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer; source.loop = SONGS[part].isLooping;
    gain.gain.value = this.level * LEVELS[part];
    source.connect(gain).connect(context.destination);
    source.onended = () => { if (this.playing?.source === source) { this.playing = null; this.part = null; } };
    source.start();
    this.playing = { source, gain };
  }

  stop() {
    const { context, playing } = this;
    this.part = null; this.playing = null;
    if (!context || !playing) return;
    playing.gain.gain.setTargetAtTime(0, context.currentTime, FADE);
    playing.source.stop(context.currentTime + FADE_OUT);
  }

  /** Atur volume 0–1 secara halus. */
  setLevel(level: number) {
    if (level === this.level) return;
    this.level = level;
    if (this.context && this.playing && this.part) this.playing.gain.gain.setTargetAtTime(level * LEVELS[this.part], this.context.currentTime, FADE);
  }

  /** Lagu hanya pelengkap: perangkat yang gagal merendernya tetap bisa bermain tanpa musik. */
  #load(part: SongPart) {
    if (!this.songs.has(part)) this.songs.set(part, renderSong(SONGS[part]));
    return this.songs.get(part)!.catch((error) => { console.warn('Lagu tema gagal dibuat', error); return null; });
  }
}
