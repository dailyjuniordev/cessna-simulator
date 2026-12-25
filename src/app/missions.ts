/** Pengelompokan misi untuk menu: jalur belajar, latihan tambahan, wisata, dan terbang bebas. */
import { SCENARIOS } from '../config/scenarios.ts';
import { DAILY_ID } from '../game/daily.ts';
import { PATH } from '../game/Progress.ts';
import type { Progress } from '../game/Progress.ts';

export type MissionTab = 'learn' | 'daily' | 'tour' | 'free';
export const MISSION_TABS: ReadonlyArray<readonly [MissionTab, string]> = [['learn', 'Belajar'], ['daily', 'Harian'], ['tour', 'Wisata'], ['free', 'Bebas']];

export const PATH_SCENARIOS = PATH.map((id) => SCENARIOS.find((scenario) => scenario.id === id)!).filter(Boolean);
export const TOUR_SCENARIOS = SCENARIOS.filter((scenario) => scenario.isTour);
export const FREE_SCENARIOS = SCENARIOS.filter((scenario) => scenario.id === 'bebas');
export const EXTRA_SCENARIOS = SCENARIOS.filter((scenario) => !PATH.includes(scenario.id) && !scenario.isTour && scenario.id !== 'bebas');

/** Tab tempat sebuah misi berada. */
export function tabOf(id: string): MissionTab {
  if (id === DAILY_ID) return 'daily';
  if (id === 'bebas') return 'free';
  return TOUR_SCENARIOS.some((scenario) => scenario.id === id) ? 'tour' : 'learn';
}

/** Misi yang dipilihkan saat pemain membuka sebuah tab. */
export function leadOf(tab: MissionTab, progress: Pick<Progress, 'next'>): string {
  switch (tab) {
    case 'learn': return progress.next ?? PATH[0];
    case 'daily': return DAILY_ID;
    case 'tour': return TOUR_SCENARIOS[0].id;
    case 'free': return 'bebas';
  }
}
