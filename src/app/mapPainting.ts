/** Menggambar peta misi di kanvas: relief, nama laut, dan rute. */
import type { MiniMap } from '../ui/MiniMap.ts';
import type { World } from '../world/World.ts';
import type { MapFit, Point } from './missionMap.ts';

/** Nama laut di peta: lintang dan bujur. */
const SEAS: Array<[string, number, number]> = [['Laut Jawa', -6.2, 109.2], ['Laut Jawa', -6.35, 112], ['Selat Madura', -7.5, 113.75], ['Samudra Hindia', -7.95, 107.3], ['Samudra Hindia', -8.45, 110.6]];

/** Gambar relief, nama laut, lalu rute. */
export function paintMap(canvas: HTMLCanvasElement, map: MiniMap, { terrain }: World, { scale, toX, toY }: MapFit, route: Point[], hasSeas = false) {
  const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2), g = canvas.getContext('2d')!;
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
  g.scale(ratio, ratio);
  g.imageSmoothingQuality = 'high';
  const sheet = [toX(terrain.west), toY(terrain.north), (terrain.east - terrain.west) * scale, (terrain.north - terrain.south) * scale] as const;
  g.drawImage(map.relief, ...sheet);
  if (hasSeas) {
    g.fillStyle = '#275f82'; g.font = `700 24px ${getComputedStyle(canvas).getPropertyValue('--hand')}`; g.textAlign = 'center';
    for (const [name, lat, lon] of SEAS) { const at = terrain.toLocal(lat, lon); g.fillText(name, toX(at.y), toY(at.x)); }
  }
  if (!route.length) return;
  g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([1, 9]);
  for (const [color, line] of [['#ffffff', 9], ['#1f2a44', 4.5]] as const) {
    g.strokeStyle = color; g.lineWidth = line;
    g.beginPath(); route.forEach((point, i) => (i ? g.lineTo(toX(point.y), toY(point.x)) : g.moveTo(toX(point.y), toY(point.x)))); g.stroke();
  }
}
