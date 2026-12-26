/** Suara mesin, starter, angin, klakson stall, ban, dan flap, dibuat langsung dengan Web Audio. */
import { clamp } from '../core/math.ts';
import { crankingSound } from './cranking.ts';
import type { Simulation } from '../sim/Simulation.ts';

/** Derau yang disaring: lapisan angin, ban, hujan, dan knalpot. */
interface NoiseLayer { filter: BiquadFilterNode; gain: GainNode }
export type SoundKind = 'chirp' | 'thump' | 'click' | 'crash';

const SOUNDS: Record<SoundKind, readonly [BiquadFilterType, number, number, number]> = {
  chirp: ['bandpass', 1500, 0.35, 0.22], thump: ['lowpass', 110, 0.9, 0.35], click: ['highpass', 3000, 0.08, 0.03], crash: ['lowpass', 900, 1.4, 1.6],
};

export class AudioEngine {
  isMuted = false;
  /** Volume utama 0–1 dari pengaturan Suara. */
  volume = 1;
  private context: AudioContext | null = null;
  private master: GainNode;
  private noise: AudioBuffer;
  private engine: GainNode;
  private engineTone: BiquadFilterNode;
  private harmonics: Array<{ oscillator: OscillatorNode; ratio: number }>;
  private exhaust: NoiseLayer;
  private wind: NoiseLayer;
  private tyres: NoiseLayer;
  private rain: NoiseLayer;
  private horn: GainNode;
  private hornTone: OscillatorNode;
  private motor: GainNode;
  private starter: GainNode;
  private starterWhine: OscillatorNode;
  private starterPulse: OscillatorNode;

  /** Harus dipanggil dari klik pemain. Mengembalikan konteks suara, atau null bila browser tidak mendukungnya. */
  start() {
    if (this.context) { void this.context.resume(); return this.context; }
    const Context: typeof AudioContext | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return null;
    const ctx = new Context();
    this.context = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    const limiter = ctx.createDynamicsCompressor();
    this.master.connect(limiter).connect(ctx.destination);
    this.noise = createNoise(ctx);

    // Mesin: beberapa harmonik frekuensi ledakan silinder ditambah derau knalpot.
    this.engine = ctx.createGain(); this.engine.gain.value = 0;
    this.engineTone = ctx.createBiquadFilter(); this.engineTone.type = 'lowpass';
    this.engineTone.connect(this.engine).connect(this.master);
    const partials: Array<[number, number, OscillatorType]> = [[0.5, 0.5, 'sawtooth'], [1, 0.6, 'sawtooth'], [1.5, 0.22, 'triangle'], [2, 0.3, 'square'], [3.02, 0.1, 'sawtooth']];
    this.harmonics = partials.map(([ratio, level, type]) => {
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.type = type; gain.gain.value = level * 0.32;
      oscillator.connect(gain).connect(this.engineTone); oscillator.start();
      return { oscillator, ratio };
    });
    this.exhaust = this.#noiseLayer('bandpass', 160, 0.8);
    this.wind = this.#noiseLayer('bandpass', 500, 0.5);
    this.tyres = this.#noiseLayer('bandpass', 900, 3);
    this.rain = this.#noiseLayer('highpass', 2500, 0.5);
    this.horn = ctx.createGain(); this.horn.gain.value = 0;
    this.hornTone = ctx.createOscillator(); this.hornTone.type = 'square'; this.hornTone.frequency.value = 740;
    this.hornTone.connect(this.horn).connect(this.master); this.hornTone.start();
    this.motor = ctx.createGain(); this.motor.gain.value = 0;
    const whine = ctx.createOscillator(); whine.type = 'sawtooth'; whine.frequency.value = 210; whine.connect(this.motor).connect(this.master); whine.start();
    // Starter: dengung motor listrik ditambah derau rendah yang berdenyut tiap langkah kompresi.
    this.starter = ctx.createGain(); this.starter.gain.value = 0; this.starter.connect(this.master);
    this.starterWhine = ctx.createOscillator(); this.starterWhine.type = 'sawtooth';
    const whineTone = ctx.createBiquadFilter(), whineLevel = ctx.createGain();
    whineTone.type = 'lowpass'; whineTone.frequency.value = 900; whineLevel.gain.value = 0.16;
    this.starterWhine.connect(whineTone).connect(whineLevel).connect(this.starter); this.starterWhine.start();
    const chug = ctx.createBufferSource(), chugTone = ctx.createBiquadFilter(), chugLevel = ctx.createGain(), depth = ctx.createGain();
    chug.buffer = this.noise; chug.loop = true; chugTone.type = 'bandpass'; chugTone.frequency.value = 130; chugTone.Q.value = 0.9;
    chugLevel.gain.value = 0.55; depth.gain.value = 0.55;
    chug.connect(chugTone).connect(chugLevel).connect(this.starter); chug.start();
    this.starterPulse = ctx.createOscillator(); this.starterPulse.type = 'sine';
    this.starterPulse.connect(depth).connect(chugLevel.gain); this.starterPulse.start();
    return ctx;
  }

