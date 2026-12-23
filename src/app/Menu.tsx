/** Menu utama: pilih penerbangan, tingkat realisme, dan kualitas grafis. */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { MouseEvent } from 'react';
import { REALISM } from '../config/assists.ts';
import { SCENARIOS, START_PLACES } from '../config/scenarios.ts';
import type { Scenario } from '../config/scenarios.ts';
import { WEATHER } from '../config/weather.ts';
import { clock } from '../core/format.ts';
import { install, installState } from '../core/pwa.ts';
import { load, save } from '../core/storage.ts';
import { DAILY_ID } from '../game/daily.ts';
import type { FreeFlight } from '../game/FlightSetup.ts';
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { KEY_SENSITIVITY } from '../input/bindings.ts';
import { useGame, useSetup, useUi } from './gameContext.ts';
import { GraphicsPicker } from './Graphics.tsx';
import { MissionIcon, PlaneIcon, ScribbleArrow } from './icons.tsx';
import { Segments, labelled } from './Segments.tsx';
import { Stars } from './Stars.tsx';

const pathOrder = (scenario: Scenario) => (PATH.includes(scenario.id) ? PATH.indexOf(scenario.id) : PATH.length);
const ORDERED = [...SCENARIOS].sort((a, b) => pathOrder(a) - pathOrder(b));

/** Goyangkan kartu misi yang masih terkunci. */
function nudge(event: MouseEvent<HTMLElement>) {
  const node = event.currentTarget;
  node.classList.remove('nudge');
  void node.offsetWidth;
  node.classList.add('nudge');
}

export function Menu() {
  const game = useGame();
  const isVisible = useUi((state) => state.mode === 'menu');
  const { settings } = useSetup();
  const root = useRef<HTMLElement>(null), intro = useRef<HTMLDetailsElement>(null);
  const [isBriefing, setBriefing] = useState(() => load('briefing', true));
  const { canInstall } = useSyncExternalStore(installState.subscribe, installState.get);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);

  useEffect(() => {
    if (!isVisible) return;
    setBriefing(load('briefing', true));
    intro.current!.open = !load('flown', false);
  }, [isVisible]);

  const choose = (id: string) => (event: MouseEvent<HTMLElement>) => { if (!game.pick(id)) nudge(event); };
  const picked = settings.scenario === DAILY_ID ? game.setup.daily : SCENARIOS.find((item) => item.id === settings.scenario);

  return (
    <section id="menu" className="paper" ref={root} hidden={!isVisible}>
      <header>
        <div className="menu-top">
          <p className="brand"><span className="brand-mark"><PlaneIcon /></span>Langit Priangan</p>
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
        <h1 className="hero">
          Terbangkan <mark><span className="glyph"><PlaneIcon /></span>pesawat latih</mark> di atas{' '}
          <mark><span className="glyph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 20 9 7l4 6 2-3 7 10z" /></svg></span>Jawa Barat</mark> yang sebenarnya.
        </h1>
      </header>
      <div className="scroll-area">
        <details id="intro" ref={intro}>
          <summary><h2>Cara bermain</h2></summary>
          <ol>
            <li>Pilih penerbangan. Baru pertama kali? Mulai dari <b>Terbang perdana</b>.</li>
            <li>Pilih realisme. <b>Santai</b> paling mudah untuk pemula.</li>
            <li>Tekan <b>Terbang</b>, lalu ikuti kotak tugas di atas layar. Kotak itu juga menyebut tombol yang dipakai.</li>
          </ol>
          <div className="intro-actions">
            <button type="button" onClick={() => game.showControls()}>Lihat kontrol</button>
            <label>
              <input type="checkbox" checked={isBriefing} onChange={(event) => { setBriefing(event.target.checked); save('briefing', event.target.checked); }} /> Briefing sebelum terbang
            </label>
          </div>
        </details>
        <DailyCard isChecked={settings.scenario === DAILY_ID} onClick={choose(DAILY_ID)} />
        <LearningPath />
        <div id="scenarios" role="radiogroup" aria-label="Pilih penerbangan">
          {ORDERED.map((scenario) => <ScenarioCard key={scenario.id} scenario={scenario} isChecked={scenario.id === settings.scenario} onClick={choose(scenario.id)} />)}
        </div>
        {!game.progress.isAllUnlocked && <button type="button" className="link-button" onClick={() => game.unlockAll()}>Sudah mahir? Buka semua misi</button>}
        {settings.scenario === 'bebas' && <FreeFields />}
        <fieldset id="realism">
          <legend>Realisme</legend>
          <Segments options={labelled(REALISM)} value={settings.realism} onPick={(realism) => game.configure({ realism })} />
          <p className="note">{REALISM[settings.realism].note}</p>
          {REALISM[settings.realism].autoTrim && (
            <label className="option-toggle">
              <input type="checkbox" checked={settings.autoTrim} onChange={(event) => game.configure({ autoTrim: event.target.checked })} />
              <span>Trim otomatis <small>Lepas stik dan kecepatan ditahan. Matikan untuk mengatur trim sendiri.</small></span>
            </label>
          )}
        </fieldset>
        <fieldset id="keys" className="keyboard-only">
          <legend>Kepekaan keyboard</legend>
          <Segments options={labelled(KEY_SENSITIVITY)} value={settings.keys} onPick={(keys) => game.configure({ keys })} />
          <p className="note">{(KEY_SENSITIVITY[settings.keys] ?? KEY_SENSITIVITY.normal).note}</p>
        </fieldset>
        <fieldset id="quality">
          <legend>Grafis</legend>
          <GraphicsPicker />
        </fieldset>
        <details id="credits">
          <summary>Sumber data</summary>
          <p>Medan: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. Organisasi pengelola program Copernicus tidak bertanggung jawab atas penggunaan data ini.</p>
          <p>Tutupan lahan: © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.</p>
          <p>Bandara dan navaid: <a href="https://ourairports.com/data/">OurAirports</a>. Posisi gedung, rumah, dan pohon dibuat acak. Bukan untuk navigasi atau pelatihan sungguhan.</p>
        </details>
      </div>
      <footer>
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
  const isLocked = !progress.isDailyUnlocked;
  const daily = setup.daily, best = progress.dailyBest(daily.date), streak = progress.streak(daily.date);
  const day = new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
  return (
    <button type="button" role="radio" className={`daily-card${isLocked ? ' locked' : ''}`} aria-checked={isChecked} aria-disabled={isLocked} onClick={onClick}>
      <span className="daily-top"><b>Tantangan hari ini</b><span className="daily-streak">{streak ? `🔥 ${streak} hari` : day}</span></span>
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
