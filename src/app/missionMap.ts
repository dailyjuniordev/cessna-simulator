/** Hitungan untuk peta pilih misi: letak pin, rute, dan skala peta. */
import { clamp } from '../core/math.ts';
import type { Scenario } from '../config/scenarios.ts';
import type { World } from '../world/World.ts';
import { EXTRA_SCENARIOS, PATH_SCENARIOS, TOUR_SCENARIOS } from './missions.ts';

/** Posisi di sumbu dunia (m): `x` ke utara, `y` ke timur. */
export interface Point { x: number; y: number }
export interface Place { id: string; airport?: string; name: string; at: Point; missions: Scenario[] }
export interface Inset { top: number; right: number; bottom: number; left: number }
/** `inset` menjaga jarak pin dari tepi; `covered` hanya bagian yang tertutup daftar misi. */
export interface Area { width: number; height: number; inset: Inset; covered: Inset }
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
  'wisata-semeru': { name: 'Bromo dan Semeru', pin: 'G. Semeru', stops: ['G. Bromo', 'Ranu Kumbolo', 'G. Semeru'] },
  'wisata-ijen': { name: 'Kawah Ijen', pin: 'Kawah Ijen', stops: ['G. Raung', 'Kawah Ijen', 'Banyuwangi'] },
};

/** Tempat di peta beserta misinya. Terbang bebas dan tantangan harian tidak punya pin karena bandaranya berubah-ubah. */
export function missionPlaces(world: World): Place[] {
  const lessons = [...PATH_SCENARIOS, ...EXTRA_SCENARIOS];
  const airport = (code: string, id: string, name: string): Place => ({ id, airport: code, name, at: world.airport(code), missions: lessons.filter((scenario) => scenario.start.airport === code) });
  return [
    airport('WIHH', 'halim', 'Halim'), airport('WICC', 'bandung', 'Bandung'), airport('WAHS', 'semarang', 'Semarang'), airport('WARA', 'malang', 'Malang'), airport('WADY', 'banyuwangi', 'Banyuwangi'),
    ...TOUR_SCENARIOS.map((scenario) => ({ id: scenario.id, name: TOURS[scenario.id].name, at: world.landmark(TOURS[scenario.id].pin), missions: [scenario] })),
  ];
}

/** Tempat misi terpilih. Tantangan harian memakai pin bandaranya, bila ada. */
export function pickedPlace(scenario: Scenario, places: Place[]): Place | undefined {
  return places.find((place) => place.missions.some((mission) => mission.id === scenario.id)) ?? places.find((place) => place.airport === scenario.start.airport);
}

/** Titik untuk pandangan awal peta: misi terpilih dan misi lain di sekitarnya. Semua misi sekaligus akan menumpuk karena tersebar di seluruh Jawa. */
const NEARBY = 300_000;
export function openingPoints(scenario: Scenario, places: Place[], world: World): Point[] {
  const center = pickedPlace(scenario, places)?.at ?? world.airport(scenario.start.airport);
  return [center, ...places.map((place) => place.at).filter((at) => at !== center && Math.hypot(at.x - center.x, at.y - center.y) < NEARBY)];
}

/** Tempat yang dilewati sebuah misi, berurutan. */
const stopNames = (scenario: Scenario) => TOURS[scenario.id]?.stops ?? scenario.steps.flatMap((step) => step.sight ?? []);

/** Rute misi yang berpindah tempat, atau kosong bila misinya berputar di satu bandara. */
export function missionRoute(scenario: Scenario, world: World): Point[] {
  const { start, target } = scenario, from = start.at ? [world.terrain.toLocal(start.at.lat, start.at.lon)] : [], stops = stopNames(scenario).map((name) => world.landmark(name));
  if (TOURS[scenario.id]) return [...from, ...stops];
  if (!target || (!stops.length && target.airport === start.airport)) return [];
  return [...(from.length ? from : [world.airport(start.airport)]), ...stops, world.airport(target.airport)];
}

