/** Orkestra kecil untuk lagu tema, semuanya dibuat dengan Web Audio tanpa rekaman. */
import { createSongStudio, hz, SONG_RATE } from './songStudio.ts';
import type { SongSamples } from './songStudio.ts';

/** Semua waktu dan panjang dalam detik, dan nada dalam nomor MIDI. */
export interface Orchestra {
  piano(at: number, midi: number, volume: number): void;
  /** Gesekan senar panjang sebagai latar akor. */
  strings(at: number, midi: number, length: number, volume: number): void;
  violins(at: number, midi: number, length: number, volume: number): void;
  /** Gesekan senar pendek yang berdenyut. */
  spiccato(at: number, midi: number, volume: number): void;
  /** @param brightness 1 untuk tiupan lembut, lebih besar untuk tiupan kuat. */
  horn(at: number, midi: number, length: number, volume: number, brightness: number): void;
  choir(at: number, midi: number, length: number, volume: number): void;
  bass(at: number, midi: number, length: number, volume: number): void;
  timpani(at: number, midi: number, volume: number): void;
  drum(at: number, volume: number): void;
  crash(at: number, volume: number): void;
  /** Simbal yang membesar dari `at` sampai habis panjangnya. */
  cymbalRise(at: number, length: number, volume: number): void;
}

const PIANO_SECONDS = 3.5, PIANO_FADE = 0.3;
/** Nada timpani: kelipatan frekuensi, keras, dan lama meluruhnya. */
const TIMPANI_PARTIALS = [[1, 1, 1.1], [1.5, 0.45, 0.6], [1.99, 0.25, 0.4]] as const;
/** Warna huruf "a" pada paduan suara: frekuensi, ketajaman, dan keras. */
const VOWEL = [[620, 4, 1], [1050, 5, 0.6], [2700, 6, 0.22]] as const;

/** Satu tuts piano: delapan harmonik yang sedikit sumbang, dan makin tinggi makin cepat hilang. */
function strikeKey(midi: number) {
  const buffer = new AudioBuffer({ numberOfChannels: 1, length: SONG_RATE * PIANO_SECONDS, sampleRate: SONG_RATE }), data = buffer.getChannelData(0), frequency = hz(midi);
  for (let k = 1; k <= 8 && frequency * k < 9000; k++) {
    const step = (2 * Math.PI * frequency * k * Math.sqrt(1 + 0.0004 * k * k)) / SONG_RATE, turn = 2 * Math.cos(step);
    const speed = (0.8 + k * 0.45) * (frequency / 260) ** 0.4, fastLoss = Math.exp((-speed * 1.9) / SONG_RATE), slowLoss = Math.exp((-speed * 0.6) / SONG_RATE);
    let fast = (0.7 * 0.8 ** (k - 1)) / k ** 0.7, slow = (0.3 * fast) / 0.7, before = -Math.sin(step), wave = 0;
    for (let i = 0; i < data.length; i++) {
      data[i] += wave * (fast + slow);
      [before, wave] = [wave, turn * wave - before];
      fast *= fastLoss; slow *= slowLoss;
    }
  }
  const attack = 90, fade = SONG_RATE * PIANO_FADE;
  for (let i = 0; i < attack; i++) data[i] *= i / attack;
  for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
  return buffer;
}

