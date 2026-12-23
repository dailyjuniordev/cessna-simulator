/** Peta bergerak. Ketuk bandara untuk menjadikannya tujuan. */
import { DEG, NM } from '../core/units.ts';
import type { NavReading } from '../game/Navigation.ts';
import type { Simulation } from '../sim/Simulation.ts';
import type { TerrainData } from '../world/TerrainData.ts';
import type { World } from '../world/World.ts';

const SKIP = 3;

export class MiniMap {
  private readonly canvas: HTMLCanvasElement;
  private readonly world: World;
  private readonly g: CanvasRenderingContext2D;
  private readonly base: HTMLCanvasElement;
  /** Jarak dari tengah ke tepi peta (NM). */
  private rangeNm = 12;
  /** Jejak terbang (m, sumbu NED). */
  trail: Array<{ x: number; y: number }> = [];
  /** Posisi bandara di layar pada gambar terakhir, untuk ketukan. */
  private airports: Array<{ code: string; sx: number; sy: number }> = [];

  constructor(canvas: HTMLCanvasElement, world: World, onSelect: (code: string) => void) {
    this.canvas = canvas;
    this.world = world;
    this.g = canvas.getContext('2d')!;
    this.base = drawRelief(world.terrain);
    canvas.addEventListener('click', (event) => {
      const box = canvas.getBoundingClientRect(), hit = this.airports.find((a) => Math.hypot(a.sx - (event.clientX - box.left), a.sy - (event.clientY - box.top)) < 26);
      if (hit) onSelect(hit.code);
    });
  }

  zoom(factor: number) { this.rangeNm = Math.min(Math.max(this.rangeNm * factor, 3), 50); }

  update(sim: Simulation, nav: NavReading) {
    const { canvas, g, world } = this, { terrain } = world, w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    const { x, y } = sim.state.position, scale = Math.min(w, h) / 2 / (this.rangeNm * NM);
    const X = (east: number) => w / 2 + (east - y) * scale, Y = (north: number) => h / 2 - (north - x) * scale;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    g.fillStyle = '#1d4a58'; g.fillRect(0, 0, w, h);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.base, X(terrain.west), Y(terrain.north), (terrain.east - terrain.west) * scale, (terrain.north - terrain.south) * scale);

    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - x, last.y - y) > 150) this.trail.push({ x, y });
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1.5; g.beginPath(); this.trail.forEach((p, i) => (i ? g.lineTo(X(p.y), Y(p.x)) : g.moveTo(X(p.y), Y(p.x)))); g.stroke();

    const write = (value: string, sx: number, sy: number, color = '#fff', weight = 400) => { g.font = `${weight} 12px B612, sans-serif`; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(10,30,34,.75)'; g.strokeText(value, sx, sy); g.fillStyle = color; g.fillText(value, sx, sy); };
    for (const mark of world.landmarks) write(mark.name, X(mark.y), Y(mark.x), '#d6e4d4');
    for (const vor of world.vors) { const sx = X(vor.y), sy = Y(vor.x); g.strokeStyle = '#9fd3ff'; g.lineWidth = 1.5; g.strokeRect(sx - 4, sy - 4, 8, 8); }
    this.airports = world.airports.map((airport) => ({ code: airport.code, sx: X(airport.y), sy: Y(airport.x) }));
    for (const airport of world.airports) {
      g.strokeStyle = '#fff'; g.lineWidth = 4;
      for (const { low, high } of airport.runways) { g.beginPath(); g.moveTo(X(low.y), Y(low.x)); g.lineTo(X(high.y), Y(high.x)); g.stroke(); }
      const isTarget = nav.name.startsWith(airport.code);
      write(airport.code, X(airport.y), Y(airport.x) - 14, isTarget ? '#ffb48f' : '#fff', 700);
      if (isTarget) { g.strokeStyle = '#ff8a64'; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(X(airport.y), Y(airport.x)); g.stroke(); g.setLineDash([]); }
    }
    g.save(); g.translate(w / 2, h / 2); g.rotate(sim.derived.euler.yaw); g.fillStyle = '#ff6b4a'; g.strokeStyle = '#fff'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
    const { wind } = sim.derived, speed = Math.hypot(wind.x, wind.y) * 1.944;
    write(`Angin ${String(Math.round((Math.atan2(-wind.y, -wind.x) / DEG + 360) % 360)).padStart(3, '0')}° / ${speed.toFixed(0)} kt`, 74, h - 12);
    write(`${this.rangeNm.toFixed(0)} NM`, w - 30, h - 12);
  }
}

/** Peta relief berbayang dari data ketinggian dan tutupan lahan. */
function drawRelief(terrain: TerrainData) {
  const w = Math.floor(terrain.width / SKIP), h = Math.floor(terrain.height / SKIP), canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!, image = g.createImageData(w, h), { heights, cover } = terrain;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * SKIP * terrain.width + x * SKIP, o = (y * w + x) * 4, height = heights[i] * terrain.region.heightStep;
    const right = heights[Math.min(i + SKIP, heights.length - 1)] * terrain.region.heightStep, below = heights[Math.min(i + SKIP * terrain.width, heights.length - 1)] * terrain.region.heightStep;
    const shade = Math.min(Math.max(1 + (height - right + height - below) / 260, 0.55), 1.4), built = cover[i * 3] / 255, water = cover[i * 3 + 2] > 128;
    const t = Math.min(height / 2200, 1);
    const color = water ? [35, 90, 106] : [96 + t * 90 + built * 70, 128 - t * 10 + built * 10, 78 + t * 30 + built * 45];
    for (let k = 0; k < 3; k++) image.data[o + k] = color[k] * (water ? 1 : shade);
    image.data[o + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}
