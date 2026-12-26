/** Halaman awal: logo dan misi yang siap diterbangkan di atas pemandangan, dengan kartu peta dan tantangan harian. */
import { REALISM } from '../config/assists.ts';
import { WEATHER } from '../config/weather.ts';
import { clock } from '../core/format.ts';
import { isLeaderboardAvailable } from '../core/leaderboard.ts';
import { DAILY_ID } from '../game/daily.ts';
import type { Progress } from '../game/Progress.ts';
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { AuthorLink } from './AuthorLink.tsx';
import { useGame, useSetup } from './gameContext.ts';
import { Glyph, MissionIcon } from './icons.tsx';
import { MapThumb } from './MapOverview.tsx';
import { Stars } from './Stars.tsx';

function missionLabel(id: string, progress: Progress) {
  if (id !== progress.next) return 'Pilihanmu';
  return progress.pathDone ? 'Lanjut di sini' : 'Mulai di sini';
}

interface HomeProps { onDaily: () => void; onMissions: () => void; onRealism: () => void }

export function Home({ onDaily, onMissions, onRealism }: HomeProps) {
  const game = useGame(), { settings } = useSetup();
  const { progress, setup } = game, { daily, scenario } = setup;
  const weather = typeof scenario.weather === 'string' ? WEATHER[scenario.weather] : scenario.weather;
  const isDailyOpen = setup.isOpen(DAILY_ID), best = progress.dailyBest(daily.date);

  return (
    <>
      <div className="home-main menu-cover">
        <div className="home-brand">
          <h1 className="home-logo"><img src="logo.svg" alt="Mengudara" /></h1>
          <p className="home-tagline">Jelajahi Pulau Jawa dari udara.</p>
        </div>
        <div className="home-mission">
          <p className="menu-label">{missionLabel(scenario.id, progress)}</p>
          <div className="home-title"><MissionIcon id={scenario.id} /><h2>{scenario.name}</h2></div>
          <p className="home-summary">{scenario.summary}</p>
          <dl className="home-facts">
            <div><dt>Jam</dt><dd>{clock(scenario.hour)}</dd></div>
            <div><dt>Cuaca</dt><dd>{weather.label}</dd></div>
            {scenario.minutes && <div><dt>Lama</dt><dd>{`${scenario.minutes} menit`}</dd></div>}
          </dl>
          <button id="fly" type="button" className="primary" onClick={() => game.fly()}>Terbang</button>
          <button id="home-realism" type="button" onClick={onRealism}>Realisme: <b>{REALISM[settings.realism].label}</b><Glyph name="pencil" /></button>
        </div>
      </div>
      <nav className="home-cards" aria-label="Penerbangan lain">
        <button id="home-missions" type="button" onClick={onMissions}>
          <MapThumb />
          <b>Pilih misi</b>
          <small>{`${progress.pathDone}/${PATH.length} misi`}<span><Stars count={1} max={1} className="stars solo" />{` ${progress.starTotal}/${PATH.length * MAX_STARS}`}</span></small>
        </button>
        <div className="home-day">
          <button id="home-daily" type="button" className={isDailyOpen ? undefined : 'locked'} onClick={onDaily}>
            <Glyph name={isDailyOpen ? 'sun' : 'lock'} />
            <b>Tantangan hari ini</b>
            <small>{isDailyOpen ? daily.conditions[0] : 'Terbuka setelah Mendarat di Halim'}</small>
            {isDailyOpen && <span className="daily-best">{best === null ? 'Belum dimainkan' : `Nilaimu ${best}`}</span>}
          </button>
          {isLeaderboardAvailable() && <button id="home-board" type="button" onClick={() => game.showLeaderboard(daily.date)}><Glyph name="trophy" />Papan peringkat</button>}
        </div>
      </nav>
      <p className="home-author">Dibuat oleh <AuthorLink /></p>
    </>
  );
}