export function createOrchestra(ctx: BaseAudioContext, samples: SongSamples): Orchestra {
  const { random, gain, filter, channel, strike, sustain, tone, noise } = createSongStudio(ctx, samples);
  const pianoOut = channel(-0.1, filter('lowpass', 5200)), stringsOut = channel(-0.15, filter('lowpass', 1500), filter('highpass', 130));
  const violinsOut = channel(-0.3, filter('peaking', 1100, 1, 3), filter('lowpass', 6000)), spiccatoOut = channel(0.28, filter('lowpass', 3800), filter('highpass', 170));
  const hornOut = channel(0.15), bassOut = channel(0.1, filter('lowpass', 520)), drumOut = channel(0), cymbalOut = channel(0.2, filter('highpass', 3500));
  const choirOut = gain(1), choirMix = channel(0.05);
  for (const [frequency, q, volume] of VOWEL) choirOut.connect(filter('bandpass', frequency, q)).connect(gain(volume)).connect(choirMix);

  /** Beberapa pemain di nada yang sama, masing-masing sedikit sumbang (`cents`), dengan vibrato yang datang terlambat. */
  const section = (at: number, end: number, midi: number, cents: readonly number[], vibrato: number, to: AudioNode) => {
    const depth = gain(0);
    if (vibrato) {
      depth.gain.setValueAtTime(0, at + 0.15); depth.gain.linearRampToValueAtTime(vibrato, at + 0.6);
      tone(5.3 + random() * 0.5, at, end).connect(depth);
    }
    for (const detune of cents) {
      const player = tone(hz(midi), at, end, 'sawtooth');
      player.detune.value = detune;
      if (vibrato) depth.connect(player.detune);
      player.connect(to);
    }
  };
  /** Pukulan drum: nadanya jatuh dari `from` ke `to`. */
  const thump = (at: number, from: number, to: number, slide: number, volume: number, attack: number, decay: number) => {
    const skin = tone(from, at, at + decay + 0.02);
    skin.frequency.setValueAtTime(from, at); skin.frequency.exponentialRampToValueAtTime(to, at + slide);
    skin.connect(strike(at, volume, attack, decay)).connect(drumOut);
  };

  return {
    piano(at, midi, volume) {
      if (!samples.piano.has(midi)) samples.piano.set(midi, strikeKey(midi));
      const source = ctx.createBufferSource();
      source.buffer = samples.piano.get(midi)!;
      source.connect(gain(volume)).connect(pianoOut);
      source.start(at + random() * 0.006);
    },
    strings(at, midi, length, volume) {
      const { node, end } = sustain(at, length, volume, 0.55, 0.7);
      section(at, end, midi, [-8, 7], 0, node);
      node.connect(stringsOut);
    },
    violins(at, midi, length, volume) {
      const { node, end } = sustain(at, length, volume, 0.09, 0.16);
      section(at, end, midi, [-11, -4, 5, 12], 13, node);
      node.connect(violinsOut);
    },
    spiccato(at, midi, volume) {
      const node = strike(at, volume, 0.012, 0.2);
      section(at, at + 0.23, midi, [-7, 8], 0, node);
      node.connect(spiccatoOut);
    },
    /** Warnanya membuka saat ditiup, lalu meredup. */
    horn(at, midi, length, volume, brightness) {
      const { node, end } = sustain(at, length, volume, 0.07, 0.14), bell = filter('lowpass', 420, 0.8);
      bell.frequency.setValueAtTime(420, at); bell.frequency.linearRampToValueAtTime(1700 * brightness, at + 0.16); bell.frequency.linearRampToValueAtTime(1200 * brightness, end);
      section(at, end, midi, [-5, 4], 5, bell);
      bell.connect(node).connect(hornOut);
    },
    choir(at, midi, length, volume) {
      const { node, end } = sustain(at, length, volume, 0.5, 0.6);
      section(at, end, midi, [-9, 8], 12, node);
      node.connect(choirOut);
    },
    bass(at, midi, length, volume) {
      const { node, end } = sustain(at, length, volume, 0.08, 0.2);
      section(at, end, midi, [-4, 4], 0, node);
      tone(hz(midi), at, end).connect(node);
      node.connect(bassOut);
    },
    timpani(at, midi, volume) {
      for (const [ratio, share, decay] of TIMPANI_PARTIALS) thump(at, hz(midi) * ratio * 1.06, hz(midi) * ratio, 0.06, volume * share, 0.003, decay);
      noise(at, at + 0.06).connect(strike(at, volume * 0.12, 0.001, 0.04)).connect(drumOut);
    },
    drum(at, volume) { thump(at, 95, 42, 0.12, volume, 0.004, 0.65); },
    crash(at, volume) { noise(at, at + 1.4).connect(strike(at, volume, 0.004, 1.35)).connect(cymbalOut); },
    cymbalRise(at, length, volume) {
      const node = gain(0), peak = at + length;
      node.gain.setValueAtTime(0.0002, at); node.gain.exponentialRampToValueAtTime(volume, peak); node.gain.linearRampToValueAtTime(0, peak + 0.12);
      noise(at, peak + 0.15).connect(node).connect(cymbalOut);
    },
  };
}
