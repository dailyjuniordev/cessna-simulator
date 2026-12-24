/** Dek bawah: panel instrumen, ditambah tuas gas, tombol, rudder, dan stik di layar sentuh. */
import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import { isPhone } from '../core/device.ts';
import { clamp } from '../core/math.ts';
import { CanvasSlot } from './CanvasSlot.tsx';
import { useGame, useUi } from './gameContext.ts';

/** Seret pada elemen; `onMove` menerima posisi 0–1 di dalam elemen, `onEnd` dipanggil saat jari diangkat. */
function useDrag(onMove: (x: number, y: number) => void, onEnd?: () => void) {
  const pointer = useRef<number | null>(null);
  const report = (event: ReactPointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    onMove((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  };
  const end = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.pointerId !== pointer.current) return;
    pointer.current = null;
    onEnd?.();
  };
  return {
    onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (pointer.current !== null) return;
      pointer.current = event.pointerId;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* pointer sintetis */ }
      event.preventDefault();
      report(event);
    },
    onPointerMove: (event: ReactPointerEvent<HTMLElement>) => { if (event.pointerId === pointer.current) report(event); },
    onPointerUp: end, onPointerCancel: end, onLostPointerCapture: end,
  };
}

const shape = (v: number) => Math.sign(v) * Math.abs(v) ** 1.4;

/** Tangani tombol untuk kontrol ini saja, supaya tidak ikut diteruskan ke kemudi keyboard global. */
const ownKey = (event: ReactKeyboardEvent, handled: boolean) => { if (handled) { event.preventDefault(); event.stopPropagation(); } };
const percent = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;

export function Deck() {
  const game = useGame();
  const view = useUi((state) => state.view), showInstruments = useUi((state) => state.showInstruments);
  const isPanelShown = useUi((state) => state.isPanelShown), isRealistic = useUi((state) => state.isRealistic);
  const focus = useUi((state) => state.task?.action ?? null);
  const phone = isPhone();
  // HP: instrumen hanya lewat tombol Instrumen, juga di kokpit, supaya tengah layar tetap lega.
  const className = phone ? (isPanelShown ? 'compact' : '') : view === 'cockpit' ? 'has-panel' : showInstruments ? 'compact' : '';
  // HP: rudder dibantu otomatis di Santai dan Standar, jadi penggesernya hanya tampil di Realistis atau saat tugas memintanya.
  const hasRudder = !phone || isRealistic || focus === 'rudder';
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);
  useLayoutEffect(() => game.layout(), [game, className]);
  /** Tanda petunjuk tugas pada kontrol yang sedang dibutuhkan; CSS-nya memakai atribut data-focus. */
  const hint = (...actions: string[]) => (focus && actions.includes(focus) ? 'hint' : undefined);
  const pad = (action: string, label: string, focusOn?: string, extra?: string) => (
    <button type="button" data-focus={focusOn} className={[extra, focusOn ? hint(focusOn) : undefined].filter(Boolean).join(' ') || undefined} onClick={() => game.act(action)}>{label}</button>
  );
  return (
    <div id="deck" ref={root} className={className || undefined}>
      <div id="left-controls" className="touch-only">
        <Throttle className={hint('throttle')} />
        <div className="pad">
          {pad('flapsDown', 'Flap +', 'flaps')}
          {pad('flapsUp', 'Flap −')}
          {pad('trimUp', 'Trim ▲', 'trim')}
          {pad('trimDown', 'Trim ▼')}
          <Brake className={hint('brakes')} />
          {pad('parkingBrake', 'Parkir', 'parkingBrake', 'parking-pad')}
        </div>
      </div>
      <CanvasSlot canvas={game.canvases.panel} />
      {phone && (
        <button type="button" id="phone-instruments" aria-pressed={isPanelShown} title="Instrumen" onClick={() => game.act('instruments')}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4a9 9 0 0 0-9 9h2a7 7 0 0 1 14 0h2a9 9 0 0 0-9-9zm4.2 4.4-4.9 3.7a1.6 1.6 0 1 0 1.8 2.1z" /></svg>Instrumen
        </button>
      )}
      {hasRudder && <Rudder className={hint('rudder')} />}
      <Stick className={hint('pitch', 'roll')} />
    </div>
  );
}

