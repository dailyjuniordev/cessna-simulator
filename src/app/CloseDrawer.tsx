/** Tombol × untuk lembar Peta, Sistem, dan Checklist di HP. */
import { isPhone } from '../core/device.ts';
import type { DrawerName } from '../game/uiState.ts';
import { useGame } from './gameContext.ts';

export function CloseDrawer({ name }: { name: DrawerName }) {
  const game = useGame();
  if (!isPhone()) return null;
  return <button type="button" className="drawer-close" aria-label="Tutup" onClick={() => game.act(name)}>×</button>;
}
