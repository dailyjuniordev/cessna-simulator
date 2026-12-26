/** Peta Jawa di samping daftar misi: bisa digeser dan diperbesar, dan otomatis menuju misi yang dipilih. */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { FocusEvent, MouseEvent } from 'react';
import { useGame, useSetup } from './gameContext.ts';
import { Glyph, MissionIcon } from './icons.tsx';
import { MapOverview } from './MapOverview.tsx';
import { paintMap } from './mapPainting.ts';
import { missionPlaces, missionRoute, nearestMark, openingPoints, otherAirports, pickedPlace, placeAirports, project, roomForNames, routeStops, spreadPins } from './missionMap.ts';
import type { MapFit, Place, Point } from './missionMap.ts';
import { useMapView } from './useMapView.ts';

const ZOOM_STEP = 1.5;
const PIN_GAP = 52;
/** Perkiraan lebar nama pin (px): per huruf, ditambah bingkainya. */
const LETTER = 8.4, TAG_FRAME = 26;
/** Sama dengan syarat di menu.css: di layar kecil pin misi tampil tanpa nama. */
const SMALL_SCREEN = '(orientation: portrait), (max-height: 640px), (max-width: 940px)';
const AIRPORT_LETTER = 7.4, AIRPORT_FRAME = 6;

/**
 * @param onPick dipanggil dengan id misi di pin yang diketuk; misi itu bisa saja masih terkunci
 * @param onAirport dipanggil dengan kode bandara tanpa misi yang diketuk
 */