function Throttle({ className }: { className?: string }) {
  const { operate, ui } = useGame();
  const throttle = useUi((state) => state.throttle);
  const set = (value: number) => ui.get().mode === 'flying' && operate((sim) => { sim.controls.throttle = clamp(value, 0, 1); }, { sound: false });
  const drag = useDrag((_, y) => set((0.92 - y) / 0.84));
  /** Panah naik/turun 5%, Page Up/Down 25%, Home/End langsam/penuh. */
  const onKeyDown = (event: ReactKeyboardEvent) => {
    const step = ({ ArrowUp: 0.05, ArrowRight: 0.05, ArrowDown: -0.05, ArrowLeft: -0.05, PageUp: 0.25, PageDown: -0.25 } as Record<string, number>)[event.key];
    const target = step !== undefined ? throttle + step : event.key === 'Home' ? 0 : event.key === 'End' ? 1 : null;
    if (target !== null) set(target);
    ownKey(event, target !== null);
  };
  return (
    <div id="throttle" role="slider" tabIndex={0} aria-label="Gas" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(throttle * 100)} aria-valuetext={percent(throttle)} data-focus="throttle" className={className} onKeyDown={onKeyDown} {...drag}>
      <i style={{ bottom: `${8 + throttle * 84}%` }}>Gas</i>
    </div>
  );
}

function Brake({ className }: { className?: string }) {
  const { input } = useGame();
  const [isOn, setOn] = useState(false);
  const hold = (isDown: boolean) => { input.touch.brake = isDown ? 1 : 0; setOn(isDown); };
  const drag = useDrag(() => hold(true), () => hold(false));
  /** Enter atau Spasi menahan rem selama ditekan. */
  const key = (event: ReactKeyboardEvent, isDown: boolean) => {
    const isOwn = event.key === 'Enter' || event.key === ' ';
    if (isOwn) hold(isDown);
    ownKey(event, isOwn);
  };
  return (
    <button type="button" id="brake" aria-pressed={isOn} data-focus="brakes" className={[className, isOn ? 'on' : ''].filter(Boolean).join(' ') || undefined}
      onKeyDown={(event) => key(event, true)} onKeyUp={(event) => key(event, false)} onBlur={() => hold(false)} {...drag}>Rem</button>
  );
}

function Rudder({ className }: { className?: string }) {
  const { input } = useGame();
  const [yaw, setYaw] = useState(0);
  const move = (x: number) => { input.touch.yaw = clamp(x, -1, 1); setYaw(input.touch.yaw); };
  const drag = useDrag((x) => move((x - 0.5) * 2.5), () => move(0));
  /** Panah kiri/kanan menekan pedal selama ditahan; kembali ke tengah saat dilepas. */
  const push = (event: ReactKeyboardEvent, isDown: boolean) => {
    const side = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (side) move(isDown ? clamp(yaw + side * 0.25, -1, 1) : 0);
    ownKey(event, side !== 0);
  };
  const valueText = Math.abs(yaw) < 0.05 ? 'Tengah' : `${yaw < 0 ? 'Kiri' : 'Kanan'} ${percent(yaw)}`;
  return (
    <div id="rudder" role="slider" tabIndex={0} className={['touch-only', className].filter(Boolean).join(' ')} aria-label="Rudder" aria-orientation="horizontal" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={Math.round(yaw * 100)} aria-valuetext={valueText} data-focus="rudder" onKeyDown={(event) => push(event, true)} onKeyUp={(event) => push(event, false)} onBlur={() => move(0)} {...drag}>
      <i style={{ left: `${50 + yaw * 36}%` }} /><span>Rudder</span>
    </div>
  );
}

function Stick({ className }: { className?: string }) {
  const { input } = useGame();
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const move = (x: number, y: number) => {
    const reach = Math.max(Math.hypot(x, y), 1), nx = x / reach, ny = y / reach;
    input.touch.roll = shape(nx); input.touch.pitch = shape(ny);
    setKnob({ x: nx, y: ny });
  };
  const drag = useDrag((x, y) => move((x - 0.5) * 2.6, (y - 0.5) * 2.6), () => move(0, 0));
  return (
    <div id="stick" role="group" aria-roledescription="stik kemudi" aria-label="Kemudi: seret ke bawah untuk naik, ke atas untuk turun, ke samping untuk belok. Di keyboard pakai tombol panah." className={['touch-only', className].filter(Boolean).join(' ')} data-focus="pitch roll" {...drag}>
      <i style={{ transform: `translate(${knob.x * 62}%, ${knob.y * 62}%)` }} />
    </div>
  );
}
