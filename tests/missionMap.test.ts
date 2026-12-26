/** Peta pilih misi: setiap misi punya pin, rute sesuai tempatnya, dan semua pin muat di layar. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { clampView, focusScale, missionPlaces, missionRoute, nearestMark, otherAirports, pickedPlace, placeAirports, project, roomForNames, spreadPins, viewOf, zoomAt, openingPoints } from '../src/app/missionMap.ts';
import { leadOf, MISSION_TABS, tabOf } from '../src/app/missions.ts';
import { SCENARIOS } from '../src/config/scenarios.ts';
import { loadWorld } from './helpers.ts';

test('Setiap misi selain terbang bebas ada di tepat satu pin', async () => {
  const pinned = missionPlaces(await loadWorld()).flatMap((place) => place.missions.map((mission) => mission.id));
  assert.deepEqual([...pinned].sort(), SCENARIOS.map((scenario) => scenario.id).filter((id) => id !== 'bebas').sort());
});

test('Rute hanya digambar untuk misi yang berpindah tempat', async () => {
  const world = await loadWorld(), route = (id: string) => missionRoute(SCENARIOS.find((scenario) => scenario.id === id)!, world);
  assert.equal(route('perdana').length, 0);
  assert.equal(route('mendarat').length, 0);
  assert.equal(route('lintas').length, 2);
  assert.equal(route('batal-mendarat').length, 0);
  assert.equal(route('turun-ijen').length, 3);
  assert.equal(route('celah-merbabu').length, 4);
  for (const id of ['wisata-kawah', 'wisata-waduk', 'wisata-gunung', 'wisata-merapi', 'wisata-pesisir', 'wisata-semeru', 'wisata-ijen']) assert.equal(route(id).length, 4, id);
});

test('Semua pin berada di dalam ruang yang tersisa, dengan utara di atas', async () => {
  const points = missionPlaces(await loadWorld()).map((place) => place.at), inset = { top: 130, right: 90, bottom: 150, left: 400 };
  for (const [width, height] of [[1414, 778], [1920, 900], [1000, 700]]) {
    const area = { width, height, inset, covered: { top: 0, right: 0, bottom: 0, left: 360 } }, { toX, toY } = project(viewOf(points, area), area);
    for (const { x, y } of points) {
      assert.ok(toX(y) >= inset.left - 1 && toX(y) <= width - inset.right + 1);
      assert.ok(toY(x) >= inset.top - 1 && toY(x) <= height - inset.bottom + 1);
    }
    assert.ok(toY(points[0].x) < toY(points[1].x));
  }
});

test('Pin yang berdekatan dijauhkan, yang sudah renggang tidak bergeser', () => {
  const placed = spreadPins([{ x: 0, y: 0 }, { x: 5, y: 20 }, { x: 300, y: 300 }], 52);
  assert.ok(Math.hypot(placed[0].x - placed[1].x, placed[0].y - placed[1].y) >= 51.9);
  assert.deepEqual(placed[2], { x: 300, y: 300 });
});

test('Nama pin yang bertabrakan disembunyikan, kecuali milik misi terpilih', () => {
  const tag = (x: number, y: number) => ({ x, y, width: 120, isFlipped: false });
  assert.deepEqual(roomForNames([tag(0, 0), tag(80, 10), tag(0, 200)]), [false, true, true]);
  assert.deepEqual(roomForNames([tag(0, 0), tag(80, 10), tag(0, 200)], 0), [true, false, true]);
});

test('Setiap bandara ada di peta, sebagai pin misi atau tanda kecil', async () => {
  const world = await loadWorld(), places = missionPlaces(world);
  const codes = [...places.flatMap((place) => place.airport ?? []), ...otherAirports(world, places).map((airport) => airport.code)];
  assert.deepEqual(codes.sort(), world.airports.map((airport) => airport.code).sort());
});

test('Tanda bandara tidak tertutup pin misi, dan namanya tidak bertabrakan', () => {
  const tag = (x: number, y: number) => ({ x, y, width: 80, isFlipped: false });
  const placed = placeAirports([tag(10, 5), tag(90, 0), tag(300, 0), tag(350, 5), tag(600, 0)], [tag(0, 0)], [true]);
  assert.deepEqual(placed.map(({ isShown }) => isShown), [false, false, true, true, true]);
  assert.deepEqual(placed.map(({ isNamed }) => isNamed), [false, false, false, true, true]);
});

test('Mendekat ke misi memperlihatkan rutenya cukup besar walau wilayah peta melebar', async () => {
  const world = await loadWorld();
  for (const id of ['wisata-kawah', 'wisata-merapi', 'wisata-pesisir', 'wisata-semeru', 'wisata-ijen']) {
    const route = missionRoute(SCENARIOS.find((scenario) => scenario.id === id)!, world), { toX, toY } = project(viewOf(route, AREA, focusScale(AREA)), AREA);
    const x = route.map((point) => toX(point.y)), y = route.map((point) => toY(point.x));
    assert.ok(Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) > 150, id);
  }
});

test('Misi yang dipilihkan sebuah tab memang ada di tab itu', () => {
  for (const [tab] of MISSION_TABS) for (const next of ['mendarat', null]) assert.equal(tabOf(leadOf(tab, { next })), tab);
});

test('Misi tanpa pin sendiri memakai pin bandaranya, atau tanpa pin bila bandaranya tidak punya misi', async () => {
  const world = await loadWorld(), places = missionPlaces(world), free = SCENARIOS.find((scenario) => scenario.id === 'bebas')!;
  const other = world.airports.find((airport) => !places.some((place) => place.airport === airport.code))!;
  assert.equal(pickedPlace({ ...free, start: { ...free.start, airport: 'WICC' } }, places)?.id, 'bandung');
  assert.equal(pickedPlace({ ...free, start: { ...free.start, airport: other.code } }, places), undefined);
});

const AREA = { width: 1000, height: 600, inset: { top: 40, right: 40, bottom: 40, left: 400 }, covered: { top: 0, right: 0, bottom: 0, left: 360 } };

test('Memperbesar menahan titik di bawah kursor', () => {
  const view = { x: 1000, y: 2000, scale: 0.01 }, at = { x: 850, y: 120 }, before = project(view, AREA);
  const north = view.x - (at.y - before.toY(view.x)) / view.scale, east = view.y + (at.x - before.toX(view.y)) / view.scale;
  const after = project(zoomAt(view, AREA, 0.03, at), AREA);
  assert.ok(Math.abs(after.toX(east) - at.x) < 1e-6 && Math.abs(after.toY(north) - at.y) < 1e-6);
});

test('Satu tempat didekati sampai skala terbesar, dan pandangan tidak keluar wilayah', () => {
  assert.deepEqual(viewOf([{ x: 5, y: 7 }], AREA, 0.02), { x: 5, y: 7, scale: 0.02 });
});

test('Diperkecil atau digeser sejauh apa pun, peta tetap memenuhi ruang yang terlihat', async () => {
  const { terrain } = await loadWorld(), portrait = { width: 390, height: 844, inset: { top: 44, right: 92, bottom: 634, left: 44 }, covered: { top: 0, right: 0, bottom: 566, left: 0 } };
  for (const area of [AREA, portrait]) for (const scale of [1e-9, 0.004, 9]) for (const x of [-1e7, 1e7]) for (const y of [-1e7, 1e7]) {
    const { toX, toY } = project(clampView({ x, y, scale }, terrain, area, 0.016), area), { covered, width, height } = area;
    assert.ok(toX(terrain.west) <= covered.left + 0.01 && toX(terrain.east) >= width - covered.right - 0.01);
    assert.ok(toY(terrain.north) <= covered.top + 0.01 && toY(terrain.south) >= height - covered.bottom - 0.01);
  }
});

test('Peta dibuka di sekitar misi terpilih, bukan memuat misi di seluruh Jawa', async () => {
  const world = await loadWorld(), places = missionPlaces(world);
  const near = (id: string) => { const points = openingPoints(SCENARIOS.find((scenario) => scenario.id === id)!, places, world); return places.filter(({ at }) => points.includes(at)).map((place) => place.id); };
  assert.ok(near('perdana').includes('bandung') && !near('perdana').includes('wisata-ijen'));
  assert.deepEqual(near('wisata-ijen'), ['malang', 'banyuwangi', 'wisata-semeru', 'wisata-ijen']);
});

test('Ketukan di antara bandara yang berdekatan jatuh ke yang terdekat', () => {
  const marks = [{ code: 'A', x: 100, y: 100 }, { code: 'B', x: 126, y: 100 }];
  assert.equal(nearestMark(marks, { x: 110, y: 100 })?.code, 'A');
  assert.equal(nearestMark(marks, { x: 117, y: 100 })?.code, 'B');
  assert.equal(nearestMark(marks, { x: 200, y: 100 }), undefined);
});
