/** Menu utama dengan dua tab: Terbang untuk memilih penerbangan, Pengaturan untuk realisme, kontrol, grafis, dan suara. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { REALISM } from '../config/assists.ts';
import { SCENARIOS, START_PLACES } from '../config/scenarios.ts';
import type { Scenario } from '../config/scenarios.ts';
import { WEATHER } from '../config/weather.ts';
import { clock } from '../core/format.ts';
import { install, installState } from '../core/pwa.ts';
import { load } from '../core/storage.ts';
import { isLeaderboardAvailable } from '../core/leaderboard.ts';
import { DAILY_ID } from '../game/daily.ts';
import type { FreeFlight } from '../game/FlightSetup.ts';
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { useGame, useSetup, useUi } from './gameContext.ts';
import { GearIcon, Glyph, MissionIcon, PlaneIcon, ScribbleArrow } from './icons.tsx';
import { Settings } from './Settings.tsx';
import { Stars } from './Stars.tsx';
import { tabAfter } from './tabs.ts';

const PATH_SCENARIOS = PATH.map((id) => SCENARIOS.find((scenario) => scenario.id === id)!).filter(Boolean);
const FREE_SCENARIOS = SCENARIOS.filter((scenario) => scenario.id === 'bebas');
const OTHER_SCENARIOS = SCENARIOS.filter((scenario) => !PATH.includes(scenario.id) && !scenario.isTour && scenario.id !== 'bebas');
const TOUR_SCENARIOS = SCENARIOS.filter((scenario) => scenario.isTour);

/** Goyangkan kartu misi yang masih terkunci. */
function nudge(event: MouseEvent<HTMLElement>) {
  const node = event.currentTarget;
  node.classList.remove('nudge');
  void node.offsetWidth;
  node.classList.add('nudge');
}

type MenuTab = 'play' | 'settings';
const TABS: ReadonlyArray<readonly [MenuTab, string]> = [['play', 'Terbang'], ['settings', 'Pengaturan']];
const TAB_IDS = TABS.map(([id]) => id);

