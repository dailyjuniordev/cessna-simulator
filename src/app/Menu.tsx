/** Menu utama: halaman awal dengan satu penerbangan, daftar misi per kategori, dan pengaturan. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { SCENARIOS } from '../config/scenarios.ts';
import { DAILY_ID } from '../game/daily.ts';
import { useGame, useSetup, useUi } from './gameContext.ts';
import { Home } from './Home.tsx';
import { GearIcon, Glyph } from './icons.tsx';
import { MISSION_TABS, MissionList, tabOf } from './MissionList.tsx';
import type { MissionTab } from './MissionList.tsx';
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
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);

  useEffect(() => { if (isVisible) { opener.current = null; setView('home'); } }, [isVisible]);

  const focus = (selector: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true }));
  const scrollToTop = () => { root.current!.scrollTop = 0; root.current!.querySelector('.scroll-area')?.scrollTo({ top: 0 }); };
  /** Buka halaman lain dan ingat tombol asalnya, supaya fokus kembali ke sana saat pemain kembali. */
  const open = (next: MenuView, from: string) => {
    opener.current = from;
    setView(next);
    scrollToTop();
    focus('#menu-title');
  };
  const goHome = () => {
    setView('home');
    scrollToTop();
    if (opener.current) focus(opener.current);
  };
  const openMissions = (next: MissionTab, from: string) => { setTab(next); open('missions', from); };
  const openDaily = () => openMissions('daily', game.pick(DAILY_ID) ? '#home-missions' : '#home-daily');

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || view === 'home') return;
    event.preventDefault();
    goHome();
  };
  const onTabKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = tabAfter(TAB_IDS, tab, event.key);
    if (!next) return;
    event.preventDefault();
    setTab(next);
    scrollToTop();
    focus(`#tab-${next}`);
  };
  const picked = settings.scenario === DAILY_ID ? game.setup.daily : SCENARIOS.find((item) => item.id === settings.scenario);

  return (
    <section id="menu" className={`paper view-${view}`} ref={root} hidden={!isVisible} onKeyDown={onKeyDown}>
      <header>
        {view === 'home' ? (
          <div className="menu-top">
            <p className="brand"><img src="logo.svg" alt="Mengudara" /></p>
            <div className="menu-actions">
              <button type="button" className="icon-button" aria-label="Buku log" title="Buku log" onClick={() => game.showLogbook()}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm1 3v12h2V6zm5 2v2h5V8zm0 4v2h5v-2z" /></svg>
              </button>
              <button id="home-settings" type="button" className="icon-button" aria-label="Pengaturan" title="Pengaturan" onClick={() => open('settings', '#home-settings')}><GearIcon /></button>
            </div>
          </div>
        ) : (
          <div className="menu-top menu-back">
            <button type="button" className="icon-button" aria-label="Kembali" title="Kembali" onClick={goHome}><Glyph name="back" /></button>
            <h1 id="menu-title" tabIndex={-1}>{view === 'missions' ? 'Pilih penerbangan' : 'Pengaturan'}</h1>
          </div>
        )}
        {view === 'missions' && (
          <div className="menu-tabs" role="tablist" aria-label="Kategori penerbangan" onKeyDown={onTabKey}>
            {MISSION_TABS.map(([id, label]) => (
              <button key={id} id={`tab-${id}`} type="button" role="tab" aria-selected={tab === id} aria-controls="panel-missions" tabIndex={tab === id ? 0 : -1} onClick={() => { setTab(id); scrollToTop(); }}>{label}</button>
            ))}
          </div>
        )}
      </header>
      {view === 'home' && <Home onDaily={openDaily} onMissions={() => openMissions(tabOf(settings.scenario), '#home-missions')} onRealism={() => open('settings', '#home-realism')} />}
      {view === 'missions' && (
        <>
          <div className="scroll-area"><div id="panel-missions" role="tabpanel" aria-labelledby={`tab-${tab}`} className="menu-panel"><MissionList tab={tab} /></div></div>
          <footer><button id="fly" type="button" className="primary" onClick={() => game.fly()}><span>Terbang</span><small>{picked?.name}</small></button></footer>
        </>
      )}
      {view === 'settings' && <div className="scroll-area"><div className="menu-panel"><Settings /></div></div>}
    </section>
  );
}
