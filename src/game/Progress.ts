/** Kemajuan pemain: bintang, jalur belajar, stempel bandara, dan buku log. Disimpan di browser. */
import { load, save } from '../core/storage.ts';
import { previousDay } from './daily.ts';

/** Urutan jalur belajar. Misi di luar daftar ini (terbang bebas) selalu terbuka dan tanpa bintang. */
export const PATH = ['perdana', 'mendarat', 'angin-samping', 'mesin-mati', 'malam', 'lintas', 'ils', 'batal-mendarat', 'turun-ijen', 'celah-merbabu'];
export const MAX_STARS = 3;

/** Bintang dari nilai pendaratan 0–100. */
export const starsFor = (score: number) => (score >= 85 ? 3 : score >= 65 ? 2 : score >= 40 ? 1 : 0);

const freshLog = () => ({ seconds: 0, flights: 0, landings: 0, smoothestFpm: null as number | null, bestScore: 0, crashes: 0, longestStreak: 0 });
/** Banyak hari riwayat tantangan harian yang disimpan. */
const DAILY_HISTORY = 30;
const today = (date: Date) => date.toISOString().slice(0, 10);

export type FlightLog = ReturnType<typeof freshLog>;
export interface Stamp { first: string; count: number; best: number }

export interface ProgressData {
  best: Record<string, number>;
  stars: Record<string, number>;
  stamps: Record<string, Stamp>;
  unlockAll: boolean;
  /** Nilai terbaik tantangan harian per tanggal YYYY-MM-DD. */
  daily: Record<string, number>;
  streak: { count: number; last: string | null };
  log: FlightLog;
}

/** Tempat menyimpan; bawaannya localStorage, di tes diganti objek biasa. */
export interface ProgressStore { load<T>(key: string, fallback: T): T; save(key: string, value: unknown): void }

export class Progress {
  readonly store: ProgressStore;
  data: ProgressData;

  constructor(store: ProgressStore = { load, save }) {
    this.store = store;
    const saved = store.load<Partial<ProgressData> | null>('progress', null);
    this.data = { best: {}, stars: {}, stamps: {}, unlockAll: false, daily: {}, streak: { count: 0, last: null }, ...saved, log: { ...freshLog(), ...saved?.log } };
    if (!saved) for (const [id, score] of Object.entries(store.load<Record<string, number>>('scores', {}))) {
      this.data.best[id] = score;
      if (PATH.includes(id)) this.data.stars[id] = starsFor(score);
    }
  }

  save() { this.store.save('progress', this.data); }

  stars(id: string) { return this.data.stars[id] ?? 0; }
  best(id: string) { return this.data.best[id] ?? 0; }

  /** Terbuka bila di luar jalur, misi pertama, atau misi sebelumnya sudah berbintang. */
  isUnlocked(id: string) {
    const index = PATH.indexOf(id);
    return this.data.unlockAll || index <= 0 || this.stars(PATH[index - 1]) > 0;
  }
  previous(id: string) { const index = PATH.indexOf(id); return index > 0 ? PATH[index - 1] : null; }
  /** Misi jalur pertama yang terbuka tapi belum berbintang. */
  get next() { return PATH.find((id) => this.isUnlocked(id) && this.stars(id) === 0) ?? null; }
  get pathDone() { return PATH.filter((id) => this.stars(id) > 0).length; }
  get starTotal() { return PATH.reduce((sum, id) => sum + this.stars(id), 0); }
  get isAllUnlocked() { return PATH.every((id) => this.isUnlocked(id)); }
  unlockAll() { this.data.unlockAll = true; this.save(); }

  /** Catat misi selesai. Bintang dan nilai hanya bisa naik. */
  complete(id: string, { stars = 0, score = null }: { stars?: number; score?: number | null }): { isBest: boolean; stars: number; gained: number; unlocked: string | null } {
    const wasUnlocked = PATH.map((item) => this.isUnlocked(item));
    const isBest = score !== null && score > this.best(id);
    if (isBest) this.data.best[id] = score;
    const before = this.stars(id);
    if (PATH.includes(id) && stars > before) this.data.stars[id] = Math.min(stars, MAX_STARS);
    const unlocked = PATH.find((item, i) => !wasUnlocked[i] && this.isUnlocked(item)) ?? null;
    this.save();
    return { isBest, stars, gained: Math.max(this.stars(id) - before, 0), unlocked };
  }

  startFlight() { this.data.log.flights++; this.save(); }
  /** Dipanggil tiap langkah fisika saat di udara; disimpan bersama catatan lain. */
  addAirborne(seconds: number) { this.data.log.seconds += seconds; }
  crash() { this.data.log.crashes++; this.save(); }

  /**
   * Catat pendaratan yang berhenti dengan selamat. Mendarat di landasan memberi stempel bandara.
   * @returns true bila stempel bandara ini baru
   */
  landed({ code, isOnRunway, fpm, total }: { code: string | null; isOnRunway: boolean; fpm: number; total: number }, date = new Date()): boolean {
    const { log } = this.data;
    log.bestScore = Math.max(log.bestScore, total);
    if (!isOnRunway || !code) { this.save(); return false; }
    log.landings++;
    log.smoothestFpm = log.smoothestFpm === null ? Math.round(fpm) : Math.min(log.smoothestFpm, Math.round(fpm));
    const stamp = this.data.stamps[code];
    this.data.stamps[code] = { first: stamp?.first ?? today(date), count: (stamp?.count ?? 0) + 1, best: Math.max(stamp?.best ?? 0, total) };
    this.save();
    return !stamp;
  }

  /** Tantangan harian terbuka setelah Mendarat di Halim berbintang, atau setelah pernah menyelesaikan tantangan lewat undangan. */
  get isDailyUnlocked() { return this.data.unlockAll || this.stars('mendarat') > 0 || Object.keys(this.data.daily).length > 0; }
  /** Nilai terbaik tantangan pada tanggal itu, atau null bila belum berhasil. */
  dailyBest(key: string) { return this.data.daily[key] ?? null; }
  /** Rentetan hari berturut-turut; putus bila kemarin dan hari ini sama-sama terlewat. */
  streak(today: string) {
    const { count, last } = this.data.streak;
    return last === today || last === previousDay(today) ? count : 0;
  }

  /**
   * Catat tantangan harian yang berhasil mendarat di landasan tujuan.
   * @param key tanggal YYYY-MM-DD
   */
  recordDaily(key: string, score: number): { isBest: boolean; streak: number; isNewDay: boolean } {
    const best = this.dailyBest(key), isBest = best === null || score > best, isNewDay = best === null;
    if (isBest) this.data.daily[key] = score;
    if (isNewDay) {
      const { last, count } = this.data.streak;
      this.data.streak = { count: last === previousDay(key) ? count + 1 : last === key ? count : 1, last: key };
      this.data.log.longestStreak = Math.max(this.data.log.longestStreak, this.data.streak.count);
      const days = Object.keys(this.data.daily).sort();
      for (const old of days.slice(0, Math.max(days.length - DAILY_HISTORY, 0))) delete this.data.daily[old];
    }
    this.save();
    return { isBest, streak: this.data.streak.count, isNewDay };
  }

  stamp(code: string) { return this.data.stamps[code] ?? null; }
  get log() { return this.data.log; }
}
