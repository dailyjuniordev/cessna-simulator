/** Pilihan di menu utama: misi, realisme, kepekaan keyboard, grafis, dan isian terbang bebas. Disimpan di perangkat. */
import { REALISM } from '../config/assists.ts';
import type { RealismLevel } from '../config/assists.ts';
import { SCENARIOS } from '../config/scenarios.ts';
import type { Scenario, StartPlace } from '../config/scenarios.ts';
import type { WeatherKey } from '../config/weather.ts';
import { Store } from '../core/Store.ts';
import { load, save } from '../core/storage.ts';
import type { KeySensitivity } from '../input/bindings.ts';
import { QUALITY_CHOICES } from '../render/FrameGovernor.ts';
import type { QualityChoice } from '../render/FrameGovernor.ts';
import type { World } from '../world/World.ts';
import { DAILY_ID, dailyChallenge, dateKey } from './daily.ts';
import type { DailyScenario } from './daily.ts';
import type { Progress } from './Progress.ts';

export interface FreeFlight { runway: string; place: StartPlace; weather: WeatherKey; hour: number; fuel: number; passengers: number }

/** `autoTrim` hanya berlaku di realisme Standar. */
export interface Settings { scenario: string; realism: RealismLevel; autoTrim: boolean; keys: KeySensitivity; quality: QualityChoice; free: FreeFlight }

export interface SetupState {
  settings: Settings;
  /** Naik setiap kali bintang, nilai, atau kunci misi berubah. */
  progressVersion: number;
}

const DEFAULTS: Settings = {
  scenario: 'perdana', realism: 'santai', autoTrim: true, keys: 'normal', quality: 'auto',
  free: { runway: 'WIHH 24', place: 'runway', weather: 'cerah', hour: 9, fuel: 40, passengers: 0 },
};

export class FlightSetup {
  readonly store: Store<SetupState>;
  private readonly world: World;
  private readonly progress: Progress;
  /** Dibuka lewat tautan tantangan: tantangan harian boleh dimainkan selama halaman ini terbuka. */
  isInvited = false;
  private dailyCache: DailyScenario | null = null;

  constructor(world: World, progress: Progress) {
    this.world = world;
    this.progress = progress;
    const saved = load<Partial<Settings>>('settings', {});
    const settings: Settings = { ...DEFAULTS, ...saved, free: { ...DEFAULTS.free, ...saved.free } };
    if (!(settings.realism in REALISM)) settings.realism = DEFAULTS.realism;
    if (!QUALITY_CHOICES.includes(settings.quality)) settings.quality = DEFAULTS.quality;
    if (!this.isOpen(settings.scenario)) settings.scenario = progress.next ?? 'perdana';
    this.store = new Store({ settings, progressVersion: 0 });
    this.advance();
  }

  get settings() { return this.store.get().settings; }

  update(patch: Partial<Settings>) {
    const settings = { ...this.settings, ...patch };
    save('settings', settings);
    this.store.set({ ...this.store.get(), settings });
  }

  /** Bila misi terpilih sudah selesai, pilihkan misi jalur belajar berikutnya. Wisata dan terbang bebas tidak diganti. */
  advance() {
    const { scenario } = this.settings, { next } = this.progress;
    const isDone = scenario === DAILY_ID ? this.progress.dailyBest(dateKey(new Date())) !== null : this.progress.stars(scenario) > 0;
    if (isDone && next) this.update({ scenario: next });
  }

  /** Beri tahu menu bahwa kemajuan pemain berubah. */
  progressChanged() {
    const state = this.store.get();
    this.store.set({ ...state, progressVersion: state.progressVersion + 1 });
  }

  isOpen(id: string) { return id === DAILY_ID ? this.isInvited || this.progress.isDailyUnlocked : this.progress.isUnlocked(id); }

  /** Tantangan hari ini, dihitung ulang bila tanggal berganti. */
  get daily(): DailyScenario {
    const key = dateKey(new Date());
    if (this.dailyCache?.date !== key) this.dailyCache = dailyChallenge(new Date(), this.world);
    return this.dailyCache;
  }

  /** Misi terpilih, dengan isian terbang bebas sudah diterapkan. */
  get scenario(): Scenario {
    if (this.settings.scenario === DAILY_ID) return this.daily;
    const scenario = SCENARIOS.find((item) => item.id === this.settings.scenario) ?? SCENARIOS[0];
    if (scenario.id !== 'bebas') return scenario;
    const { runway, place, weather, hour, fuel, passengers } = this.settings.free, [airport, id] = runway.split(' ');
    return {
      ...scenario, weather, hour, fuel, passengers,
      start: { place, airport, runway: id, throttle: place === 'final' ? 0.42 : place === 'air' ? 0.65 : 0 },
      target: place === 'final' ? { airport, runway: id } : undefined,
    };
  }
}
