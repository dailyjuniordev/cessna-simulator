/** Hitungan untuk peta pilih misi: letak pin, rute, dan skala peta. */
import { clamp } from '../core/math.ts';
import type { Scenario } from '../config/scenarios.ts';
import type { World } from '../world/World.ts';
import { EXTRA_SCENARIOS, PATH_SCENARIOS, TOUR_SCENARIOS } from './missions.ts';

/** Posisi di sumbu dunia (m): `x` ke utara, `y` ke timur. */
export interface Point { x: number; y: number }
export interface Place { id: string; airport?: string; name: string; at: Point; missions: Scenario[] }
export interface Inset { top: number; right: number; bottom: number; left: number }
export interface Area { width: number; height: number; inset: Inset }
/** Titik di tengah ruang peta (m) dan skalanya (px per m). */
export interface MapView extends Point { scale: number }
export interface Bounds { north: number; south: number; east: number; west: number }
export interface MapFit { scale: number; toX: (east: number) => number; toY: (north: number) => number }

/** Pin dan tempat yang dilewati tiap misi wisata. */
const TOURS: Record<string, { name: string; pin: string; stops: string[] }> = {
  'wisata-kawah': { name: 'Tangkuban Perahu', pin: 'Tangkuban Perahu', stops: ['Bandung', 'Lembang', 'Tangkuban Perahu'] },
  'wisata-waduk': { name: 'Tiga waduk', pin: 'Waduk Cirata', stops: ['Waduk Jatiluhur', 'Waduk Cirata', 'Waduk Saguling'] },
  'wisata-gunung': { name: 'Salak dan Gede', pin: 'G. Gede–Pangrango', stops: ['Bogor', 'G. Salak', 'G. Gede–Pangrango'] },
  'wisata-merapi': { name: 'Merapi dan Merbabu', pin: 'G. Merapi', stops: ['G. Merapi', 'G. Merbabu', 'Rawa Pening'] },
  'wisata-pesisir': { name: 'Pesisir selatan', pin: 'Segara Anakan', stops: ['Pangandaran', 'Segara Anakan', 'Cilacap'] },
};

/** Tempat di peta beserta misinya. Terbang bebas dan tantangan harian tidak punya pin karena bandaranya berubah-ubah. */
export function missionPlaces(world: World): Place[] {
  const lessons = [...PATH_SCENARIOS, ...EXTRA_SCENARIOS];
  const airport = (code: string, id: string, name: string): Place => ({ id, airport: code, name, at: world.airport(code), missions: lessons.filter((scenario) => scenario.start.airport === code) });
  return [
    airport('WIHH', 'halim', 'Halim'), airport('WICC', 'bandung', 'Bandung'),
    ...TOUR_SCENARIOS.map((scenario) => ({ id: scenario.id, name: TOURS[scenario.id].name, at: world.landmark(TOURS[scenario.id].pin), missions: [scenario] })),
  ];
}

/** Tempat misi terpilih. Tantangan harian dan terbang bebas memakai pin bandaranya, bila ada. */
export function pickedPlace(scenario: Scenario, places: Place[]): Place | undefined {
  return places.find((place) => place.missions.some((mission) => mission.id === scenario.id)) ?? places.find((place) => place.airport === scenario.start.airport);
}

/** Rute misi yang berpindah tempat, atau kosong bila misinya berputar di satu bandara. */
export function missionRoute(scenario: Scenario, world: World): Point[] {
  const { start, target } = scenario, tour = TOURS[scenario.id];
  if (tour) return [...(start.at ? [world.terrain.toLocal(start.at.lat, start.at.lon)] : []), ...tour.stops.map((name) => world.landmark(name))];
  return target && target.airport !== start.airport ? [world.airport(start.airport), world.airport(target.airport)] : [];
}

