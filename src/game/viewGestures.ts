/** Gerakan di atas pemandangan: seret untuk melihat sekeliling, cubit atau gulir untuk memperbesar. */
import type { CameraRig } from '../render/CameraRig.ts';

const WHEEL_ZOOM = 0.0012;
const distance = (a: PointerEvent, b: PointerEvent) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/** @param onPress dipanggil setiap kali pemandangan mulai disentuh */
export function bindViewGestures(canvas: HTMLCanvasElement, rig: CameraRig, onPress: () => void) {
  const pointers = new Map<number, PointerEvent>();
  canvas.addEventListener('pointerdown', (event) => {
    onPress();
    pointers.set(event.pointerId, event);
    rig.isLooking = true;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const other = pointers.size === 2 ? [...pointers.values()].find(({ pointerId }) => pointerId !== event.pointerId) : undefined;
    if (other) rig.zoom(distance(event, other) / Math.max(distance(last, other), 1));
    else rig.drag(event.clientX - last.clientX, event.clientY - last.clientY);
    pointers.set(event.pointerId, event);
  });
  const release = (event: PointerEvent) => { pointers.delete(event.pointerId); rig.isLooking = pointers.size > 0; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('wheel', (event) => { event.preventDefault(); rig.zoom(Math.exp(-event.deltaY * WHEEL_ZOOM)); }, { passive: false });
}
