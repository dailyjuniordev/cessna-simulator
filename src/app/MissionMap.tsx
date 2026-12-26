/** Peta Jawa di samping daftar misi: bisa digeser dan diperbesar, dan otomatis menuju misi yang dipilih. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { lerp } from '../core/math.ts';
import { reducedMotion } from '../core/motion.ts';
import type { MiniMap } from '../ui/MiniMap.ts';
import type { World } from '../world/World.ts';
import { useGame, useSetup } from './gameContext.ts';
import { Glyph, MissionIcon } from './icons.tsx';
import { clampView, focusScale, missionPlaces, missionRoute, openingPoints, otherAirports, pickedPlace, placeAirports, project, roomForNames, spreadPins, viewOf, zoomAt } from './missionMap.ts';
import type { Area, MapFit, MapView, Place, Point } from './missionMap.ts';

const PADDING = 60, COMPACT_PADDING = 44, COMPACT_WIDTH = 940;
/** Ruang (px) untuk tombol perbesar di tepi kanan layar kecil, supaya tidak menutupi pin. */
const ZOOM_COLUMN = 92;
const ZOOM_STEP = 1.5;
/** Skala terbesar (px per m) sebelum gambar relief terlihat buram. */
const SHARP_SCALE = 0.02;
const GLIDE_MS = 450;
/** Geseran jari (px) sebelum ketukan dianggap menggeser peta. */
const DRAG_START = 6;
const GRID = 44;
const PIN_GAP = 52;
/** Perkiraan lebar nama pin (px): per huruf, ditambah bingkainya. */
const LETTER = 8.4, TAG_FRAME = 26;
/** Sama dengan syarat di menu.css: di layar kecil pin misi tampil tanpa nama. */
const SMALL_SCREEN = '(orientation: portrait), (max-height: 640px), (max-width: 940px)';
const AIRPORT_LETTER = 7.4, AIRPORT_FRAME = 6;

/** Gambar relief, petak kertas, lalu rute. */
function paint(canvas: HTMLCanvasElement, map: MiniMap, { terrain }: World, { scale, toX, toY }: MapFit, route: Point[]) {
  const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2), g = canvas.getContext('2d')!;
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  g.scale(ratio, ratio);
  g.imageSmoothingQuality = 'high';
  const sheet = [toX(terrain.west), toY(terrain.north), (terrain.east - terrain.west) * scale, (terrain.north - terrain.south) * scale] as const;
  g.drawImage(map.relief, ...sheet);
  g.strokeStyle = '#1f2a4414'; g.lineWidth = 1;
  g.beginPath();
  for (let x = GRID; x < width; x += GRID) { g.moveTo(x, 0); g.lineTo(x, height); }
  for (let y = GRID; y < height; y += GRID) { g.moveTo(0, y); g.lineTo(width, y); }
  g.stroke();
  g.strokeStyle = '#1f2a44'; g.lineWidth = 2; g.strokeRect(...sheet);
  if (!route.length) return;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([1, 9]);
  for (const [color, line] of [['#ffffff', 9], ['#1f2a44', 4.5]] as const) {
    g.strokeStyle = color; g.lineWidth = line;
    g.beginPath(); route.forEach((point, i) => (i ? g.lineTo(toX(point.y), toY(point.x)) : g.moveTo(toX(point.y), toY(point.x)))); g.stroke();
  }
}

/**
 * @param onPick dipanggil dengan id misi di pin yang diketuk; misi itu bisa saja masih terkunci
 * @param onAirport dipanggil dengan kode bandara tanpa misi yang diketuk
 */
