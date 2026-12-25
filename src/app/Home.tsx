/** Halaman awal menu: satu penerbangan yang siap dimainkan, lalu jalan ke tantangan harian dan daftar misi. */
import { REALISM } from '../config/assists.ts';
import { SCENARIOS } from '../config/scenarios.ts';
import { WEATHER } from '../config/weather.ts';
import { clock } from '../core/format.ts';
import { isLeaderboardAvailable } from '../core/leaderboard.ts';
import { DAILY_ID } from '../game/daily.ts';
import type { FreeFlight } from '../game/FlightSetup.ts';
import type { Progress } from '../game/Progress.ts';
import { PATH } from '../game/Progress.ts';
import { useGame, useSetup } from './gameContext.ts';
import { Glyph, MissionIcon } from './icons.tsx';
import type { GlyphName } from './icons.tsx';
import { Stars } from './Stars.tsx';

const freeSummary = ({ runway, weather, hour }: FreeFlight) => `${runway.replace(' ', ' landasan ')}, ${WEATHER[weather].label.toLowerCase()}, pukul ${clock(hour)}.`;

function heroLabel(id: string, progress: Progress) {
  if (id !== progress.next) return 'Pilihanmu';
  return progress.pathDone ? 'Lanjut di sini' : 'Mulai di sini';
}

interface HomeProps { onDaily: () => void; onMissions: () => void; onRealism: () => void }

export function Home({ onDaily, onMissions, onRealism }: HomeProps) {
  const game = useGame(), { settings } = useSetup();
  const { progress, setup } = game, { daily } = setup;
  const isDaily = settings.scenario === DAILY_ID;
  const picked = isDaily ? daily : SCENARIOS.find((item) => item.id === settings.scenario) ?? SCENARIOS[0];
  const stars = PATH.includes(picked.id) ? progress.stars(picked.id) : 0;
  const best = progress.dailyBest(daily.date), streak = progress.streak(daily.date);
  const isDailyOpen = setup.isOpen(DAILY_ID);
  const dailyNote = !isDailyOpen ? 'Terbuka setelah Mendarat di Halim'
    : [best === null ? 'Belum dimainkan' : `Nilaimu ${best}`, streak > 1 && `${streak} hari berturut-turut`].filter(Boolean).join(' · ');

  return (
    <>
      <div className="home-flight">
        <p className="menu-label">{heroLabel(picked.id, progress)}</p>
        <div className="home-title"><MissionIcon id={picked.id} /><h1>{picked.name}</h1></div>
        <p className="home-summary">{picked.id === 'bebas' ? freeSummary(settings.free) : picked.summary}</p>
        <button id="fly" type="button" className="primary" onClick={() => game.fly()}>Terbang</button>
        <div className="home-meta">
          {stars > 0 && <Stars count={stars} />}
          {picked.minutes && <span>{`${picked.minutes} menit`}</span>}
          <button id="home-realism" type="button" onClick={onRealism}>Realisme: <b>{REALISM[settings.realism].label}</b><Glyph name="pencil" /></button>
        </div>
      </div>
      <nav className="home-links" aria-label="Penerbangan lain">
        {!isDaily && <HomeLink id="home-daily" icon={isDailyOpen ? 'sun' : 'lock'} title="Tantangan hari ini" note={dailyNote} onClick={onDaily} />}
        {isDaily && isLeaderboardAvailable() && <HomeLink id="home-board" icon="sun" title="Papan peringkat" note={dailyNote} onClick={() => game.showLeaderboard(daily.date)} />}
        <HomeLink id="home-missions" icon="map" title="Pilih penerbangan lain" note="Belajar, wisata, atau terbang bebas" onClick={onMissions} />
      </nav>
    </>
  );
}

function HomeLink({ id, icon, title, note, onClick }: { id: string; icon: GlyphName; title: string; note: string; onClick: () => void }) {
  return (
    <button id={id} type="button" onClick={onClick}>
      <Glyph name={icon} />
      <span><b>{title}</b><small>{note}</small></span>
      <Glyph name="next" />
    </button>
  );
}
