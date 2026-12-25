/** Daftar penerbangan per kategori: jalur belajar, tantangan harian, wisata, dan terbang bebas. */
import type { MouseEvent } from 'react';
import { SCENARIOS, START_PLACES } from '../config/scenarios.ts';
import type { Scenario } from '../config/scenarios.ts';
import { WEATHER } from '../config/weather.ts';
import { clock } from '../core/format.ts';
import { isLeaderboardAvailable } from '../core/leaderboard.ts';
import { DAILY_ID } from '../game/daily.ts';
import type { FreeFlight } from '../game/FlightSetup.ts';
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { useGame, useSetup } from './gameContext.ts';
import { Glyph, MissionIcon, ScribbleArrow } from './icons.tsx';
import { Stars } from './Stars.tsx';

export type MissionTab = 'learn' | 'daily' | 'tour' | 'free';
export const MISSION_TABS: ReadonlyArray<readonly [MissionTab, string]> = [['learn', 'Belajar'], ['daily', 'Harian'], ['tour', 'Wisata'], ['free', 'Bebas']];

const PATH_SCENARIOS = PATH.map((id) => SCENARIOS.find((scenario) => scenario.id === id)!).filter(Boolean);
const TOUR_SCENARIOS = SCENARIOS.filter((scenario) => scenario.isTour);
const FREE_SCENARIOS = SCENARIOS.filter((scenario) => scenario.id === 'bebas');
const EXTRA_SCENARIOS = SCENARIOS.filter((scenario) => !PATH.includes(scenario.id) && !scenario.isTour && scenario.id !== 'bebas');

/** Tab tempat sebuah misi berada. */
export function tabOf(id: string): MissionTab {
  if (id === DAILY_ID) return 'daily';
  if (id === 'bebas') return 'free';
  return TOUR_SCENARIOS.some((scenario) => scenario.id === id) ? 'tour' : 'learn';
}

/** Goyangkan kartu yang masih terkunci dan tampilkan syarat membukanya. */
function nudge(event: MouseEvent<HTMLElement>) {
  const node = event.currentTarget;
  node.parentElement?.querySelectorAll('.nudge').forEach((other) => other.classList.remove('nudge'));
  void node.offsetWidth;
  node.classList.add('nudge');
}

export function MissionList({ tab }: { tab: MissionTab }) {
  const game = useGame(), { settings } = useSetup();
  const choose = (id: string) => (event: MouseEvent<HTMLElement>) => { if (!game.pick(id)) nudge(event); };
  const group = (label: string, scenarios: Scenario[]) => (
    <div className="scenarios" role="radiogroup" aria-label={label}>
      {scenarios.map((scenario) => <ScenarioCard key={scenario.id} scenario={scenario} isChecked={scenario.id === settings.scenario} onClick={choose(scenario.id)} />)}
    </div>
  );
  switch (tab) {
    case 'learn': return (
      <>
        <LearningPath />
        {group('Jalur belajar', PATH_SCENARIOS)}
        {!game.progress.isAllUnlocked && <button type="button" className="link-button" onClick={() => game.unlockAll()}>Sudah mahir? Buka semua misi</button>}
        <h2 className="menu-label">Latihan tambahan</h2>
        {group('Latihan tambahan', EXTRA_SCENARIOS)}
      </>
    );
    case 'daily': return (
      <>
        <div role="radiogroup" aria-label="Tantangan harian"><DailyCard isChecked={settings.scenario === DAILY_ID} onClick={choose(DAILY_ID)} /></div>
        {isLeaderboardAvailable() && <button type="button" className="settings-button" onClick={() => game.showLeaderboard(game.setup.daily.date)}>Papan peringkat hari ini</button>}
      </>
    );
    case 'tour': return group('Wisata', TOUR_SCENARIOS);
    case 'free': return <>{group('Terbang bebas', FREE_SCENARIOS)}{settings.scenario === 'bebas' && <FreeFields />}</>;
  }
}

function DailyCard({ isChecked, onClick }: { isChecked: boolean; onClick: (event: MouseEvent<HTMLElement>) => void }) {
  const { progress, setup } = useGame();
  useSetup();
  const isLocked = !setup.isOpen(DAILY_ID);
  const daily = setup.daily, best = progress.dailyBest(daily.date), streak = progress.streak(daily.date);
  const day = new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <button type="button" role="radio" className={`daily-card${isLocked ? ' locked' : ''}`} aria-checked={isChecked} aria-disabled={isLocked} onClick={onClick}>
      <span className="daily-top"><b><Glyph name={isLocked ? 'lock' : 'sun'} />Tantangan hari ini</b><span className="daily-streak">{streak ? <><Glyph name="flame" />{streak} hari</> : day}</span></span>
      {isLocked ? (
        <span className="daily-text">Terbuka setelah dapat 1 bintang di Mendarat di Halim. Tiap hari ada bandara, cuaca, dan angin baru.</span>
      ) : (
        <>
          <span className="daily-text">{daily.summary}</span>
          <span className="daily-chips">{daily.conditions.slice(1).map((item) => <i key={item}>{item}</i>)}</span>
          <span className="daily-best">{best === null ? 'Belum dimainkan hari ini' : `Nilai terbaik hari ini: ${best}`}</span>
        </>
      )}
    </button>
  );
}