/** Tengah dan ukuran ruang peta yang tidak tertutup daftar misi. */
function room({ width, height, inset }: Area) {
  const w = Math.max(width - inset.left - inset.right, 1), h = Math.max(height - inset.top - inset.bottom, 1);
  return { w, h, centerX: inset.left + w / 2, centerY: inset.top + h / 2 };
}

/** Pandangan yang memuat semua titik, dengan skala paling besar `maxScale`. */
export function viewOf(points: Point[], area: Area, maxScale = Infinity): MapView {
  const north = points.map((point) => point.x), east = points.map((point) => point.y), { w, h } = room(area);
  const [south, top, west, right] = [Math.min(...north), Math.max(...north), Math.min(...east), Math.max(...east)];
  return { x: (south + top) / 2, y: (west + right) / 2, scale: Math.min(w / (right - west), h / (top - south), maxScale) };
}

/** Skala saat mendekat ke satu misi: sisi ruang peta yang lebih pendek memuat `FOCUS_SPAN` meter. */
const FOCUS_SPAN = 60_000;
export function focusScale(area: Area) {
  const { w, h } = room(area);
  return Math.min(w, h) / FOCUS_SPAN;
}

export function project({ x, y, scale }: MapView, area: Area): MapFit {
  const { centerX, centerY } = room(area);
  return { scale, toX: (east) => centerX + (east - y) * scale, toY: (north) => centerY - (north - x) * scale };
}

/** Jaga skala di antara batasnya dan tengah pandangan tetap di dalam wilayah. */
export function clampView(view: MapView, bounds: Bounds, minScale: number, maxScale: number): MapView {
  return { x: clamp(view.x, bounds.south, bounds.north), y: clamp(view.y, bounds.west, bounds.east), scale: clamp(view.scale, minScale, maxScale) };
}

/** Perbesar atau perkecil dengan titik layar `at` tetap di tempatnya. */
export function zoomAt(view: MapView, area: Area, scale: number, at: { x: number; y: number }): MapView {
  const { centerX, centerY } = room(area), gap = 1 / view.scale - 1 / scale;
  return { x: view.x - (at.y - centerY) * gap, y: view.y + (at.x - centerX) * gap, scale };
}

/** Jauhkan pin yang terlalu rapat (px) supaya semuanya bisa diketuk. */
export function spreadPins(pins: Array<{ x: number; y: number }>, gap: number) {
  const placed = pins.map((pin) => ({ ...pin }));
  for (let round = 0; round < 20; round++) {
    for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
      const a = placed[i], b = placed[j], dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
      if (distance >= gap) continue;
      const push = (gap - distance) / 2, [ux, uy] = distance ? [dx / distance, dy / distance] : [0, 1];
      a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    }
  }
  return placed;
}

export interface Tag { x: number; y: number; width: number; isFlipped: boolean }
const ICON_HALF = 26, TAG_GAP = 10, TAG_HALF_HEIGHT = 22;

/**
 * Tentukan nama pin mana yang muat tanpa menutupi pin atau nama lain. Pin yang tidak muat tampil tanpa nama.
 * @param first indeks pin yang namanya selalu tampil
 */
export function roomForNames(tags: Tag[], first = -1): boolean[] {
  const shown = tags.map(() => false), taken: Array<{ left: number; right: number; y: number; owner: number }> = tags.map(({ x, y }, owner) => ({ left: x - ICON_HALF, right: x + ICON_HALF, y, owner }));
  const order = tags.map((_, i) => i).sort((a, b) => Number(b === first) - Number(a === first));
  for (const i of order) {
    const { x, y, width, isFlipped } = tags[i], left = isFlipped ? x - ICON_HALF - TAG_GAP - width : x + ICON_HALF + TAG_GAP, right = left + width;
    const isBlocked = taken.some((box) => box.owner !== i && left < box.right && right > box.left && Math.abs(box.y - y) < TAG_HALF_HEIGHT * 2);
    if (isBlocked && i !== first) continue;
    shown[i] = true;
    taken.push({ left, right, y, owner: i });
  }
  return shown;
}
