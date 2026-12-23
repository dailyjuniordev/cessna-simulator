import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { GameContext } from './gameContext.ts';
import type { GameApi } from './gameContext.ts';

export function mountUi(game: GameApi, container: HTMLElement) {
  createRoot(container).render(
    <StrictMode>
      <GameContext.Provider value={game}>
        <App />
      </GameContext.Provider>
    </StrictMode>,
  );
}
