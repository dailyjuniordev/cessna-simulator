/** Isi "Bagikan hasil": data nilai yang dibagikan dan teks pesannya. */
import type { Scenario } from '../config/scenarios.ts';
import { DAILY_ID } from './daily.ts';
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
}

const shortDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

/** Data untuk dibagikan, atau null bila mendarat di luar landasan. */
export function shareInfo(scenario: Pick<Scenario, 'id' | 'name' | 'date'>, result: LandingResult, { airport, isRated, streak = 0 }: { airport?: string; isRated: boolean; streak?: number }): ShareInfo | null {
  if (!result.isOnRunway) return null;
  const isDaily = scenario.id === DAILY_ID && scenario.date;
  const runway = result.place.split(' ').at(-1);
  return {
    title: isDaily ? `Tantangan harian ${shortDate(scenario.date!)}` : scenario.name,
    score: result.total,
    stars: isRated ? starsFor(result.total) : null,
    place: airport ? `${airport}, landasan ${runway}` : result.place,
    streak,
  };
}

/** Pesan yang menyertai gambar. Tautan ditulis di dalam teks karena sebagian aplikasi membuang tautan bila ada gambar. */
export function shareText({ title, score, stars, place, streak }: ShareInfo, url: string) {
  const rating = stars === null ? '' : ` ${'★'.repeat(stars)}${'☆'.repeat(MAX_STARS - stars)}`;
  return [
    `Mengudara: ${title}`,
    `Nilai mendaratku ${score} dari 100${rating}`,
    place,
    ...(streak > 1 ? [`Rentetan ${streak} hari`] : []),
    '',
    `Bisa lebih mulus? ${url}`,
  ].join('\n');
}
