/** Isi "Bagikan hasil": data nilai yang dibagikan dan teks pesannya. */
import type { Scenario } from '../config/scenarios.ts';
import { DAILY_ID, dailyLink, shortDate } from './daily.ts';
import type { LandingResult } from './LandingJudge.ts';
import { MAX_STARS, starsFor } from './Progress.ts';

export interface ShareInfo {
  /** Nama misi, atau tantangan harian beserta tanggalnya. */
  title: string;
  score: number;
  /** null untuk terbang bebas, yang tidak memberi bintang. */
  stars: number | null;
  /** Bandara dan landasan tempat mendarat. */
  place: string;
  /** Rentetan tantangan harian; 0 bila tidak ada. */
  streak: number;
  /** Tanggal tantangan harian YYYY-MM-DD; null untuk misi lain. */
  date: string | null;
}

/** Data untuk dibagikan, atau null bila mendarat di luar landasan. */
export function shareInfo(scenario: Pick<Scenario, 'id' | 'name' | 'date'>, result: LandingResult, { airport, isRated, streak = 0 }: { airport?: string; isRated: boolean; streak?: number }): ShareInfo | null {
  if (!result.isOnRunway) return null;
  const date = (scenario.id === DAILY_ID && scenario.date) || null;
  const runway = result.place.split(' ').at(-1);
  return {
    title: date ? `Tantangan harian ${shortDate(date)}` : scenario.name,
    score: result.total,
    stars: isRated ? starsFor(result.total) : null,
    place: airport ? `${airport}, landasan ${runway}` : result.place,
    streak,
    date,
  };
}

/** Caption yang menyertai gambar: hasil, lalu ajakan main. Tautan ditulis di dalam teks karena sebagian aplikasi membuang tautan bila ada gambar. */
export function shareText({ title, score, stars, place, streak, date }: ShareInfo, url: string) {
  const rating = stars === null ? '' : ` ${'★'.repeat(stars)}${'☆'.repeat(MAX_STARS - stars)}`;
  return [
    `✈️ ${title}: nilaiku ${score} dari 100${rating}`,
    streak > 1 ? `${place} · rentetan ${streak} hari` : place,
    '',
    'Bisa mendarat lebih mulus? Main Mengudara, simulator terbang di atas Jawa. Gratis, langsung dari browser:',
    date ? dailyLink(url, date) : url,
  ].join('\n');
}