function LearningPath() {
  const { progress } = useGame();
  useSetup();
  const total = PATH.length * MAX_STARS;
  return (
    <div className="path-head">
      <p className="path-meta">
        <span>{`${progress.pathDone}/${PATH.length} misi`}</span>
        <span><Stars count={1} max={1} className="stars solo" />{` ${progress.starTotal}/${total}`}</span>
      </p>
      <div className="path-bar" aria-hidden="true" style={{ '--done': `${(progress.starTotal / total) * 100}%` } as React.CSSProperties} />
    </div>
  );
}

function ScenarioCard({ scenario, isChecked, onClick }: { scenario: Scenario; isChecked: boolean; onClick: (event: MouseEvent<HTMLElement>) => void }) {
  const { progress } = useGame();
  useSetup();
  const isLocked = !progress.isUnlocked(scenario.id), isPath = PATH.includes(scenario.id), best = progress.best(scenario.id);
  const before = SCENARIOS.find((item) => item.id === progress.previous(scenario.id));
  const summary = isLocked ? `Terkunci. Dapatkan 1 bintang di ${before?.name ?? 'misi sebelumnya'} dulu.` : best ? `${scenario.summary} Nilai terbaik ${best}.` : scenario.summary;
  return (
    <button type="button" role="radio" className={isLocked ? 'locked' : undefined} aria-checked={isChecked} aria-disabled={isLocked} onClick={onClick}>
      <MissionIcon id={scenario.id} />
      <b>{scenario.name}</b>
      <small>{scenario.minutes ? `${scenario.minutes} menit` : ''}{isPath && !isLocked && <Stars count={progress.stars(scenario.id)} />}</small>
      <span className="summary">{summary}</span>
      <em className="scribble" hidden={scenario.id !== progress.next}>
        <span>{progress.pathDone ? 'lanjut di sini!' : 'mulai di sini!'}</span>
        <ScribbleArrow />
      </em>
    </button>
  );
}

function FreeFields() {
  const game = useGame();
  const { free } = useSetup().settings;
  const change = (patch: Partial<FreeFlight>) => game.configure({ free: { ...free, ...patch } });
  return (
    <div id="free" className="fields">
      <label htmlFor="free-runway">Landasan
        <select id="free-runway" value={free.runway} onChange={(event) => change({ runway: event.target.value })}>
          {game.world.airports.map((airport) => (
            <optgroup key={airport.code} label={`${airport.name}, ${airport.city}`}>
              {airport.runways.flatMap(({ low, high }) => [low, high]).map((end) => (
                <option key={end.id} value={`${airport.code} ${end.id}`}>{`${airport.code} landasan ${end.id}`}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label htmlFor="free-place">Mulai
        <select id="free-place" value={free.place} onChange={(event) => change({ place: event.target.value as FreeFlight['place'] })}>
          {Object.entries(START_PLACES).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>
      <label htmlFor="free-weather">Cuaca
        <select id="free-weather" value={free.weather} onChange={(event) => change({ weather: event.target.value as FreeFlight['weather'] })}>
          {Object.entries(WEATHER).map(([id, weather]) => <option key={id} value={id}>{weather.label}</option>)}
        </select>
      </label>
      <label htmlFor="free-hour">Jam <output>{clock(free.hour)}</output>
        <input id="free-hour" type="range" min="5" max="22" step="0.5" value={free.hour} onChange={(event) => change({ hour: Number(event.target.value) })} />
      </label>
      <label htmlFor="free-fuel">Bahan bakar <output>{`${free.fuel} gal`}</output>
        <input id="free-fuel" type="range" min="5" max="53" step="1" value={free.fuel} onChange={(event) => change({ fuel: Number(event.target.value) })} />
      </label>
      <label htmlFor="free-passengers">Penumpang <output>{free.passengers}</output>
        <input id="free-passengers" type="range" min="0" max="3" step="1" value={free.passengers} onChange={(event) => change({ passengers: Number(event.target.value) })} />
      </label>
    </div>
  );
}
