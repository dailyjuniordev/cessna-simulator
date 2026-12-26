/** Instrumen lagu tema, semuanya dibuat dengan Web Audio tanpa rekaman. Di sini gitar, suling, angklung, dan marakas; sisanya di songRhythm.ts. */
import { createSongRhythm } from './songRhythm.ts';
import type { SongRhythm } from './songRhythm.ts';
import { createSongStudio, hz, SONG_RATE } from './songStudio.ts';

/** Angklung digoyang sebanyak ini tiap detik. */
const SHAKES_PER_SECOND = 11;

/** Semua waktu dan panjang dalam detik, dan nada dalam nomor MIDI. */
export interface SongBand extends SongRhythm {
  guitar(at: number, midi: number, volume: number): void;
  flute(at: number, midi: number, length: number, volume: number): void;
  angklung(at: number, midi: number, length: number, volume: number): void;
  shaker(at: number, volume: number): void;
}

interface GuitarString { buffer: AudioBuffer; rate: number }

/** Petikan senar gitar (Karplus-Strong). `rate` mengoreksi kecepatan putar supaya nadanya tepat. */
function pluckString(ctx: BaseAudioContext, midi: number, random: () => number): GuitarString {
  const frequency = hz(midi), period = Math.floor(SONG_RATE / frequency), line = new Float32Array(period);
  let soft = 0, mean = 0;
  for (let i = 0; i < period; i++) { soft += (random() * 2 - 1 - soft) * 0.45; line[i] = soft; mean += soft / period; }
  const pick = Math.floor(period * 0.18);
  line.set(line.map((value, i) => value - mean - 0.7 * (line[(i + period - pick) % period] - mean)));
  const buffer = ctx.createBuffer(1, SONG_RATE * 3, SONG_RATE), data = buffer.getChannelData(0);
  const loss = 0.001 ** (1 / (frequency * (midi < 55 ? 4.2 : 2.8)));
  let top = 0;
  for (let i = 0, at = 0; i < data.length; i++) {
    const next = (at + 1) % period;
    data[i] = line[at]; top = Math.max(top, Math.abs(line[at]));
    line[at] = (line[at] + line[next]) * 0.5 * loss;
    at = next;
  }
  for (let i = 0; i < data.length; i++) data[i] /= top;
  return { buffer, rate: (frequency * (period - 0.5)) / SONG_RATE };
}

export function createSongBand(ctx: BaseAudioContext): SongBand {
  const studio = createSongStudio(ctx), { random, gain, filter, hiss, bus, channel, strike, tone, noise } = studio;
  const strings = new Map<number, GuitarString>();
  const mix = bus({ threshold: -14, attack: 0.01, release: 0.2, level: 1.35, reverb: { level: 0.3, seconds: 1.8, decay: 3.6, brightness: 0.35 } });
  const guitarOut = channel(mix, -0.22, true, filter('peaking', 190, 1, 4), filter('peaking', 2600, 0.8, -3), filter('lowpass', 5200));
  const fluteOut = channel(mix, 0.12, true, filter('lowpass', 6000)), angklungOut = channel(mix, 0.35, true), shakerOut = channel(mix, -0.4, true, filter('highpass', 5500));

  return {
    ...createSongRhythm(studio),
    guitar(at, midi, volume) {
      if (!strings.has(midi)) strings.set(midi, pluckString(ctx, midi, random));
      const { buffer, rate } = strings.get(midi)!, source = ctx.createBufferSource(), envelope = gain(volume * 1.9);
      const start = at + random() * 0.008, length = 2.6;
      source.buffer = buffer; source.playbackRate.value = rate;
      envelope.gain.setValueAtTime(volume * 1.9, start + length * 0.7); envelope.gain.linearRampToValueAtTime(0, start + length);
      source.connect(envelope).connect(guitarOut);
      source.start(start); source.stop(start + length);
    },
    /** Nada dasar dan sedikit harmonik, napas, serta vibrato yang datang terlambat. */
    flute(at, midi, length, volume) {
      const frequency = hz(midi), end = at + length, loud = volume * 0.68, envelope = gain(0), vibrato = gain(0);
      envelope.gain.setValueAtTime(0, at); envelope.gain.linearRampToValueAtTime(loud, at + 0.06);
      envelope.gain.setValueAtTime(loud, Math.max(at + 0.07, end - 0.09)); envelope.gain.linearRampToValueAtTime(0, end);
      vibrato.gain.setValueAtTime(0, at + 0.3); vibrato.gain.linearRampToValueAtTime(frequency * 0.007, at + 0.75);
      tone(5.1, at, end).connect(vibrato);
      for (const [ratio, share] of [[1, 1], [2, 0.16], [3, 0.07]]) {
        const partial = tone(frequency * ratio, at, end);
        partial.frequency.setValueAtTime(frequency * ratio * 0.978, at); partial.frequency.exponentialRampToValueAtTime(frequency * ratio, at + 0.07);
        vibrato.connect(partial.frequency);
        partial.connect(gain(share)).connect(envelope);
      }
      const breath = ctx.createBufferSource();
      breath.buffer = hiss; breath.loop = true; breath.start(at); breath.stop(end);
      breath.connect(filter('bandpass', frequency * 2, 1.2)).connect(gain(0.1)).connect(envelope);
      envelope.connect(fluteOut);
    },
    /** Dua tabung seoktaf yang digoyang, jadi satu nada adalah banyak ketukan kecil. */
    angklung(at, midi, length, volume) {
      const shakes = Math.max(1, Math.round(length * SHAKES_PER_SECOND));
      for (let i = 0; i < shakes; i++) {
        const start = at + i / SHAKES_PER_SECOND + random() * 0.012, progress = shakes > 1 ? i / (shakes - 1) : 0;
        const loud = volume * 1.7 * (0.65 + 0.35 * Math.sin(Math.PI * Math.min(1, progress + 0.25))) * (0.85 + random() * 0.3);
        for (const [ratio, share, decay] of [[1, 1, 0.2], [2, 0.6, 0.13], [4.1, 0.08, 0.04]]) tone(hz(midi) * ratio, start, start + decay + 0.02).connect(strike(start, loud * share, 0.004, decay)).connect(angklungOut);
      }
    },
    shaker(at, volume) { noise(at, volume, 0.02, 0.09, shakerOut); },
  };
}
