/** Bilah siaran ulang: putar, geser waktu, kecepatan, kamera, dan angka pesawat pada saat itu. */
import { useEffect, useLayoutEffect, useRef } from 'react';
import { REPLAY_SPEEDS } from '../game/Replay.ts';
import type { ReplayMark } from '../game/Replay.ts';
import type { ReplayView } from '../game/uiState.ts';
import type { ViewId } from '../render/CameraRig.ts';
import { useGame, useUi } from './gameContext.ts';
import { Segments } from './Segments.tsx';

const SPEED_LABELS = { 1: '1×', 0.5: '½×', 0.25: '¼×' };
const CAMERAS: ReadonlyArray<readonly [ViewId, string]> = [['tower', 'Menara'], ['chase', 'Belakang'], ['flyby', 'Lewat'], ['wing', 'Sayap']];
/** Lompatan tombol panah kiri/kanan (detik). */
const SEEK_STEP = 2;
const decimal = (value: number) => value.toFixed(1).replace('.', ',');

export function ReplayBar() {
  const replay = useUi((state) => state.replay);
  return replay ? <Controls replay={replay} /> : null;
}

function Controls({ replay }: { replay: ReplayView }) {
  const game = useGame(), controls = game.replayControls, view = useUi((state) => state.view);
  const root = useRef<HTMLElement>(null);
  const { time, start, end } = replay;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => game.layout());
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, [game]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const isOnControl = event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement;
      if (event.code === 'Escape') controls.end();
      else if (isOnControl) return;
      else if (event.code === 'Space') controls.toggle();
      else if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') controls.skip(event.code === 'ArrowLeft' ? -SEEK_STEP : SEEK_STEP);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [controls]);
  return (
    <section id="replay" ref={root} aria-label="Siaran ulang">
      <div className="replay-head">
        <h2>Siaran ulang</h2>
        <p className="replay-moment" aria-live="off">{moment(time, replay.marks)}</p>
        <dl className="replay-readout">
          <div><dt>Knot</dt><dd className="speed">{replay.speedKt}</dd></div>
          <div><dt>Kaki di atas tanah</dt><dd className="height">{replay.heightFt}</dd></div>
          <div><dt>Naik/mnt</dt><dd className="climb">{replay.climbFpm > 0 ? '▲' : replay.climbFpm < 0 ? '▼' : ''}{Math.abs(replay.climbFpm)}</dd></div>
        </dl>
      </div>
      <button type="button" className="replay-play" aria-label={replay.isPlaying ? 'Jeda' : 'Putar'} onClick={controls.toggle}>
        <svg viewBox="0 0 16 16" aria-hidden="true">{replay.isPlaying ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M4 2.5v11l9-5.5z" />}</svg>
      </button>
      <div className="replay-track">
          <input
            type="range" min={start} max={end} step={0.05} value={time} aria-label="Waktu siaran ulang"
            aria-valuetext={`${decimal(time - start)} dari ${decimal(end - start)} detik`}
            onChange={(event) => controls.seek(Number(event.target.value))}
          />
        {replay.marks.filter((mark) => mark.time >= start && mark.time <= end).map((mark) => (
          <span key={mark.time} className="replay-mark" style={{ left: `${((mark.time - start) / (end - start)) * 100}%` }} title={`Menyentuh ${Math.round(mark.fpm)} kaki/menit`} />
        ))}
      </div>
      <div className="replay-tools">
        <Segments options={REPLAY_SPEEDS.map((speed) => [speed, SPEED_LABELS[speed]] as const)} value={replay.speed} onPick={controls.speed} />
        <Segments options={CAMERAS} value={view} onPick={controls.view} />
        {/* Layar sempit: satu tombol yang berganti pilihan setiap diketuk. */}
        <button type="button" className="replay-cycle" aria-label={`Kecepatan ${SPEED_LABELS[replay.speed]}, ketuk untuk ganti`} onClick={() => controls.speed(next(REPLAY_SPEEDS, replay.speed))}>{SPEED_LABELS[replay.speed]}</button>
        <button type="button" className="replay-cycle" aria-label={`Kamera ${cameraLabel(view)}, ketuk untuk ganti`} onClick={() => controls.view(next(CAMERAS.map(([id]) => id), view))}>{cameraLabel(view)}</button>
        <button type="button" className="replay-done" onClick={controls.end}>Selesai</button>
      </div>
    </section>
  );
}

/** Pilihan sesudah `current`, kembali ke awal setelah yang terakhir. */
const next = <T,>(list: readonly T[], current: T) => list[(list.indexOf(current) + 1) % list.length];
const cameraLabel = (view: ViewId) => CAMERAS.find(([id]) => id === view)?.[1] ?? 'Kamera';

/** Jarak waktu ke sentuhan terdekat, seperti "2,4 dtk sebelum menyentuh". */
function moment(time: number, marks: ReplayMark[]) {
  if (!marks.length) return 'Detik-detik terakhir penerbangan';
  const nearest = marks.reduce((best, mark) => (Math.abs(mark.time - time) < Math.abs(best.time - time) ? mark : best));
  const gap = time - nearest.time, index = marks.indexOf(nearest), which = index === 0 ? 'menyentuh' : `pantulan ke-${index}`;
  if (Math.abs(gap) < 0.25) return `${which[0].toUpperCase()}${which.slice(1)}: ${Math.round(nearest.fpm)} kaki/menit`;
  return `${decimal(Math.abs(gap))} dtk ${gap < 0 ? 'sebelum' : 'setelah'} ${which}`;
}
