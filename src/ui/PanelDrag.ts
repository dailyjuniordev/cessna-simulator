/** Panel instrumen HP yang bisa digeser. Posisinya disimpan sebagai pecahan ruang gerak, jadi tetap cocok di ukuran layar lain. */
import { load, save } from '../core/storage.ts';
import { clamp } from '../core/math.ts';

const KEY = 'instruments-phone-place';
/** Dilepas sedekat ini (px) dari tempat asal, panel menempel kembali. */
const SNAP = 26;

/** Posisi di ruang gerak: 0 = tepi kiri/atas, 1 = tepi kanan/bawah. */
export interface Place { x: number; y: number }
export interface Box { left: number; top: number; right: number; bottom: number }

/** Ruang gerak sudut kiri atas panel di dalam `area`. */
const room = (home: Box, area: Box) => ({ x: Math.max(area.right - area.left - (home.right - home.left), 0), y: Math.max(area.bottom - area.top - (home.bottom - home.top), 0) });

/** Geseran (px) dari tempat asal menuju posisi tersimpan. */
export function offsetOf(place: Place, home: Box, area: Box) {
  const free = room(home, area);
  return { x: area.left + place.x * free.x - home.left, y: area.top + place.y * free.y - home.top };
}

/** Posisi untuk geseran tertentu, ditahan di dalam `area`; `null` bila cukup dekat ke tempat asal. */
export function placeOf(offset: { x: number; y: number }, home: Box, area: Box, snap = SNAP): Place | null {
  if (Math.hypot(offset.x, offset.y) <= snap) return null;
  const free = room(home, area), part = (at: number, size: number) => (size ? clamp(at / size, 0, 1) : 0);
  return { x: part(home.left + offset.x - area.left, free.x), y: part(home.top + offset.y - area.top, free.y) };
}

export class PanelDrag {
  private place: Place | null;
  private offset = { x: 0, y: 0 };
  private grab: { id: number; x: number; y: number; from: { x: number; y: number }; home: Box; area: Box } | null = null;
  private isEnabled = false;
  private readonly canvas: HTMLCanvasElement;
  private readonly readArea: () => Box;

  /** @param readArea ruang yang boleh ditempati panel @param onDrop dipanggil setelah panel dilepas */
  constructor(canvas: HTMLCanvasElement, readArea: () => Box, onDrop: () => void) {
    this.canvas = canvas;
    this.readArea = readArea;
    const saved = load<Place | null>(KEY, null);
    this.place = saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) ? { x: clamp(saved.x, 0, 1), y: clamp(saved.y, 0, 1) } : null;
    canvas.addEventListener('pointerdown', (event) => {
      if (!this.isEnabled || this.grab) return;
      event.preventDefault();
      this.grab = { id: event.pointerId, x: event.clientX, y: event.clientY, from: this.offset, home: this.#home(), area: readArea() };
      try { canvas.setPointerCapture(event.pointerId); } catch { /* pointer sintetis */ }
    });
    canvas.addEventListener('pointermove', (event) => {
      const { grab } = this;
      if (event.pointerId !== grab?.id) return;
      const place = placeOf({ x: grab.from.x + event.clientX - grab.x, y: grab.from.y + event.clientY - grab.y }, grab.home, grab.area, 0);
      this.#shift(place ? offsetOf(place, grab.home, grab.area) : { x: 0, y: 0 });
    });
    const drop = (event: PointerEvent) => {
      const { grab } = this;
      if (event.pointerId !== grab?.id) return;
      this.grab = null;
      this.place = placeOf(this.offset, grab.home, grab.area);
      save(KEY, this.place);
      onDrop();
    };
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(type, drop);
  }

  /** Panel sudah dipindahkan dari tempat asalnya. */
  get isMoved() { return this.isEnabled && this.place !== null; }

  /** Pasang posisi tersimpan setelah tata letak berubah; saat mati, panel kembali ke tempat asalnya. */
  layout(isEnabled: boolean) {
    this.isEnabled = isEnabled;
    if (this.grab) return;
    const home = this.#home();
    if (isEnabled && home.right <= home.left) return;
    this.#shift(isEnabled && this.place ? offsetOf(this.place, home, this.readArea()) : { x: 0, y: 0 });
  }

  /** Kotak panel di tempat asalnya, tanpa geseran. */
  #home(): Box {
    const { left, top, right, bottom } = this.canvas.getBoundingClientRect(), { x, y } = this.offset;
    return { left: left - x, top: top - y, right: right - x, bottom: bottom - y };
  }

  #shift(offset: { x: number; y: number }) {
    this.offset = offset;
    this.canvas.style.transform = offset.x || offset.y ? `translate(${offset.x}px, ${offset.y}px)` : '';
  }
}
