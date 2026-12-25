/** Jembatan React ke permainan: komponen membaca `game.ui` dan `game.setup`, lalu memanggil metode Game. */
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Game } from '../game/Game.ts';
import type { SetupState } from '../game/FlightSetup.ts';
import type { UiState } from '../game/uiState.ts';

/** Bagian Game yang boleh dipakai antarmuka. */
export type GameApi = Pick<Game, 'ui' | 'act' | 'operate' | 'input' | 'map' | 'canvases' | 'dialog' | 'setup' | 'progress' | 'world' | 'fly' | 'showControls' | 'showSettings' | 'showLogbook' | 'showLeaderboard' | 'configure' | 'sound' | 'setSound' | 'pick' | 'unlockAll' | 'layout' | 'hideScene' | 'photo' | 'replayControls'>;

export const GameContext = createContext<GameApi | null>(null);

export function useGame(): GameApi {
  const game = useContext(GameContext);
  if (!game) throw new Error('useGame dipakai di luar GameContext');
  return game;
}

/**
 * Baca sebagian keadaan antarmuka. `select` harus mengembalikan nilai polos atau objek dari keadaan itu sendiri,
 * bukan objek baru, supaya komponen hanya digambar ulang saat nilainya berubah.
 */
export function useUi<T>(select: (state: UiState) => T): T {
  const { ui } = useGame();
  const read = () => select(ui.get());
  return useSyncExternalStore(ui.subscribe, read, read);
}

/** Pilihan menu dan versi kemajuan pemain. */
export function useSetup(): SetupState {
  const { store } = useGame().setup;
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
