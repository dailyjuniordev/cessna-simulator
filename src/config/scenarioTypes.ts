/** Bentuk data sebuah misi. */
import type { NavReading } from '../game/Navigation.ts';
import type { InstrumentState } from '../sim/instruments.ts';
import type { Derived, Simulation } from '../sim/Simulation.ts';
import type { Weather, WeatherKey } from './weather.ts';

export type StartPlace = 'runway' | 'cold' | 'apron' | 'final' | 'air';

export interface ScenarioStart {
  place: StartPlace;
  airport: string;
  runway: string;
  distanceNm?: number;
  speedKt?: number;
  throttle?: number;
  headingDeg?: number;
  altitudeFt?: number;
  /** Posisi di udara relatif terhadap ambang landasan (NM). */
  offsetNm?: { along: number; right: number };
  /** Posisi di udara sebagai koordinat; mengalahkan `offsetNm`. */
  at?: { lat: number; lon: number };
}

/** Yang diterima `done` di tiap langkah. */
export interface StepContext {
  sim: Simulation; inst: InstrumentState; derived: Derived; nav: NavReading; elapsed: number;
  /** Posisi relatif terhadap ambang landasan mulai (m): `along` searah lepas landas, `right` ke kanan garis tengah. */
  ground: { along: number; right: number; length: number } | null;
  /** Jarak ke tempat wisata pada langkah ini (NM); tak hingga bila langkahnya tidak punya tempat. */
  sightNm: number;
}

export interface ScenarioStep {
  text: string;
  /** Kunci TASK_HINTS untuk petunjuk tombol. */
  action?: string;
  /** Lama syarat harus terpenuhi (detik). */
  hold?: number;
  /** Nama di LANDMARKS yang dituju langkah ini; navigasi, peta, dan penanda ikut menunjuk ke sana. */
  sight?: string;
  /** Inti pelajaran: tanpa langkah ini, pendaratan tidak mendapat bintang. Isinya dipakai sebagai penjelasan. */
  required?: string;
  done: (context: StepContext) => boolean;
}

export interface Scenario {
  id: string;
  name: string;
  summary: string;
  /** Perkiraan lama misi; kosong untuk terbang bebas. */
  minutes: number | null;
  recommended?: boolean;
  start: ScenarioStart;
  target?: { airport: string; runway: string };
  hour: number;
  weather: WeatherKey | Weather;
  fuel: number;
  passengers: number;
  failure?: { system: 'engine' | 'alternator' | 'vacuum' | 'pitot' | 'static' | 'flaps'; afterSeconds: number };
  steps: ScenarioStep[];
  finish?: string;
  /** Misi wisata: terbang santai melewati beberapa tempat, tanpa nilai. */
  isTour?: boolean;
  /** Hanya untuk tantangan harian. */
  date?: string;
  conditions?: string[];
}
