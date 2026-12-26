/** Angka utama, toolbar, label peringatan, kotak tugas, pesan singkat, dan checklist di atas pemandangan. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { isPhone, isTouchDevice } from '../core/device.ts';
import type { DrawerName } from '../game/uiState.ts';
import { VIEWS } from '../render/CameraRig.ts';
import { CanvasSlot } from './CanvasSlot.tsx';
import { CloseDrawer } from './CloseDrawer.tsx';
import { Deck } from './Deck.tsx';
import { useGame, useUi } from './gameContext.ts';
import { Glyph } from './icons.tsx';
import type { GlyphName } from './icons.tsx';
import { SystemsDrawer } from './SystemsDrawer.tsx';

/** Lama kotak tugas tampil penuh sebelum mengecil di layar sentuh. */
const TASK_FULL_MS = 6000;
const DRAWERS: readonly string[] = ['map', 'systems', 'checklist'] satisfies DrawerName[];

/** Lapisan penerbangan di atas pemandangan; tersembunyi di menu. */
export function Flight() {
  const isHidden = useUi((state) => state.mode === 'menu' || state.mode === 'replay');
  return (
    <main id="flight" hidden={isHidden}>
      <Topbar /><Chips /><Task /><Alert />
      <MapDrawer /><SystemsDrawer /><ChecklistDrawer />
      <Deck />
    </main>
  );
}

/** Peta bergerak; ketuk bandara untuk menjadikannya tujuan. */
function MapDrawer() {
  const game = useGame(), isOpen = useUi((state) => state.drawer === 'map');
  return (
    <aside id="map" className="drawer" hidden={!isOpen}>
      <CloseDrawer name="map" />
      <CanvasSlot canvas={game.canvases.map} />
      <div className="map-tools">
        <button type="button" aria-label="Perbesar peta" onClick={() => game.map.zoom(0.6)}>+</button>
        <button type="button" aria-label="Perkecil peta" onClick={() => game.map.zoom(1.6)}>−</button>
      </div>
    </aside>
  );
}

function Topbar() {
  const game = useGame();
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);
  return <div id="topbar" ref={root}><Readout /><Toolbar /></div>;
}

function Readout() {
  const flight = useUi((state) => state.flight), wind = useUi((state) => state.wind);
  // Realistis di kokpit: baca dari instrumen. Di HP yang instrumennya tertutup, angka tetap tampil.
  const isHidden = useUi((state) => state.view === 'cockpit' && state.isRealistic && state.isPanelShown);
  const climb = flight?.climbFpm ?? 0;
  return (
    <dl id="readout" hidden={isHidden}>
      <div><dt>Knot</dt><dd id="r-speed">{flight?.speedKt ?? 0}</dd></div>
      <div><dt>Kaki</dt><dd id="r-altitude">{(flight?.altitudeFt ?? 0).toLocaleString('id-ID')}</dd></div>
      <div><dt>Arah</dt><dd id="r-heading">{String(flight?.headingDeg ?? 0).padStart(3, '0')}</dd></div>
      <div><dt>Naik/mnt</dt><dd id="r-climb" data-trend={climb > 100 ? 'up' : climb < -100 ? 'down' : ''}>{`${climb > 0 ? '▲' : climb < 0 ? '▼' : ''}${Math.abs(climb)}`}</dd></div>
      <div id="r-wind-box" className={wind?.isGusty ? 'gusty' : undefined} aria-label={wind?.ariaLabel ?? 'Angin tenang'} title="Angin: arah datang/kecepatan. Panah menunjuk ke mana angin bertiup, relatif terhadap hidung pesawat">
        <dt id="r-wind-label">{wind?.label ?? 'Angin'}</dt>
        <dd>
          <span id="r-wind-arrow" className="wind-arrow" aria-hidden="true" hidden={!wind || wind.isCalm} style={{ transform: `rotate(${wind?.towardDeg ?? 0}deg)` }}>↑</span>
          <span id="r-wind">{wind?.text ?? 'Tenang'}</span>
        </dd>
      </div>
    </dl>
  );
}

/** Alat penerbangan, tampilan, lalu jeda. Rata kanan, jadi Kamera dan Jeda tidak bergeser saat Instrumen muncul. */
export function Toolbar() {
  const game = useGame();
  const view = useUi((state) => state.view), showInstruments = useUi((state) => state.showInstruments);
  const drawer = useUi((state) => state.drawer), hintAction = useUi((state) => state.task?.action ?? null);
  const camera = VIEWS.find((item) => item.id === view)?.label ?? '';

  const button = (action: string, icon: GlyphName, label: string, title: string, props: { id?: string; hidden?: boolean; pressed?: boolean; name?: string } = {}) => {
    const { pressed, name, ...rest } = props;
    return (
      <button type="button" {...rest} title={title} aria-label={name} className={action === hintAction ? 'hint' : undefined}
        aria-pressed={pressed ?? (DRAWERS.includes(action) ? drawer === action : undefined)} onClick={() => game.act(action)}>
        <Glyph name={icon} /><span>{label}</span>
      </button>
    );
  };
  return (
    <nav id="toolbar" aria-label="Alat penerbangan">
      <div>
        {button('map', 'map', 'Peta', 'Peta (N)')}
        {button('checklist', 'checklist', 'Checklist', 'Checklist (C)')}
        {button('systems', 'switches', 'Sistem', 'Saklar dan autopilot (X)')}
      </div>
      <div>
        {button('instruments', 'gauge', 'Instrumen', 'Instrumen di kamera luar (I)', { id: 'instruments-button', hidden: view === 'cockpit', pressed: showInstruments })}
        {button('nextView', 'camera', camera, 'Ganti kamera (V)', { id: 'view-button', name: `Kamera: ${camera}` })}
      </div>
      <div>{button('pause', 'pause', 'Jeda', 'Jeda, kontrol, dan pengaturan (Esc)')}</div>
    </nav>
  );
}

