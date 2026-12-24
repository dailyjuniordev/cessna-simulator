/** Tombol yang aktif selama ditahan: lewat pointer, atau Spasi/Enter saat tombol difokus. */
import type { KeyboardEvent } from 'react';

const HOLD_KEYS = new Set(['Space', 'Enter', 'NumpadEnter']);

/**
 * Penangan event untuk tombol tahan. Spasi dan Enter tidak diteruskan ke kontrol global,
 * supaya Spasi di tombol ini tidak sekaligus menginjak rem.
 */
export function holdButton(setHeld: (isHeld: boolean) => void) {
  const release = () => setHeld(false);
  const key = (isDown: boolean) => (event: KeyboardEvent) => {
    if (!HOLD_KEYS.has(event.code)) return;
    event.preventDefault();
    event.stopPropagation();
    if (isDown && event.repeat) return;
    setHeld(isDown);
  };
  return {
    onPointerDown: () => setHeld(true), onPointerUp: release, onPointerLeave: release, onPointerCancel: release,
    onKeyDown: key(true), onKeyUp: key(false), onBlur: release,
  };
}
