/** Jembatan React ke permainan: komponen membaca `game.ui` dan mengirim perintah lewat `game.act`. */
import { createContext, useContext, useSyncExternalStore } from 'react';
import type { Store } from '../core/Store.ts';
import type { UiState } from '../game/uiState.ts';

/** Bagian Game yang boleh dipakai antarmuka. */
export interface GameApi { ui: Store<UiState>; act: (action: string) => void }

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