export function Menu() {
  const game = useGame();
  const isVisible = useUi((state) => state.mode === 'menu');
  const { settings } = useSetup();
  const root = useRef<HTMLElement>(null), intro = useRef<HTMLDetailsElement>(null), tabList = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<MenuTab>('play');
  const { canInstall } = useSyncExternalStore(installState.subscribe, installState.get);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);

  useEffect(() => {
    if (!isVisible) return;
    setTab('play');
    intro.current!.open = !load('flown', false);
  }, [isVisible]);

  const open = (next: MenuTab, focus = false) => {
    setTab(next);
    root.current!.querySelector('.scroll-area')?.scrollTo({ top: 0 });
    if (focus) requestAnimationFrame(() => tabList.current!.querySelector<HTMLElement>(`#tab-${next}`)?.focus());
  };
  const openRealism = () => {
    open('settings');
    requestAnimationFrame(() => {
      const group = root.current!.querySelector<HTMLElement>('#settings-flight');
      group?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      group?.classList.remove('flash'); void group?.offsetWidth; group?.classList.add('flash');
      group?.querySelector<HTMLElement>('.segments button[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  };
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = tabAfter(TAB_IDS, tab, event.key);
    if (!next) return;
    event.preventDefault();
    open(next, true);
  };

  const choose = (id: string) => (event: MouseEvent<HTMLElement>) => { if (!game.pick(id)) nudge(event); };
  const picked = settings.scenario === DAILY_ID ? game.setup.daily : SCENARIOS.find((item) => item.id === settings.scenario);
  const card = (scenario: Scenario) => <ScenarioCard key={scenario.id} scenario={scenario} isChecked={scenario.id === settings.scenario} onClick={choose(scenario.id)} />;

  return (
    <section id="menu" className="paper" ref={root} hidden={!isVisible}>
      <header>
        <div className="menu-top">
          <p className="brand"><img src="logo.svg" alt="Mengudara" /></p>
          <div className="menu-actions">
            {canInstall && (
              <button type="button" className="logbook-button" onClick={() => void install()}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v9.2l3.3-3.3 1.4 1.4L12 16l-5.7-5.7 1.4-1.4 3.3 3.3zM5 18h14v2H5z" /></svg>Pasang
              </button>
            )}
            <button type="button" className="logbook-button" onClick={() => game.showLogbook()}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 3v12h2V6zm5 2v2h5V8zm0 4v2h5v-2z" /></svg>Buku log
            </button>
          </div>
        </div>
        <div className="menu-tabs" role="tablist" aria-label="Menu" ref={tabList} onKeyDown={onTabKey}>
          {TABS.map(([id, label]) => (
            <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls={`panel-${id}`} tabIndex={tab === id ? 0 : -1} onClick={() => open(id)}>
              {id === 'play' ? <PlaneIcon /> : <GearIcon />}{label}
            </button>
          ))}
        </div>
        {tab === 'play' && (
          <h1 className="hero">
            Terbangkan <mark><span className="glyph"><PlaneIcon /></span>pesawat latih</mark> di atas{' '}
            <mark><span className="glyph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 20 9 7l4 6 2-3 7 10z" /></svg></span>Jawa Barat</mark> yang sebenarnya.
          </h1>
        )}
      </header>
      <div className="scroll-area">
        <div id="panel-play" role="tabpanel" aria-labelledby="tab-play" className="menu-panel" hidden={tab !== 'play'}>
          <details id="intro" ref={intro}>
            <summary><h2>Cara bermain</h2></summary>
            <ol>
              <li>Pilih penerbangan. Baru pertama kali? Mulai dari <b>Terbang perdana</b>.</li>
              <li>Pilih realisme di <b>Pengaturan</b>. <b>Santai</b> paling mudah untuk pemula.</li>
              <li>Tekan <b>Terbang</b>, lalu ikuti kotak tugas di atas layar. Kotak itu juga menyebut tombol yang dipakai.</li>
            </ol>
            <div className="intro-actions">
              <button type="button" onClick={() => game.showControls()}>Lihat kontrol</button>
            </div>
          </details>
          <DailyCard isChecked={settings.scenario === DAILY_ID} onClick={choose(DAILY_ID)} />
          {isLeaderboardAvailable() && <button type="button" className="link-button" onClick={() => game.showLeaderboard(game.setup.daily.date)}>Lihat papan peringkat hari ini</button>}
          <LearningPath />
          <div className="scenarios" role="radiogroup" aria-label="Jalur belajar">{PATH_SCENARIOS.map(card)}</div>
          {!game.progress.isAllUnlocked && <button type="button" className="link-button" onClick={() => game.unlockAll()}>Sudah mahir? Buka semua misi</button>}
          <h2 className="menu-label">Wisata</h2>
          <div className="scenarios" role="radiogroup" aria-label="Wisata">{TOUR_SCENARIOS.map(card)}</div>
          <h2 className="menu-label">Misi lain</h2>
          <div className="scenarios" role="radiogroup" aria-label="Misi lain">{OTHER_SCENARIOS.map(card)}</div>
          <h2 className="menu-label">Terbang bebas</h2>
          <div className="scenarios" role="radiogroup" aria-label="Terbang bebas">{FREE_SCENARIOS.map(card)}</div>
          {settings.scenario === 'bebas' && <FreeFields />}
        </div>
        <div id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" className="menu-panel" hidden={tab !== 'settings'}>
          <Settings />
        </div>
      </div>
      <footer>
        <button type="button" className="realism-chip" onClick={openRealism}>
          Realisme: <b>{REALISM[settings.realism].label}</b><span><Glyph name="pencil" /></span>
        </button>
        <button id="fly" type="button" className="primary" onClick={() => game.fly()}>
          <span>Terbang</span>
          <small>{picked ? `${picked.name}${picked.minutes ? ` · ${picked.minutes} menit` : ''}` : ''}</small>
        </button>
      </footer>
    </section>
  );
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
      <h2 className="menu-label">Jalur belajar</h2>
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