/** Tempat yang dilewati misi selain tempat pinnya, untuk diberi nama di rutenya. */
export function routeStops(scenario: Scenario, world: World): Array<{ name: string; at: Point }> {
  const pin = TOURS[scenario.id]?.pin;
  return stopNames(scenario).filter((name) => name !== pin).map((name) => ({ name, at: world.landmark(name) }));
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
const FOCUS_SPAN = 80_000;
export function focusScale(area: Area) {
  const { w, h } = room(area);
  return Math.min(w, h) / FOCUS_SPAN;
}

export function project({ x, y, scale }: MapView, area: Area): MapFit {
  const { centerX, centerY } = room(area);
  return { scale, toX: (east) => centerX + (east - y) * scale, toY: (north) => centerY - (north - x) * scale };
}

/** Skala terkecil: gambar peta masih memenuhi ruang yang terlihat, jadi tidak ada kertas kosong di luarnya. */
export function coverScale({ width, height, covered }: Area, { north, south, east, west }: Bounds) {
  return Math.max((width - covered.left - covered.right) / (east - west), (height - covered.top - covered.bottom) / (north - south));
}

/** Jaga skala di antara batasnya dan tepi peta tetap di luar ruang yang terlihat. */
export function clampView(view: MapView, bounds: Bounds, area: Area, maxScale: number): MapView {
  const { centerX, centerY } = room(area), { width, height, covered } = area, minScale = coverScale(area, bounds), scale = clamp(view.scale, minScale, Math.max(minScale, maxScale));
  const north = bounds.north - (centerY - covered.top) / scale, south = bounds.south + (height - covered.bottom - centerY) / scale;
  const west = bounds.west + (centerX - covered.left) / scale, east = bounds.east - (width - covered.right - centerX) / scale;
  return { x: clamp(view.x, Math.min(south, north), north), y: clamp(view.y, Math.min(west, east), east), scale };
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
interface Box { left: number; right: number; top: number; bottom: number }
/** Ukuran tanda di peta (px): setengah lebar dan tinggi gambarnya, jarak ke nama, dan setengah tinggi namanya. */
const PIN = { half: 26, high: 27, gap: 10, tall: 22 }, DOT = { half: 12, high: 11, gap: 2, tall: 11 };

const markBox = ({ x, y }: Tag, { half, high }: typeof PIN): Box => ({ left: x - half, right: x + half, top: y - high, bottom: y + high });
function nameBox({ x, y, width, isFlipped }: Tag, { half, gap, tall }: typeof PIN): Box {
  const left = isFlipped ? x - half - gap - width : x + half + gap;
  return { left, right: left + width, top: y - tall, bottom: y + tall };
}
const isCovered = (box: Box, others: Box[]) => others.some((other) => box.left < other.right && box.right > other.left && box.top < other.bottom && box.bottom > other.top);

/**
 * Tentukan nama pin mana yang muat tanpa menutupi pin atau nama lain. Pin yang tidak muat tampil tanpa nama.
 * @param first indeks pin yang namanya selalu tampil
 */
export function roomForNames(tags: Tag[], first = -1): boolean[] {
  const shown = tags.map(() => false), marks = tags.map((tag) => markBox(tag, PIN)), names: Box[] = [];
  const order = tags.map((_, i) => i).sort((a, b) => Number(b === first) - Number(a === first));
  for (const i of order) {
    const box = nameBox(tags[i], PIN);
    if (i !== first && isCovered(box, [...marks.filter((_, owner) => owner !== i), ...names])) continue;
    shown[i] = true;
    names.push(box);
  }
  return shown;
}

/** Jari-jari area ketuk tanda bandara (px), sama dengan setengah tombolnya di menu.css. */
const TAP_RADIUS = 22;
/** Tanda yang paling dekat dengan titik ketukan, karena area ketuk bandara yang berdekatan saling menimpa. Kosong bila tidak ada yang terjangkau. */
export function nearestMark<T extends { x: number; y: number }>(marks: T[], at: { x: number; y: number }): T | undefined {
  const reach = (mark: T) => Math.hypot(mark.x - at.x, mark.y - at.y);
  return marks.filter((mark) => reach(mark) <= TAP_RADIUS).sort((a, b) => reach(a) - reach(b))[0];
}

/** Bandara yang tidak punya pin misi; di peta tampil sebagai tanda kecil. */
export function otherAirports(world: World, places: Place[]) {
  return world.airports.filter((airport) => !places.some((place) => place.airport === airport.code));
}

/** Tentukan tanda bandara yang tidak tertutup pin misi, namanya, atau tanda lain, lalu nama mana yang masih muat. */
export function placeAirports(dots: Tag[], pins: Tag[], named: boolean[]): Array<{ isShown: boolean; isNamed: boolean }> {
  const taken = pins.flatMap((pin, i) => (named[i] ? [markBox(pin, PIN), nameBox(pin, PIN)] : [markBox(pin, PIN)]));
  const shown = dots.map((dot) => {
    const box = markBox(dot, DOT);
    if (isCovered(box, taken)) return false;
    taken.push(box);
    return true;
  });
  return dots.map((dot, i) => {
    const box = nameBox(dot, DOT), isNamed = shown[i] && !isCovered(box, taken);
    if (isNamed) taken.push(box);
    return { isShown: shown[i], isNamed };
  });
}
