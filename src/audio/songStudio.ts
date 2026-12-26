/** Alat bersama semua instrumen lagu tema: nada, derau, jalur, dan ruang gema. */

export const SONG_RATE = 44100;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

interface BusOptions {
  threshold: number;
  attack: number;
  release: number;
  level: number;
  /** Keras gema, panjangnya (detik), kecepatan luruhnya, dan kecerahannya 0–1. */
  reverb: { level: number; seconds: number; decay: number; brightness: number };
}
/** Campuran beberapa instrumen: `dry` langsung, `wet` ke ruang gema. */
export interface Bus { dry: AudioNode; wet: AudioNode }

export type SongStudio = ReturnType<typeof createSongStudio>;

export function createSongStudio(ctx: BaseAudioContext) {
  let seed = 7;
  /** Acak dengan benih tetap, supaya lagunya selalu sama. */
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const fillNoise = (buffer: AudioBuffer, shape: (value: number, i: number) => number) => {
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++) data[i] = shape(random() * 2 - 1, i);
    }
    return buffer;
  };
  const gain = (value: number) => { const node = ctx.createGain(); node.gain.value = value; return node; };
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7, boost = 0) => {
    const node = ctx.createBiquadFilter();
    node.type = type; node.frequency.value = frequency; node.Q.value = q; node.gain.value = boost;
    return node;
  };
  const hiss = fillNoise(ctx.createBuffer(1, SONG_RATE * 2, SONG_RATE), (value) => value);

  const bus = ({ threshold, attack, release, level, reverb }: BusOptions): Bus => {
    const dry = gain(1), wet = gain(1), room = ctx.createConvolver(), compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = threshold; compressor.ratio.value = 3; compressor.attack.value = attack; compressor.release.value = release;
    let low = 0;
    room.buffer = fillNoise(ctx.createBuffer(2, SONG_RATE * reverb.seconds, SONG_RATE), (value, i) => { low += (value - low) * reverb.brightness; return low * Math.exp((-i / SONG_RATE) * reverb.decay); });
    dry.connect(compressor).connect(gain(level)).connect(ctx.destination);
    wet.connect(room).connect(gain(reverb.level)).connect(compressor);
    return { dry, wet };
  };
  /** Jalur satu instrumen ke campuran, di posisi kiri-kanan `pan`. Dipakai bersama semua nadanya, supaya lagunya cepat dirender. */
  const channel = ({ dry, wet }: Bus, pan: number, hasReverb: boolean, ...filters: AudioNode[]) => {
    const input = gain(1), panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    [input, ...filters, panner, dry].reduce((from, to) => from.connect(to));
    if (hasReverb) panner.connect(wet);
    return input;
  };
  /** Bunyi yang langsung muncul lalu meluruh, seperti ketukan dan petikan. */
  const strike = (at: number, volume: number, attack: number, decay: number) => {
    const node = gain(0);
    node.gain.setValueAtTime(0, at); node.gain.linearRampToValueAtTime(volume, at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, at + decay); node.gain.linearRampToValueAtTime(0, at + decay + 0.01);
    return node;
  };
  const tone = (frequency: number, at: number, end: number, type: OscillatorType = 'sine') => {
    const node = ctx.createOscillator();
    node.type = type; node.frequency.value = frequency; node.start(at); node.stop(end);
    return node;
  };
  /** Derau pendek untuk tepuk tangan, simbal, dan marakas. */
  const noise = (at: number, volume: number, attack: number, decay: number, to: AudioNode) => {
    const source = ctx.createBufferSource();
    source.buffer = hiss; source.start(at, random() * 0.6); source.stop(at + decay + 0.02);
    source.connect(strike(at, volume, attack, decay)).connect(to);
  };
  return { ctx, random, gain, filter, hiss, bus, channel, strike, tone, noise };
}
