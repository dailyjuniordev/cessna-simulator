/** Menu utama: halaman awal di atas pemandangan, daftar misi di samping peta, serta pengaturan. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { useGame, useSetup, useUi } from './gameContext.ts';
import { Home } from './Home.tsx';
import { GearIcon, Glyph } from './icons.tsx';
import { MissionList } from './MissionList.tsx';
import { MissionMap } from './MissionMap.tsx';
import { leadOf, MISSION_TABS, tabOf } from './missions.ts';
import type { MissionTab } from './missions.ts';
import { Settings } from './Settings.tsx';
import { tabAfter } from './tabs.ts';

type MenuView = 'home' | 'missions' | 'settings';
const TAB_IDS = MISSION_TABS.map(([id]) => id);

export function Menu() {
  const game = useGame();
  const isVisible = useUi((state) => state.mode === 'menu');
  const { settings } = useSetup();
  const root = useRef<HTMLElement>(null), opener = useRef<string | null>(null);
  const [view, setView] = useState<MenuView>('home');
  const [tab, setTab] = useState<MissionTab>('learn');

  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout()), cover = root.current!.querySelector('.menu-cover');
    game.hideScene(view === 'missions');
    game.layout();
    observer.observe(root.current!);
    if (cover) observer.observe(cover);
    return () => observer.disconnect();
  }, [game, view]);

  // Direset saat menu ditutup, supaya halaman lama tidak sempat terlihat ketika pemain kembali dari penerbangan.
  useEffect(() => { if (!isVisible) { opener.current = null; setView('home'); } }, [isVisible]);

  const focus = (selector: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
  const scrollToTop = () => root.current!.querySelectorAll('.menu-box, .scroll-area').forEach((node) => node.scrollTo({ top: 0 }));
  /** Buka halaman lain dan ingat tombol asalnya, supaya fokus kembali ke sana saat pemain kembali. */
  const open = (next: MenuView, from: string) => {
    opener.current = from;
    setView(next);
    focus('#menu-title');
  };
  const goHome = () => {
    setView('home');
    if (opener.current) focus(opener.current);
  };
  /** Buka tab dan pilihkan misinya, supaya tombol Terbang selalu sesuai dengan yang sedang dilihat. */
  const showTab = (next: MissionTab) => {
    setTab(next);
    if (tabOf(game.setup.settings.scenario) !== next) game.pick(leadOf(next, game.progress));
    scrollToTop();
  };
  const showCard = (id: string) => requestAnimationFrame(() => root.current?.querySelector(`#mission-${id}`)?.scrollIntoView({ block: 'nearest' }));
  const openMissions = (next: MissionTab, from: string) => { open('missions', from); showTab(next); showCard(game.setup.settings.scenario); };
  /** Kartu yang terkunci ikut "diketuk", supaya syarat membukanya terlihat. */
  const pickPin = (id: string) => {
    setTab(tabOf(id));
    showCard(id);
    if (!game.pick(id)) requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`#mission-${id}`)?.click());
  };

  /** Terbang bebas dari bandara yang diketuk di peta. Landasan yang sudah dipilih di bandara itu tidak diganti. */
  const pickAirport = (code: string) => {
    const { free } = game.setup.settings;
    setTab('free');
    if (!free.runway.startsWith(`${code} `)) game.configure({ free: { ...free, runway: `${code} ${game.world.airport(code).runways[0].low.id}` } });
    game.pick('bebas');
    scrollToTop();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || view === 'home') return;
    event.preventDefault();
    goHome();
  };
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = tabAfter(TAB_IDS, tab, event.key);
    if (!next) return;
    event.preventDefault();
    showTab(next);
    focus(`#tab-${next}`);
  };
  const { scenario } = game.setup;
  const back = <button type="button" className="icon-button" aria-label="Kembali" title="Kembali" onClick={goHome}><Glyph name="back" /></button>;
  const isTabOpen = tabOf(settings.scenario) === tab;

  return (
    <section id="menu" className={`paper view-${view}`} ref={root} hidden={!isVisible} onKeyDown={onKeyDown}>
      {view === 'home' && (
        <>
          <Home onDaily={() => openMissions('daily', '#home-daily')} onMissions={() => openMissions(tabOf(settings.scenario), '#home-missions')} onRealism={() => open('settings', '#home-realism')} />
          <div className="menu-actions">
            <button type="button" className="icon-button" aria-label="Buku log" title="Buku log" onClick={() => game.showLogbook()}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 3v12h2V6zm5 2v2h5V8zm0 4v2h5v-2z" /></svg>
            </button>
            <button id="home-settings" type="button" className="icon-button" aria-label="Pengaturan" title="Pengaturan" onClick={() => open('settings', '#home-settings')}><GearIcon /></button>
          </div>
        </>
      )}
      {view === 'missions' && <MissionMap onPick={pickPin} onAirport={pickAirport} />}
      {view === 'missions' && (
        <div className="menu-box menu-cover">
          <header>
            <div className="menu-back">{back}<h1 id="menu-title" tabIndex={-1}>Pilih misi</h1></div>
            <div className="menu-tabs" role="tablist" aria-label="Kategori misi" onKeyDown={onTabKey}>
              {MISSION_TABS.map(([id, label]) => (
                <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="panel-missions" tabIndex={tab === id ? 0 : -1} onClick={() => showTab(id)}>{label}</button>
              ))}
            </div>
          </header>
          <div className="scroll-area"><div key={tab} id="panel-missions" role="tabpanel" aria-labelledby={`tab-${tab}`} className="menu-panel"><MissionList tab={tab} /></div></div>
          <footer>
            <button id="fly" type="button" className="primary" disabled={!isTabOpen} onClick={() => game.fly()}>
              {isTabOpen ? <><span>Terbang</span><small>{scenario.name}</small></> : <span>Masih terkunci</span>}
            </button>
          </footer>
        </div>
      )}
      {view === 'settings' && (
        <div className="menu-box menu-cover">
          <header><div className="menu-back">{back}<h1 id="menu-title" tabIndex={-1}>Pengaturan</h1></div></header>
          <div className="scroll-area"><div className="menu-panel"><Settings /></div></div>
        </div>
      )}
    </section>
  );
}