export function MissionMap({ onPick, onAirport }: { onPick: (id: string) => void; onAirport: (code: string) => void }) {
  const { map, progress, setup, world } = useGame(), { settings } = useSetup();
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  const { scenario } = setup, isFree = scenario.id === 'bebas';
  /** Saat terbang bebas, peta hanya menampilkan bandara. */
  const places = useMemo(() => (isFree ? [] : missionPlaces(world)), [isFree, world]), airports = useMemo(() => otherAirports(world, places), [world, places]);
  const pickedId = pickedPlace(scenario, places)?.id;
  const route = useMemo(() => missionRoute(scenario, world), [scenario, world]);
  const stops = useMemo(() => routeStops(scenario, world), [scenario, world]);
  const { area, view, minScale, maxScale, glide, focusOn, isPressed } = useMapView(root, world, openingPoints(scenario, places, world));

  /** Fokus dari keyboard menggeser peta ke tempatnya. Fokus dari tekanan jari tidak, karena pin akan pindah sebelum ketukannya selesai. */
  const follow = (event: FocusEvent<HTMLElement>, at: Point) => { if (view && !isPressed.current && event.currentTarget.matches(':focus-visible')) glide({ x: at.x, y: at.y, scale: view.scale }); };

  const lastScenario = useRef(scenario);
  useEffect(() => {
    const last = lastScenario.current;
    lastScenario.current = scenario;
    if (last.id === scenario.id && last.start.airport === scenario.start.airport) return;
    focusOn(route.length ? route : [places.find((place) => place.id === pickedId)?.at ?? world.airport(scenario.start.airport)]);
  }, [focusOn, pickedId, places, route, scenario, world]);

  const fit = useMemo(() => area && view && project(view, area), [area, view]);
  useLayoutEffect(() => { if (fit) paintMap(canvas.current!, map, world, fit, route, true); }, [fit, map, route, world]);

  /** Misi yang berganti sudah menggeser peta sendiri; pin yang sama atau terkunci didekati di sini. */
  const tap = ({ at, missions }: Place) => {
    const ids = missions.map((mission) => mission.id);
    const id = ids.find((id) => id === settings.scenario) ?? ids.find((id) => id === progress.next) ?? ids.find((id) => progress.isUnlocked(id)) ?? ids[0];
    onPick(id);
    if (id === settings.scenario) focusOn(route.length ? route : [at]);
    else if (!progress.isUnlocked(id)) focusOn([at]);
  };
  /** Ketukan dari keyboard tidak punya posisi, jadi memakai bandara yang sedang difokus. */
  const tapAirport = (event: MouseEvent, code: string) => {
    const shown = dots?.filter((_, i) => dotRoom?.[i].isShown) ?? [];
    onAirport((event.detail ? nearestMark(shown, { x: event.clientX, y: event.clientY })?.airport.code : undefined) ?? code);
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
  /** Letak tanda kecil dan lebar namanya; nama yang akan keluar layar dibalik ke kiri. */
  const markAt = ({ toX, toY }: MapFit, at: Point, name: string) => {
    const x = toX(at.y), width = name.length * AIRPORT_LETTER + AIRPORT_FRAME;
    return { x, y: toY(at.x), width, isFlipped: area !== null && x + width > area.width - area.inset.right };
  };
  const dots = fit && airports.filter((airport) => airport !== start).map((airport) => ({ airport, ...markAt(fit, airport, airport.name) }));
  const stopDots = fit && stops.map(({ name, at }) => ({ name, ...markAt(fit, at, name) }));
  const markRoom = dots && stopDots && tags && named && placeAirports([...stopDots, ...dots], tags, named);
  const stopRoom = markRoom?.slice(0, stops.length), dotRoom = markRoom?.slice(stops.length);
  const pins = spots && named && places.map((place, i) => {
    const { x, y } = spots[i], { missions } = place, isPicked = place.id === pickedId;
    const isLocked = !isPicked && missions.every((mission) => !progress.isUnlocked(mission.id));
    const icon = isPicked ? scenario.id : (missions.find((mission) => mission.id === progress.next) ?? missions[0]).id;
    const note = isLocked ? 'Terkunci' : missions.length > 1 ? `${missions.length} misi` : missions[0].isTour ? 'Wisata' : '1 misi';
    return (
      <button key={place.id} id={`pin-${place.id}`} type="button" aria-pressed={isPicked} style={{ left: x, top: y }} onClick={() => tap(place)} onFocus={(event) => follow(event, place.at)}
        className={`map-pin${isPicked ? ' picked' : ''}${isLocked ? ' locked' : ''}${isFlipped(x) ? ' flip' : ''}${named[i] ? '' : ' unnamed'}`}>
        <MissionIcon id={icon} />
        <span className="map-name"><b>{place.name}</b><small>{note}</small></span>
      </button>
    );
  });

  return (
    <div className="mission-map" ref={root}>
      <canvas ref={canvas} aria-hidden="true" />
      {stopRoom && stopDots?.map(({ name, x, y, isFlipped }, i) => stopRoom[i].isShown && (
        <p key={name} className={`map-stop${isFlipped ? ' flip' : ''}`} style={{ left: x, top: y }}><i />{stopRoom[i].isNamed && <span>{name}</span>}</p>
      ))}
      {dotRoom && dots?.map(({ airport, x, y, isFlipped }, i) => dotRoom[i].isShown && (
        <button key={airport.code} id={`airport-${airport.code}`} type="button" aria-label={`Terbang bebas dari ${airport.name}, ${airport.city}`} title={`${airport.name}, ${airport.city}`} style={{ left: x, top: y }}
          className={`map-airport${isFlipped ? ' flip' : ''}`} onClick={(event) => tapAirport(event, airport.code)} onFocus={(event) => follow(event, airport)}>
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
      {area && view && (
        <div className="map-tools-card">
          <div className="map-zoom">
            <button type="button" className="icon-button" aria-label="Perbesar peta" title="Perbesar" disabled={view.scale >= maxScale * 0.99} onClick={() => zoomBy(ZOOM_STEP)}><Glyph name="plus" /></button>
            <button type="button" className="icon-button" aria-label="Perkecil peta" title="Perkecil" disabled={view.scale <= minScale * 1.01} onClick={() => zoomBy(1 / ZOOM_STEP)}><Glyph name="minus" /></button>
          </div>
          <MapOverview area={area} view={view} points={places.length ? places.map((place) => place.at) : world.airports} picked={places.find((place) => place.id === pickedId)?.at ?? world.airport(scenario.start.airport)} onMove={(at) => glide({ ...at, scale: view.scale })} />
        </div>
      )}
    </div>
  );
}
