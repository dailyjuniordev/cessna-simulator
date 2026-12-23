/** Dek bawah: panel instrumen, ditambah tuas gas, tombol, rudder, dan stik di layar sentuh. */
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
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

export function Deck() {
  const game = useGame();
  const view = useUi((state) => state.view), showInstruments = useUi((state) => state.showInstruments);
  const focus = useUi((state) => state.task?.action ?? null);
  const className = view === 'cockpit' ? 'has-panel' : showInstruments ? 'compact' : '';
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);
  useLayoutEffect(() => game.layout(), [game, className]);
  /** Tanda petunjuk tugas pada kontrol yang sedang dibutuhkan; CSS-nya memakai atribut data-focus. */
  const hint = (...actions: string[]) => (focus && actions.includes(focus) ? 'hint' : undefined);
  const pad = (action: string, label: string, focusOn?: string) => (
    <button type="button" data-focus={focusOn} className={focusOn ? hint(focusOn) : undefined} onClick={() => game.act(action)}>{label}</button>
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
          {pad('parkingBrake', 'Parkir', 'parkingBrake')}
        </div>
      </div>
      <CanvasSlot canvas={game.canvases.panel} />
      <Rudder className={hint('rudder')} />
      <Stick className={hint('pitch', 'roll')} />
    </div>
  );
}

function Throttle({ className }: { className?: string }) {
  const { operate, ui } = useGame();
  const throttle = useUi((state) => state.throttle);
  const drag = useDrag((_, y) => ui.get().mode === 'flying' && operate((sim) => { sim.controls.throttle = clamp((0.92 - y) / 0.84, 0, 1); }, { sound: false }));
  return (
    <div id="throttle" role="slider" aria-label="Gas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(throttle * 100)} data-focus="throttle" className={className} {...drag}>
      <i style={{ bottom: `${8 + throttle * 84}%` }}>Gas</i>
    </div>
  );
}

function Brake({ className }: { className?: string }) {
  const { input } = useGame();
  const [isOn, setOn] = useState(false);
  const drag = useDrag(() => { input.touch.brake = 1; setOn(true); }, () => { input.touch.brake = 0; setOn(false); });
  return <button type="button" id="brake" data-focus="brakes" className={[className, isOn ? 'on' : ''].filter(Boolean).join(' ') || undefined} {...drag}>Rem</button>;
}

function Rudder({ className }: { className?: string }) {
  const { input } = useGame();
  const [yaw, setYaw] = useState(0);
  const move = (x: number) => { input.touch.yaw = clamp(x, -1, 1); setYaw(input.touch.yaw); };
  const drag = useDrag((x) => move((x - 0.5) * 2.5), () => move(0));
  return (
    <div id="rudder" className={['touch-only', className].filter(Boolean).join(' ')} aria-label="Rudder" data-focus="rudder" {...drag}>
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
    <div id="stick" className={['touch-only', className].filter(Boolean).join(' ')} aria-label="Kemudi" data-focus="pitch roll" {...drag}>
      <i style={{ transform: `translate(${knob.x * 62}%, ${knob.y * 62}%)` }} />
    </div>
  );
}
