/** Gerakan di peta misi: seret, cubit, dan gulir, tanpa mengganggu ketukan pada pin. */
import { zoomAt } from './missionMap.ts';
import type { Area, MapView } from './missionMap.ts';

/** Geseran (px) sebelum ketukan dianggap menggeser peta. Lebih longgar di atas pin dan bandara, karena tangan sering bergeser saat mengetuk. */
const DRAG_START = 6, DRAG_START_ON_MARK = 14;

export interface MapGestureHost {
  /** Tahan pandangan di dalam batas peta. */
  limit: (view: MapView) => MapView;
  move: (change: (view: MapView, area: Area) => MapView) => void;
  /** Jari atau mouse mulai menekan, atau semuanya sudah dilepas. */
  onPress: (isPressed: boolean) => void;
}

/** Pasang semua gerakan. Mengembalikan fungsi untuk melepasnya. */
export function bindMapGestures(node: HTMLElement, { limit, move, onPress }: MapGestureHost) {
  const pointers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 }, slack = DRAG_START, isDragging = false, pressed: HTMLElement | null = null;
  const down = (event: PointerEvent) => {
    if (event.button || (event.target as Element).closest('.map-tools-card')) return;
    onPress(true);
    if (!pointers.size) { start = { x: event.clientX, y: event.clientY }; pressed = (event.target as Element).closest<HTMLElement>('button'); slack = pressed ? DRAG_START_ON_MARK : DRAG_START; isDragging = false; }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  };
  const drag = (event: PointerEvent) => {
    const last = pointers.get(event.pointerId), now = { x: event.clientX, y: event.clientY };
    if (!last) return;
    if (!isDragging) {
      if (pointers.size < 2 && Math.hypot(now.x - start.x, now.y - start.y) < slack) return;
      // Penangkapan pointer membuat klik jatuh ke peta, jadi pin di bawah jari tidak ikut terpilih.
      isDragging = true;
      for (const id of pointers.keys()) node.setPointerCapture(id);
      node.classList.add('dragging');
    }
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    pointers.set(event.pointerId, now);
    const share = other ? 0.5 : 1;
    move((view, area) => {
      const moved = { ...view, x: view.x + ((now.y - last.y) * share) / view.scale, y: view.y - ((now.x - last.x) * share) / view.scale };
      if (!other) return moved;
      const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(Math.hypot(last.x - other.x, last.y - other.y), 1);
      return zoomAt(moved, area, limit({ ...moved, scale: moved.scale * factor }).scale, { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
    });
  };
  /** Pin yang sempat bergeser dari bawah jari tetap terpilih; klik bawaan browser jatuh ke peta. */
  const release = (event: PointerEvent) => {
    if (pointers.has(event.pointerId) && pressed && !isDragging && !pressed.contains(event.target as Node)) pressed.click();
    up(event);
  };
  /** Peta ikut bergeser bersama jari, jadi pin yang ditekan masih di bawahnya saat dilepas dan tidak boleh ikut terpilih. */
  const swallow = (event: Event) => { if (isDragging && event.isTrusted) event.stopPropagation(); };
  const up = (event: PointerEvent) => { pointers.delete(event.pointerId); if (!pointers.size) { onPress(false); node.classList.remove('dragging'); } };
  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015));
    move((view, area) => zoomAt(view, area, limit({ ...view, scale: view.scale * factor }).scale, { x: event.clientX, y: event.clientY }));
  };
  node.addEventListener('pointerdown', down); node.addEventListener('pointermove', drag);
  node.addEventListener('click', swallow, true); window.addEventListener('pointerup', release); window.addEventListener('pointercancel', up); node.addEventListener('wheel', wheel, { passive: false });
  return () => {
    node.removeEventListener('pointerdown', down); node.removeEventListener('pointermove', drag);
    node.removeEventListener('click', swallow, true); window.removeEventListener('pointerup', release); window.removeEventListener('pointercancel', up); node.removeEventListener('wheel', wheel);
  };
}
