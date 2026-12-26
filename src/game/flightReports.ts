/** Mencatat akhir penerbangan ke kemajuan pemain dan menyusun laporannya untuk dialog hasil. */
import { SCENARIOS } from '../config/scenarios.ts';
import type { Scenario } from '../config/scenarios.ts';
import { isLeaderboardAvailable } from '../core/leaderboard.ts';
import type { SimEvent } from '../sim/Simulation.ts';
import type { World } from '../world/World.ts';
import { crashTip } from './crashTips.ts';
import { DAILY_ID } from './daily.ts';
import type { DialogPart } from './DialogController.ts';
import type { LandingResult } from './LandingJudge.ts';
import { MAX_STARS, PATH, starsFor } from './Progress.ts';
import type { Progress } from './Progress.ts';
import { shareInfo } from './share.ts';
import type { ShareInfo } from './share.ts';

type Rewards = Extract<DialogPart, { type: 'rewards' }>;

export interface FlightReport {
  title: string;
  text: string;
  body: DialogPart[];
  /** Pesawat masih utuh, jadi pemain boleh terus terbang. */
  canContinue?: boolean;
  /** Tanggal papan peringkat yang bisa dibuka dari hasil ini. */
  boardDate?: string | null;
  share?: ShareInfo | null;
  /** Mendarat mulus atau mendapat bintang, jadi diiringi jingle. */
  isTriumph?: boolean;
}

/** Misi jalur belajar yang memberi bintang. */
const isLesson = ({ id }: Scenario) => PATH.includes(id);
const nameOf = (id: string | null) => SCENARIOS.find((scenario) => scenario.id === id)?.name;

export function crashReport(scenario: Scenario, { reason, cause, isStalled }: Extract<SimEvent, { type: 'crash' }>, isFinished: boolean): FlightReport {
  const outcome = isLesson(scenario) && !isFinished ? { stars: 0, gained: 0, unlocked: null } : null;
  return { title: 'Kecelakaan', text: `${reason}.`, body: [{ type: 'rewards', outcome }, { type: 'tip', text: crashTip(cause, isStalled) }] };
}

/** Misi yang selesai di udara, tanpa pendaratan. */
export function finishedReport(scenario: Scenario, progress: Progress): FlightReport {
  const done = progress.complete(scenario.id, { stars: MAX_STARS });
  return {
    isTriumph: isLesson(scenario),
    title: scenario.isTour ? 'Wisata selesai' : 'Pelajaran selesai', text: scenario.finish ?? '',
    body: [{ type: 'rewards', outcome: isLesson(scenario) ? done : null, unlockedName: nameOf(done.unlocked) }],
  };
}

export interface LandedFlight {
  scenario: Scenario;
  result: LandingResult;
  /** Penjelasan langkah wajib yang dilewati, atau null. */
  missed: string | null;
}

export function landingReport(flight: LandedFlight, progress: Progress, world: World): FlightReport {
  const { scenario, result, missed } = flight, { target, date } = scenario;
  const isNewStamp = progress.landed(result), airport = result.code ? world.airport(result.code).name : undefined;
  const isOnTarget = Boolean(target && result.isOnRunway && result.code === target.airport && !missed);
  const place = { airport, isOnTarget, stampName: isNewStamp ? airport : undefined };
  return scenario.id === DAILY_ID && date ? dailyReport(flight, date, progress, place) : missionReport(flight, progress, place);
}

/** Mendarat di landasan dengan nilai setara dua bintang atau lebih. */
const isSmooth = ({ isOnRunway, total }: LandingResult) => isOnRunway && starsFor(total) >= 2;

interface LandingPlace { airport?: string; stampName?: string; isOnTarget: boolean }

const landed = (result: LandingResult, text: string, rewards: Omit<Rewards, 'type'>) => ({
  title: result.verdict, text, canContinue: true, isTriumph: isSmooth(result),
  body: [{ type: 'rewards', ...rewards }, { type: 'tip', text: result.tip }, { type: 'grades', result }] satisfies DialogPart[],
});

function dailyReport({ scenario, result }: LandedFlight, date: string, progress: Progress, { airport, stampName, isOnTarget }: LandingPlace): FlightReport {
  if (!isOnTarget) return landed(result, 'Mendarat di landasan tujuan untuk mencatat nilai hari ini.', { outcome: null, stampName, streak: 0 });
  const { isBest, isNewDay, streak } = progress.recordDaily(date, result.total);
  const text = isBest ? 'Nilai terbaikmu hari ini.' : `Nilai terbaik hari ini tetap ${progress.dailyBest(date)}.`;
  return {
    ...landed(result, text, { outcome: null, stampName, streak: isNewDay ? streak : 0 }),
    boardDate: isLeaderboardAvailable() ? date : null, share: shareInfo(scenario, result, { airport, isRated: true, streak }),
  };
}

function missionReport({ scenario, result, missed }: LandedFlight, progress: Progress, { airport, stampName, isOnTarget }: LandingPlace): FlightReport {
  const isRated = isLesson(scenario) && isOnTarget;
  const stars = isRated ? starsFor(result.total) : 0;
  const done = progress.complete(scenario.id, { stars, score: missed ? null : result.total });
  const text = missed ?? (done.isBest ? 'Nilai terbaikmu untuk penerbangan ini.' : '');
  return {
    ...landed(result, text, { outcome: isLesson(scenario) && scenario.target ? done : null, unlockedName: nameOf(done.unlocked), stampName }),
    isTriumph: stars > 0 || (!missed && isSmooth(result)), share: shareInfo(scenario, result, { airport, isRated }),
  };
}
