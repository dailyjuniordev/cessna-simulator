/** Bagian irama lagu tema: drum, tepuk tangan, simbal, bas, ukulele, dan marimba. */
import { hz } from './songStudio.ts';
import type { SongStudio } from './songStudio.ts';

/** Semua waktu dan panjang dalam detik, dan nada dalam nomor MIDI. */
export interface SongRhythm {
  bass(at: number, midi: number, length: number, volume: number): void;
  ukulele(at: number, midi: number, volume: number): void;
  marimba(at: number, midi: number, volume: number): void;
  tom(at: number, midi: number, volume: number): void;
  kick(at: number, volume: number): void;
  clap(at: number, volume: number): void;
  crash(at: number, volume: number): void;
}

/** Nada marimba: kelipatan frekuensi, keras, dan lama meluruhnya. */
const MARIMBA_PARTIALS = [[1, 1, 0.42], [3.95, 0.22, 0.08], [2, 0.12, 0.2]] as const;
/** Satu tepukan adalah beberapa tangan yang hampir bersamaan: jeda dan lama meluruhnya. */
const CLAP_HANDS = [[0, 0.02], [0.011, 0.13], [0.023, 0.13]] as const;

export function createSongRhythm({ bus, channel, filter, gain, strike, tone, noise }: SongStudio): SongRhythm {
  const mix = bus({ threshold: -12, attack: 0.008, release: 0.15, level: 1, reverb: { level: 0.22, seconds: 1.4, decay: 4.5, brightness: 0.4 } });
  const kickOut = channel(mix, 0, false), tomOut = channel(mix, 0, true), bassOut = channel(mix, 0, false, filter('lowpass', 900));
  const clapOut = channel(mix, 0.08, true, filter('bandpass', 1500, 0.8)), crashOut = channel(mix, -0.25, true, filter('highpass', 4000));
  const marimbaOut = channel(mix, 0.12, true), ukuleleOut = channel(mix, -0.32, true, filter('highpass', 280), filter('lowpass', 4200));
  /** Pukulan drum: nadanya jatuh dari `from` ke `to`. */
  const thump = (at: number, from: number, to: number, slide: number, volume: number, decay: number, out: AudioNode) => {
    const drum = tone(from, at, at + decay + 0.02);
    drum.frequency.setValueAtTime(from, at); drum.frequency.exponentialRampToValueAtTime(to, at + slide);
    drum.connect(strike(at, volume, 0.002, decay)).connect(out);
  };
  /** Nada dan oktafnya. */
  const pair = (at: number, midi: number, length: number, octave: number, type: OscillatorType, to: AudioNode) => {
    tone(hz(midi), at, at + length, 'triangle').connect(to);
    tone(hz(midi) * 2, at, at + length, type).connect(gain(octave)).connect(to);
  };

  return {
    bass(at, midi, length, volume) {
      const envelope = strike(at, volume, 0.008, Math.max(0.12, length));
      pair(at, midi, length + 0.05, 0.3, 'sine', envelope);
      envelope.connect(bassOut);
    },
    ukulele(at, midi, volume) {
      const envelope = strike(at, volume, 0.002, 0.13);
      pair(at, midi, 0.16, 0.4, 'triangle', envelope);
      envelope.connect(ukuleleOut);
    },
    marimba(at, midi, volume) { for (const [ratio, share, decay] of MARIMBA_PARTIALS) tone(hz(midi) * ratio, at, at + decay + 0.03).connect(strike(at, volume * share, 0.002, decay)).connect(marimbaOut); },
    tom(at, midi, volume) { thump(at, hz(midi) * 1.35, hz(midi), 0.05, volume, 0.42, tomOut); },
    kick(at, volume) { thump(at, 150, 50, 0.07, volume, 0.24, kickOut); },
    clap(at, volume) { for (const [delay, decay] of CLAP_HANDS) noise(at + delay, volume, 0.001, decay, clapOut); },
    crash(at, volume) { noise(at, volume, 0.001, 1.3, crashOut); },
  };
}
