/** Kemajuan pemain: bintang, jalur belajar, stempel bandara, dan buku log. Disimpan di browser. */
import { load, save } from '../core/storage.js';
import { previousDay } from './daily.js';

/** Urutan jalur belajar. Misi di luar daftar ini (terbang bebas) selalu terbuka dan tanpa bintang. */
export const PATH = ['perdana', 'mendarat', 'angin-samping', 'mesin-mati', 'malam', 'lintas'];
export const MAX_STARS = 3;

/** Bintang dari nilai pendaratan 0–100. */
export const starsFor = (score) => (score >= 85 ? 3 : score >= 65 ? 2 : score >= 40 ? 1 : 0);

const freshLog = () => ({ seconds: 0, flights: 0, landings: 0, smoothestFpm: null, bestScore: 0, crashes: 0, longestStreak: 0 });
/** Banyak hari riwayat tantangan harian yang disimpan. */
const DAILY_HISTORY = 30;
const today = (date) => date.toISOString().slice(0, 10);

export class Progress {
  /** @param {{load:(key:string, fallback:any)=>any, save:(key:string, value:any)=>void}} [store] */
  constructor(store = { load, save }) {
    this.store = store;
    const saved = store.load('progress', null);
    this.data = { best: {}, stars: {}, stamps: {}, unlockAll: false, daily: {}, streak: { count: 0, last: null }, ...saved, log: { ...freshLog(), ...saved?.log } };
    if (!saved) for (const [id, score] of Object.entries(store.load('scores', {}))) {
      this.data.best[id] = score;
      if (PATH.includes(id)) this.data.stars[id] = starsFor(score);
    }
  }

  save() { this.store.save('progress', this.data); }

  stars(id) { return this.data.stars[id] ?? 0; }
  best(id) { return this.data.best[id] ?? 0; }

  /** Terbuka bila di luar jalur, misi pertama, atau misi sebelumnya sudah berbintang. */
  isUnlocked(id) {
    const index = PATH.indexOf(id);
    return this.data.unlockAll || index <= 0 || this.stars(PATH[index - 1]) > 0;
  }
  previous(id) { const index = PATH.indexOf(id); return index > 0 ? PATH[index - 1] : null; }
  /** Misi jalur pertama yang terbuka tapi belum berbintang. */
  get next() { return PATH.find((id) => this.isUnlocked(id) && this.stars(id) === 0) ?? null; }
  get pathDone() { return PATH.filter((id) => this.stars(id) > 0).length; }
  get starTotal() { return PATH.reduce((sum, id) => sum + this.stars(id), 0); }
  get isAllUnlocked() { return PATH.every((id) => this.isUnlocked(id)); }
  unlockAll() { this.data.unlockAll = true; this.save(); }

  /**
   * Catat misi selesai. Bintang dan nilai hanya bisa naik.
   * @param {string} id @param {{stars?:number, score?:number|null}} outcome
   * @returns {{isBest:boolean, stars:number, gained:number, unlocked:string|null}}
   */
  complete(id, { stars = 0, score = null }) {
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
  addAirborne(seconds) { this.data.log.seconds += seconds; }
  crash() { this.data.log.crashes++; this.save(); }

  /**
   * Catat pendaratan yang berhenti dengan selamat. Mendarat di landasan memberi stempel bandara.
   * @param {{code:string|null, isOnRunway:boolean, fpm:number, total:number}} result @param {Date} [date]
   * @returns {boolean} true bila stempel bandara ini baru
   */
  landed({ code, isOnRunway, fpm, total }, date = new Date()) {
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

  /** Tantangan harian terbuka setelah pemain pernah mendarat di misi Mendarat di Halim. */
  get isDailyUnlocked() { return this.data.unlockAll || this.stars('mendarat') > 0; }
  /** Nilai terbaik tantangan pada tanggal itu, atau null bila belum berhasil. @param {string} key */
  dailyBest(key) { return this.data.daily[key] ?? null; }
  /** Rentetan hari berturut-turut; putus bila kemarin dan hari ini sama-sama terlewat. @param {string} today */
  streak(today) {
    const { count, last } = this.data.streak;
    return last === today || last === previousDay(today) ? count : 0;
  }

  /**
   * Catat tantangan harian yang berhasil mendarat di landasan tujuan.
   * @param {string} key tanggal YYYY-MM-DD @param {number} score
   * @returns {{isBest:boolean, streak:number, isNewDay:boolean}}
   */
  recordDaily(key, score) {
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

  stamp(code) { return this.data.stamps[code] ?? null; }
  get log() { return this.data.log; }
}
