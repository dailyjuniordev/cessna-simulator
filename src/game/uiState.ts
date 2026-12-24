/** Ringkasan keadaan permainan untuk antarmuka React, dibulatkan seperti yang tampil di layar. */
import { TASK_HINTS } from '../input/bindings.ts';
import { isPhone, isTouchDevice } from '../core/device.ts';
import type { ViewId } from '../render/CameraRig.ts';
import type { ReplayMark, ReplaySpeed } from './Replay.ts';
import type { QualityName } from '../render/SceneRenderer.ts';
import type { Game } from './Game.ts';
import { flightChips, isCompactScreen, windDisplay } from './hud.ts';
import type { ChecklistView } from './ChecklistTracker.ts';
import type { Chip, WindDisplay } from './hud.ts';
import { systemsView } from './systems.ts';
import type { SystemsView } from './systems.ts';

export interface FlightReadout { speedKt: number; altitudeFt: number; headingDeg: number; climbFpm: number }

export type DrawerName = 'map' | 'systems' | 'checklist';

export interface TaskView { text: string; count: string; keys: string | null; action: string | null }

/** Bilah siaran ulang: posisi waktu, tombol, dan angka pesawat pada saat itu. */
export interface ReplayView {
  time: number;
  start: number;
  end: number;
  isPlaying: boolean;
  speed: ReplaySpeed;
  /** Rujukan tetap selama satu siaran ulang. */
  marks: ReplayMark[];
  speedKt: number;
  heightFt: number;
  climbFpm: number;
}

export interface UiState {
  mode: Game['mode'];
  isPaused: boolean;
  timeScale: number;
  view: ViewId;
  scenarioId: string;
  /** Panel instrumen ringkas di kamera luar. */
  showInstruments: boolean;
  /** Panel instrumen sedang tampil, termasuk di kokpit. */
  isPanelShown: boolean;
  /** Kelas CSS dek: `has-panel`, `compact`, atau kosong. */
  deckClass: string;
  parkingBrake: boolean;
  isRealistic: boolean;
  drawer: DrawerName | null;
  task: TaskView | null;
  alert: { text: string; id: number } | null;
  /** Kosong di menu. */
  flight: FlightReadout | null;
  wind: WindDisplay | null;
  chips: Chip[];
  /** Hanya diisi saat laci checklist terbuka. */
  checklist: ChecklistView | null;
  /** Posisi tuas gas 0–1. */
  throttle: number;
  /** Hanya diisi saat laci Sistem terbuka. */
  systems: SystemsView | null;
  /** Kualitas grafis yang sedang dipakai; pada pilihan Otomatis bisa berubah sendiri. */
  quality: QualityName;
  /** Resolusi gambar dalam persen dari resolusi penuh. */
  resolution: number;
  /** Hanya diisi saat siaran ulang. */
  replay: ReplayView | null;
}

export function readUiState(game: Game): UiState {
  const { sim } = game, inst = sim.state.instruments, isFlying = game.mode === 'flying' || game.mode === 'over', isCompact = isCompactScreen();
  const { task } = game, step = task?.step;
  const hints: Record<string, { keyboard: string; touch: string }> = TASK_HINTS;
  return {
    mode: game.mode,
    isPaused: game.loop.isPaused,
    timeScale: game.loop.timeScale,
    view: game.view.rig.view,
    scenarioId: game.scenario.id,
    showInstruments: game.instrumentsOn,
    isPanelShown: game.isPanelShown,
    deckClass: game.deckClass,
    parkingBrake: sim.controls.switches.parkingBrake,
    isRealistic: game.setup.settings.realism === 'realistis',
    drawer: isFlying ? game.drawer : null,
    task: isFlying && step ? {
      text: step.text, count: `${task.index + 1} dari ${task.count}`,
      keys: (step.action === 'parkingBrake' && isPhone() ? 'Ketuk chip Rem parkir' : step.action && hints[step.action]?.[isTouchDevice() ? 'touch' : 'keyboard']) || null, action: step.action ?? null,
    } : null,
    alert: isFlying ? game.alert : null,
    flight: isFlying ? {
      speedKt: Math.round(inst.airspeedKt),
      altitudeFt: Math.round(inst.altitudeFt / 10) * 10,
      headingDeg: Math.round(inst.headingDeg) % 360,
      climbFpm: Math.round(inst.verticalSpeedFpm / 50) * 50,
    } : null,
    wind: isFlying ? windDisplay(sim, isCompact) : null,
    chips: isFlying ? flightChips(sim, game.navigation.reading, game.loop.timeScale, isCompact) : [],
    checklist: isFlying && game.drawer === 'checklist' ? game.checklist.view(sim) : null,
    throttle: isFlying ? Math.round(sim.controls.throttle * 100) / 100 : 0,
    systems: isFlying && game.drawer === 'systems' ? systemsView(sim) : null,
    quality: game.view.qualityName,
    resolution: Math.round(game.governor.resolution * 100),
    replay: game.replay ? readReplay(game) : null,
  };
}

function readReplay(game: Game): ReplayView {
  const { player } = game.replay!, { sim } = game;
  return {
    time: player.time, start: player.span.start, end: player.span.end, isPlaying: player.isPlaying, speed: player.speed, marks: game.recorder.marks,
    speedKt: Math.round(sim.state.instruments.airspeedKt), heightFt: Math.max(Math.round(sim.derived.heightFt), 0), climbFpm: Math.round(sim.derived.climbFpm / 10) * 10,
  };
}