  /** Bungkam semua suara selama halaman tidak terlihat. */
  sleep(isAsleep: boolean) { void (isAsleep ? this.context?.suspend() : this.context?.resume()); }

  #noiseLayer(type: BiquadFilterType, frequency: number, q: number): NoiseLayer {
    const ctx = this.context!;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noise; source.loop = true; filter.type = type; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.master); source.start();
    return { filter, gain };
  }

  update(sim: Simulation, { isInside, isPaused, rain }: { isInside: boolean; isPaused: boolean; rain: number }) {
    if (!this.context) return;
    const now = this.context.currentTime, { state, derived } = sim, { rpm, horsepower, running } = state.engine;
    const set = (param: AudioParam, value: number, time = 0.06) => param.setTargetAtTime(value, now, time);
    set(this.master.gain, this.isMuted || isPaused || state.crashed ? 0 : 0.55 * this.volume, 0.12);
    const firing = Math.max((rpm / 60) * 2, 1), load = clamp(horsepower / 180, 0, 1);
    for (const { oscillator, ratio } of this.harmonics) set(oscillator.frequency, firing * ratio);
    set(this.engineTone.frequency, (isInside ? 260 : 520) + load * (isInside ? 500 : 1500));
    set(this.engine.gain, running ? 0.2 + load * 0.4 : clamp(rpm / 900, 0, 1) * 0.05);
    set(this.exhaust.filter.frequency, 90 + rpm * 0.08); set(this.exhaust.gain.gain, running ? 0.12 + load * 0.3 : 0);
    const speed = clamp(derived.trueAirspeedKt / 130, 0, 1.5);
    set(this.wind.filter.frequency, 300 + speed * 900); set(this.wind.gain.gain, speed ** 2 * (isInside ? 0.16 : 0.3) + Math.abs(state.beta) * speed * 0.5);
    set(this.tyres.gain.gain, state.onGround ? clamp(derived.groundSpeedKt / 60, 0, 1) * 0.07 : 0); set(this.tyres.filter.frequency, 120 + derived.groundSpeedKt * 3);
    set(this.rain.gain.gain, rain * 0.06);
    set(this.horn.gain, state.instruments.isStallWarning && !state.onGround ? 0.05 : 0, 0.03);
    set(this.hornTone.frequency, 640 + clamp(0.09 - derived.stallMargin, 0, 0.12) * 2600);
    const isFlapMoving = Math.abs(state.surfaces.flaps - sim.controls.flapDetent * 10) > 0.1 && state.electrical.hasPower && !sim.failures.flaps;
    set(this.motor.gain, isFlapMoving ? 0.018 : 0, 0.04);
    const cranking = crankingSound(sim);
    set(this.starter.gain, cranking.level * (isInside ? 0.32 : 0.2), 0.05);
    set(this.starterWhine.frequency, cranking.whineHz); set(this.starterPulse.frequency, cranking.pulseHz);
  }

  /** Bunyi pendek: decit ban, klik saklar, atau benturan. */
  play(kind: SoundKind, strength = 1) {
    if (!this.context || this.isMuted || this.volume <= 0) return;
    const ctx = this.context, now = ctx.currentTime;
    const [type, frequency, level, length] = SOUNDS[kind];
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noise; filter.type = type; filter.frequency.value = frequency; filter.Q.value = kind === 'chirp' ? 4 : 0.7;
    gain.gain.setValueAtTime(level * strength * this.volume, now); gain.gain.exponentialRampToValueAtTime(0.0008, now + length);
    source.connect(filter).connect(gain).connect(ctx.destination); source.start(now, Math.random()); source.stop(now + length);
  }
}

function createNoise(ctx: AudioContext) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}