export function MissionMap({ onPick, onAirport }: { onPick: (id: string) => void; onAirport: (code: string) => void }) {
  const { map, progress, setup, world } = useGame(), { settings } = useSetup();
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const [area, setArea] = useState<Area | null>(null);
  const [view, setView] = useState<MapView | null>(null);
  const latest = useRef<{ area: Area | null; view: MapView | null }>({ area, view }), frame = useRef(0);
  latest.current = { area, view };
  const { scenario } = setup, isFree = scenario.id === 'bebas';
  /** Saat terbang bebas, peta hanya menampilkan bandara. */
  const places = useMemo(() => (isFree ? [] : missionPlaces(world)), [isFree, world]), airports = useMemo(() => otherAirports(world, places), [world, places]);
  const pickedId = pickedPlace(scenario, places)?.id;
  const route = useMemo(() => missionRoute(scenario, world), [scenario, world]);
  const home = useMemo(() => area && viewOf([...missionPlaces(world).map((place) => place.at), ...world.airports], area), [area, world]);

  useLayoutEffect(() => {
    const measure = () => {
      const { width, height } = root.current!.getBoundingClientRect(), list = root.current!.parentElement!.querySelector('.menu-box')!.getBoundingClientRect();
      const isCompact = height < COMPACT_WIDTH / 2 || width < COMPACT_WIDTH, padding = isCompact ? COMPACT_PADDING : PADDING;
      const inset = { top: padding, right: isCompact ? ZOOM_COLUMN : padding, bottom: padding, left: padding };
      if (width < height) inset.bottom += height - list.top; else inset.left += list.right;
      setArea((last) => (last && last.width === width && last.height === height && last.inset.left === inset.left && last.inset.bottom === inset.bottom ? last : { width, height, inset }));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root.current!);
    measure();
    return () => observer.disconnect();
  }, []);
  /** Titik yang terakhir didekati, supaya peta tetap di sana saat ukuran layar berubah. Kosong berarti semua bandara. */
  const focused = useRef<Point[] | null>(isFree ? null : openingPoints(scenario, places, world));
  const viewFor = useCallback((points: Point[], area: Area, home: MapView) => viewOf(points, area, Math.max(focusScale(area), home.scale)), []);
  useLayoutEffect(() => {
    cancelAnimationFrame(frame.current);
    setView(area && home && focused.current ? viewFor(focused.current, area, home) : home);
  }, [area, home, viewFor]);

  const maxScale = Math.max(home?.scale ?? 0, SHARP_SCALE);
  const limit = useCallback((next: MapView) => (home ? clampView(next, world.terrain, home.scale * 0.7, maxScale) : next), [home, maxScale, world]);
  /** Ubah pandangan langsung, menghentikan gerak otomatis yang sedang berjalan. */
  const move = useCallback((change: (view: MapView, area: Area) => MapView) => {
    cancelAnimationFrame(frame.current);
    const { area, view } = latest.current;
    if (!area || !view) return;
    latest.current.view = limit(change(view, area));
    setView(latest.current.view);
  }, [limit]);
  /** Geser perlahan ke pandangan baru. */
  const glide = useCallback((goal: MapView) => {
    cancelAnimationFrame(frame.current);
    const from = latest.current.view, to = limit(goal), started = performance.now();
    if (!from || reducedMotion) { setView(to); return; }
    const step = () => {
      const t = Math.min((performance.now() - started) / GLIDE_MS, 1), ease = 1 - (1 - t) ** 3;
      setView({ x: lerp(from.x, to.x, ease), y: lerp(from.y, to.y, ease), scale: from.scale * (to.scale / from.scale) ** ease });
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [limit]);
  const focusOn = useCallback((points: Point[]) => { focused.current = points; if (area && home) glide(viewFor(points, area, home)); }, [area, glide, home, viewFor]);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const lastScenario = useRef(scenario);
  useEffect(() => {
    const last = lastScenario.current;
    lastScenario.current = scenario;
    if (last.id === scenario.id && last.start.airport === scenario.start.airport) return;
    focusOn(route.length ? route : [places.find((place) => place.id === pickedId)?.at ?? world.airport(scenario.start.airport)]);
  }, [focusOn, pickedId, places, route, scenario, world]);

  useEffect(() => {
    const node = root.current!, pointers = new Map<number, { x: number; y: number }>();
    let start = { x: 0, y: 0 }, isDragging = false;
    const down = (event: PointerEvent) => {
      if (event.button || (event.target as Element).closest('.map-zoom')) return;
      if (!pointers.size) { start = { x: event.clientX, y: event.clientY }; isDragging = false; }
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    };
    const drag = (event: PointerEvent) => {
      const last = pointers.get(event.pointerId), now = { x: event.clientX, y: event.clientY };
      if (!last) return;
      if (!isDragging) {
        if (pointers.size < 2 && Math.hypot(now.x - start.x, now.y - start.y) < DRAG_START) return;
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
    const up = (event: PointerEvent) => { pointers.delete(event.pointerId); if (!pointers.size) node.classList.remove('dragging'); };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015));
      move((view, area) => zoomAt(view, area, limit({ ...view, scale: view.scale * factor }).scale, { x: event.clientX, y: event.clientY }));
    };
    node.addEventListener('pointerdown', down); node.addEventListener('pointermove', drag);
    node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up); node.addEventListener('wheel', wheel, { passive: false });
    return () => {
      node.removeEventListener('pointerdown', down); node.removeEventListener('pointermove', drag);
      node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); node.removeEventListener('wheel', wheel);
    };
  }, [limit, move]);

  const fit = useMemo(() => area && view && project(view, area), [area, view]);
  useLayoutEffect(() => { if (fit) paint(canvas.current!, map, world, fit, route); }, [fit, map, route, world]);

  /** Misi yang berganti sudah menggeser peta sendiri; pin yang sama atau terkunci didekati di sini. */
  const tap = ({ at, missions }: Place) => {
    const ids = missions.map((mission) => mission.id);
    const id = ids.find((id) => id === settings.scenario) ?? ids.find((id) => id === progress.next) ?? ids.find((id) => progress.isUnlocked(id)) ?? ids[0];
    onPick(id);
    if (id === settings.scenario) focusOn(route.length ? route : [at]);
    else if (!progress.isUnlocked(id)) focusOn([at]);
  };
  const zoomBy = (factor: number) => { if (view) glide({ ...view, scale: view.scale * factor }); };
  const spots = fit && spreadPins(places.map(({ at }) => ({ x: fit.toX(at.y), y: fit.toY(at.x) })), PIN_GAP);
  const isFlipped = (x: number) => area !== null && x > area.width * 0.7;
  const start = !pickedId && fit && area && world.airport(scenario.start.airport);
  const isSmall = matchMedia(SMALL_SCREEN).matches;
  const pinTag = (x: number, y: number, name: string) => ({ x, y, width: isSmall ? 0 : name.length * LETTER + TAG_FRAME, isFlipped: isFlipped(x) });
  const tags = spots?.map(({ x, y }, i) => pinTag(x, y, places[i].name));
  if (tags && start) tags.push({ ...pinTag(fit.toX(start.y), fit.toY(start.x), start.name.length > scenario.name.length ? start.name : scenario.name), isFlipped: false });
  const named = tags && roomForNames(tags, start ? tags.length - 1 : places.findIndex((place) => place.id === pickedId));
  const dots = fit && airports.filter((airport) => airport !== start).map((airport) => {
    const x = fit.toX(airport.y), y = fit.toY(airport.x), width = airport.name.length * AIRPORT_LETTER + AIRPORT_FRAME;
    return { airport, x, y, width, isFlipped: area !== null && x + width > area.width - area.inset.right };
  });
  const dotRoom = dots && tags && named && placeAirports(dots, tags, named);
  const pins = spots && named && places.map((place, i) => {
    const { x, y } = spots[i], { missions } = place, isPicked = place.id === pickedId;
    const isLocked = !isPicked && missions.every((mission) => !progress.isUnlocked(mission.id));
    const icon = isPicked ? scenario.id : (missions.find((mission) => mission.id === progress.next) ?? missions[0]).id;
    const note = isLocked ? 'Terkunci' : missions.length > 1 ? `${missions.length} misi` : missions[0].isTour ? 'Wisata' : '1 misi';
    return (
      <button key={place.id} id={`pin-${place.id}`} type="button" aria-pressed={isPicked} style={{ left: x, top: y }} onClick={() => tap(place)} onFocus={(event) => { if (event.currentTarget.matches(':focus-visible') && view) glide({ ...view, ...place.at, scale: view.scale }); }}
        className={`map-pin${isPicked ? ' picked' : ''}${isLocked ? ' locked' : ''}${isFlipped(x) ? ' flip' : ''}${named[i] ? '' : ' unnamed'}`}>
        <MissionIcon id={icon} />
        <span className="map-name"><b>{place.name}</b><small>{note}</small></span>
      </button>
    );
  });

  return (
    <div className="mission-map" ref={root}>
      <canvas ref={canvas} aria-hidden="true" />
      {dotRoom && dots.map(({ airport, x, y, isFlipped }, i) => dotRoom[i].isShown && (
        <button key={airport.code} id={`airport-${airport.code}`} type="button" aria-label={`Terbang bebas dari ${airport.name}, ${airport.city}`} title={`${airport.name}, ${airport.city}`} style={{ left: x, top: y }}
          className={`map-airport${isFlipped ? ' flip' : ''}`} onClick={() => onAirport(airport.code)} onFocus={(event) => { if (event.currentTarget.matches(':focus-visible') && view) glide({ x: airport.x, y: airport.y, scale: view.scale }); }}>
          <i style={{ rotate: `${airport.runways[0].low.headingDeg}deg` }} />
          {dotRoom[i].isNamed && <span>{airport.name}</span>}
        </button>
      ))}
      {pins}
      {start && (
        <p className="map-pin picked" style={{ left: fit.toX(start.y), top: fit.toY(start.x) }}>
          <MissionIcon id={scenario.id} />
          <span className="map-name"><b>{start.name}</b><small>{scenario.name}</small></span>
        </p>
      )}
      {home && view && (
        <div className="map-zoom">
          <button type="button" className="icon-button" aria-label="Perbesar peta" title="Perbesar" disabled={view.scale >= maxScale * 0.99} onClick={() => zoomBy(ZOOM_STEP)}><Glyph name="plus" /></button>
          <button type="button" className="icon-button" aria-label="Perkecil peta" title="Perkecil" disabled={view.scale <= home.scale * 0.71} onClick={() => zoomBy(1 / ZOOM_STEP)}><Glyph name="minus" /></button>
          <button type="button" className="icon-button" aria-label="Lihat semua tempat" title="Lihat semua tempat" onClick={() => { focused.current = null; glide(home); }}><Glyph name="whole" /></button>
        </div>
      )}
    </div>
  );
}

/** Potongan kecil peta yang sama, untuk kartu di halaman awal. */
export function MapThumb() {
  const { map, world } = useGame(), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current!, points = missionPlaces(world).map((place) => place.at);
    const draw = () => {
      if (!node.clientWidth) return;
      const area = { width: node.clientWidth, height: node.clientHeight, inset: { top: 14, right: 14, bottom: 14, left: 14 } }, fit = project(viewOf(points, area), area);
      paint(node, map, world, fit, []);
      const g = node.getContext('2d')!;
      for (const [i, point] of points.entries()) {
        g.beginPath(); g.arc(fit.toX(point.y), fit.toY(point.x), Math.min(5.5, node.clientHeight * 0.05), 0, 7);
        g.fillStyle = i ? '#ffffff' : '#ffd43b'; g.fill(); g.setLineDash([]); g.strokeStyle = '#1f2a44'; g.lineWidth = 2; g.stroke();
      }
    };
    const observer = new ResizeObserver(draw);
    observer.observe(node);
    return () => observer.disconnect();
  }, [map, world]);
  return <canvas ref={canvas} className="map-thumb" aria-hidden="true" />;
}
