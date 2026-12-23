/** Ringkasan keadaan permainan untuk antarmuka React, dibulatkan seperti yang tampil di layar. */
import type { ViewId } from '../render/CameraRig.ts';
import type { Game } from './Game.ts';

export interface FlightReadout { speedKt: number; altitudeFt: number; headingDeg: number; climbFpm: number }

export interface UiState {
  mode: Game['mode'];
  isPaused: boolean;
  timeScale: number;
  view: ViewId;
  scenarioId: string;
  /** Kosong di menu. */
  flight: FlightReadout | null;
}

export function readUiState(game: Game): UiState {
  const inst = game.sim.state.instruments;
  return {
    mode: game.mode,
    isPaused: game.loop.isPaused,
    timeScale: game.loop.timeScale,
    view: game.view.rig.view,
    scenarioId: game.scenario.id,
    flight: game.mode === 'menu' ? null : {
      speedKt: Math.round(inst.airspeedKt),
      altitudeFt: Math.round(inst.altitudeFt / 10) * 10,
      headingDeg: Math.round(inst.headingDeg) % 360,
      climbFpm: Math.round(inst.verticalSpeedFpm / 50) * 50,
    },
  };
}
