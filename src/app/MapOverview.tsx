/** Peta kecil: ikhtisar seluruh Jawa di peta misi, dan gambar di halaman awal. */
import { useEffect, useRef } from 'react';
import { lerp } from '../core/math.ts';
import { useGame } from './gameContext.ts';
import { paintMap } from './mapPainting.ts';
import { missionPlaces, project, viewOf } from './missionMap.ts';
import type { Area, MapView, Point } from './missionMap.ts';
import { TUCK } from './useMapView.ts';

/** Seluruh Jawa dalam ukuran kecil: bingkai menandai bagian yang sedang terlihat, dan ketukan memindahkannya. */
export function MapOverview({ area, view, points, picked, onMove }: { area: Area; view: MapView; points: Point[]; picked: Point; onMove: (at: Point) => void }) {
  const { map, world: { terrain } } = useGame(), relief = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = relief.current!, g = node.getContext('2d')!;
    node.width = 360; node.height = Math.round((360 * (terrain.north - terrain.south)) / (terrain.east - terrain.west));
    g.imageSmoothingQuality = 'high';
    g.drawImage(map.relief, 0, 0, node.width, node.height);
  }, [map, terrain]);
  const across = (east: number) => ((east - terrain.west) / (terrain.east - terrain.west)) * 100, down = (north: number) => ((terrain.north - north) / (terrain.north - terrain.south)) * 100;
  const { toX, toY, scale } = project(view, area), { covered, width, height } = area;
  const west = view.y - (toX(view.y) - covered.left - TUCK * Math.sign(covered.left)) / scale, north = view.x + (toY(view.x) - covered.top) / scale;
  const wide = (width - covered.left - covered.right) / scale, tall = (height - covered.top - covered.bottom) / scale;
  const [left, right, top, bottom] = [across(west), across(west + wide), down(north), down(north - tall)].map((value) => Math.min(Math.max(value, 0), 100));
  return (
    <div className="map-overview" aria-hidden="true" title="Ketuk untuk pindah" onClick={(event) => {
      const box = event.currentTarget.getBoundingClientRect(), x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
      onMove({ x: lerp(terrain.north, terrain.south, y), y: lerp(terrain.west, terrain.east, x) });
    }}>
      <canvas ref={relief} />
      {points.map((point, i) => <i key={i} style={{ left: `${across(point.y)}%`, top: `${down(point.x)}%` }} />)}
      <i className="picked" style={{ left: `${across(picked.y)}%`, top: `${down(picked.x)}%` }} />
      <b style={{ left: `${left}%`, width: `${right - left}%`, top: `${top}%`, height: `${bottom - top}%` }} />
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
      const area = { width: node.clientWidth, height: node.clientHeight, inset: { top: 14, right: 14, bottom: 14, left: 14 }, covered: { top: 0, right: 0, bottom: 0, left: 0 } }, fit = project(viewOf(points, area), area);
      paintMap(node, map, world, fit, []);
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
