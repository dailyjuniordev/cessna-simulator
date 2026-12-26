/** Alat bersama semua instrumen lagu tema: nada, derau, jalur, dan ruang gema. */

export const SONG_RATE = 44100;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

/** Panjang ruang gema (detik), kecepatan luruhnya, kecerahannya 0–1, dan kerasnya. */
const HALL = { seconds: 3.4, decay: 1.9, brightness: 0.3, level: 0.55 };

/** Acak dengan benih tetap, supaya lagunya selalu sama. */
function createRandom(seed: number) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

function fillNoise(buffer: AudioBuffer, random: () => number, shape: (value: number, i: number) => number) {
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < data.length; i++) data[i] = shape(random() * 2 - 1, i);
  }
  return buffer;
}

/** Bunyi yang dihitung sekali per lagu, lalu dipakai bersama semua potongannya. */
export interface SongSamples { hiss: AudioBuffer; hall: AudioBuffer; piano: Map<number, AudioBuffer> }

export function createSongSamples(): SongSamples {
  const random = createRandom(5), create = (numberOfChannels: number, seconds: number) => new AudioBuffer({ numberOfChannels, length: SONG_RATE * seconds, sampleRate: SONG_RATE });
  let low = 0;
  const hall = fillNoise(create(2, HALL.seconds), random, (value, i) => { low += (value - low) * HALL.brightness; return low * Math.exp((-i / SONG_RATE) * HALL.decay); });
  return { hiss: fillNoise(create(1, 2), random, (value) => value), hall, piano: new Map() };
}

export type SongStudio = ReturnType<typeof createSongStudio>;

export function createSongStudio(ctx: BaseAudioContext, { hiss, hall }: SongSamples) {
  const random = createRandom(7);
  const gain = (value: number) => { const node = ctx.createGain(); node.gain.value = value; return node; };
  const filter = (type: BiquadFilterType, frequency: number, q = 0.7, boost = 0) => {
    const node = ctx.createBiquadFilter();
    node.type = type; node.frequency.value = frequency; node.Q.value = q; node.gain.value = boost;
    return node;
  };
  const room = ctx.createConvolver();
  room.buffer = hall;
  room.connect(gain(HALL.level)).connect(ctx.destination);

  /** Jalur satu instrumen ke campuran dan ruang gema, di posisi kiri-kanan `pan`. Dipakai bersama semua nadanya, supaya lagunya cepat dirender. */
  const channel = (pan: number, ...filters: AudioNode[]) => {
    const input = gain(1), panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    [input, ...filters, panner].reduce((from, to) => from.connect(to));
    panner.connect(ctx.destination); panner.connect(room);
    return input;
  };
  /** Bunyi yang langsung muncul lalu meluruh, seperti pukulan drum. */
  const strike = (at: number, volume: number, attack: number, decay: number) => {
    const node = gain(0);
    node.gain.setValueAtTime(0, at); node.gain.linearRampToValueAtTime(volume, at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, at + decay); node.gain.linearRampToValueAtTime(0, at + decay + 0.01);
    return node;
  };
  /** Bunyi yang ditahan: naik selama `attack`, lalu reda selama `release` sesudah panjangnya habis. */
  const sustain = (at: number, length: number, volume: number, attack: number, release: number) => {
    const node = gain(0), hold = at + Math.max(attack, length), end = hold + release;
    node.gain.setValueAtTime(0, at); node.gain.linearRampToValueAtTime(volume, at + attack);
    node.gain.setValueAtTime(volume, hold); node.gain.linearRampToValueAtTime(0, end);
    return { node, end };
  };
  const tone = (frequency: number, at: number, end: number, type: OscillatorType = 'sine') => {
    const node = ctx.createOscillator();
    node.type = type; node.frequency.value = frequency; node.start(at); node.stop(end);
    return node;
  };
  /** Derau berulang, untuk simbal dan ketukan pemukul. */
  const noise = (at: number, end: number) => {
    const source = ctx.createBufferSource();
    source.buffer = hiss; source.loop = true; source.start(at, random()); source.stop(end);
    return source;
  };
  return { ctx, random, gain, filter, channel, strike, sustain, tone, noise };
}