/** Chip status. Di HP, chip Rem parkir selalu ada dan menjadi tombolnya, menggantikan tombol Parkir di dek. */
function Chips() {
  const game = useGame();
  const chips = useUi((state) => state.chips), parkingBrake = useUi((state) => state.parkingBrake);
  const isHint = useUi((state) => state.task?.action === 'parkingBrake');
  const phone = isPhone();
  const shown = phone ? chips.filter((chip) => chip.label !== 'Rem parkir') : chips;
  const brakeLevel = chips.find((chip) => chip.label === 'Rem parkir')?.level;
  return (
    <div id="chips" aria-live="polite">
      {phone && (
        <button type="button" id="parking-chip" data-focus="parkingBrake" aria-pressed={parkingBrake}
          className={[brakeLevel, isHint ? 'hint' : ''].filter(Boolean).join(' ') || undefined} onClick={() => game.act('parkingBrake')}>Rem parkir</button>
      )}
      {shown.map((chip) => <span key={chip.label} className={chip.level || undefined}>{chip.label}</span>)}
    </div>
  );
}

/** Kotak tugas; di tablet mengecil jadi satu baris setelah beberapa detik. Di HP teks tetap utuh. Ketuk untuk mengecilkan atau membuka. */
function Task() {
  const task = useUi((state) => state.task);
  const isTouch = isTouchDevice(), phone = isPhone();
  const [isCollapsed, setCollapsed] = useState(false);
  useEffect(() => { setCollapsed(false); }, [task?.count, task?.text]);
  useEffect(() => {
    if (!isTouch || phone || isCollapsed || !task) return;
    const timer = setTimeout(() => setCollapsed(true), TASK_FULL_MS);
    return () => clearTimeout(timer);
  }, [isTouch, phone, isCollapsed, task]);
  return (
    <div key={`${task?.count} ${task?.text}`} id="task" hidden={!task} className={isTouch && isCollapsed ? 'collapsed' : undefined} onClick={() => setCollapsed(!isCollapsed)}>
      <span id="task-count">{task?.count}</span>
      <div><p id="task-text">{task?.text}</p><p id="task-keys" hidden={!task?.keys}>{task?.keys}</p></div>
    </div>
  );
}

function Alert() {
  const alert = useUi((state) => state.alert);
  return <div key={alert?.id} id="alert" role="alert" hidden={!alert}>{alert?.text}</div>;
}

function ChecklistDrawer() {
  const game = useGame(), checklist = useUi((state) => state.checklist), isOpen = useUi((state) => state.drawer === 'checklist');
  const list = useRef<HTMLUListElement>(null);
  // Laci pendek (HP): tampilkan sebanyak mungkin butir yang belum beres, dengan butir pertama tetap terlihat.
  useLayoutEffect(() => {
    const pending = [...(list.current?.querySelectorAll('li:not(.ok)') ?? [])];
    pending.at(-1)?.scrollIntoView({ block: 'nearest' });
    pending[0]?.scrollIntoView({ block: 'nearest' });
  }, [checklist]);
  const done = checklist?.items.filter((item) => item.ok).length ?? 0;
  return (
    <aside id="checklist" className="drawer" hidden={!isOpen}>
      <CloseDrawer name="checklist" />
      {checklist && (
        <>
          <h3>{checklist.name}<span className="check-count">{`${done}/${checklist.items.length}`}</span></h3>
          <ul ref={list}>
            {checklist.items.map((item) => <li key={item.label} className={item.ok ? 'ok' : undefined}>{item.label}<span>{item.want}</span></li>)}
          </ul>
          <nav className="check-pages" aria-label="Pilih checklist">
            <button type="button" aria-label="Checklist sebelumnya" disabled={checklist.index === 0} onClick={() => game.act('checklistPrevious')}>‹</button>
            <span>{`${checklist.index + 1} dari ${checklist.count}`}</span>
            <button type="button" aria-label="Checklist berikutnya" disabled={checklist.index === checklist.count - 1} onClick={() => game.act('checklistNext')}>›</button>
          </nav>
        </>
      )}
    </aside>
  );
}
