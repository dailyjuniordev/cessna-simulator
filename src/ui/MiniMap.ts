/** Peta bergerak seperti peta di kertas grafik pilot. Ketuk bandara untuk menjadikannya tujuan. */
import { PLANE_PATH, THEME } from '../config/theme.ts';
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
  /** Gambar relief seluruh wilayah, dipakai juga oleh peta pilih misi. */
  readonly relief: HTMLCanvasElement;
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
    this.relief = drawRelief(world.terrain);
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
    g.fillStyle = THEME.paper; g.fillRect(0, 0, w, h);
    g.imageSmoothingEnabled = true;
    g.drawImage(this.relief, X(terrain.west), Y(terrain.north), (terrain.east - terrain.west) * scale, (terrain.north - terrain.south) * scale);
    drawGrid(g, w, h, X, Y, x, y, this.rangeNm);

    const last = this.trail[this.trail.length - 1];
    if (!last || Math.hypot(last.x - x, last.y - y) > 150) this.trail.push({ x, y });
    // Jejak terbang seperti garis pensil.
    g.strokeStyle = 'rgba(31,42,68,.6)'; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([1, 5]);
    g.beginPath(); this.trail.forEach((p, i) => (i ? g.lineTo(X(p.y), Y(p.x)) : g.moveTo(X(p.y), Y(p.x)))); g.lineTo(w / 2, h / 2); g.stroke(); g.setLineDash([]);

    const target = nav.isSight ? world.landmarks.find((mark) => mark.name === nav.name) : world.airports.find((airport) => nav.name.startsWith(airport.code));
    if (target) {
      // Garis rute ke tujuan, seperti ditarik dengan spidol merah.
      g.strokeStyle = THEME.signal; g.lineWidth = 2.5; g.setLineDash([8, 6]);
      g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(X(target.y), Y(target.x)); g.stroke(); g.setLineDash([]);
    }
    for (const mark of world.landmarks) if (mark !== target) handwrite(g, mark.name, X(mark.y), Y(mark.x));
    for (const vor of world.vors) drawVor(g, X(vor.y), Y(vor.x));
    this.airports = world.airports.map((airport) => ({ code: airport.code, sx: X(airport.y), sy: Y(airport.x) }));
    world.airports.forEach((airport, i) => {
      for (const { low, high } of airport.runways) {
        for (const [color, width] of [[THEME.ink, 6], ['#ffffff', 1.5]] as const) {
          g.strokeStyle = color; g.lineWidth = width; g.lineCap = 'butt';
          g.beginPath(); g.moveTo(X(low.y), Y(low.x)); g.lineTo(X(high.y), Y(high.x)); g.stroke();
        }
      }
      tag(g, airport.code, X(airport.y), Y(airport.x) - 18, airport === target ? THEME.marker : '#ffffff', TILTS[i % TILTS.length]);
    });
    if (nav.isSight && target) tag(g, nav.name, X(target.y), Y(target.x), THEME.marker, TILTS[0]);
    drawAircraft(g, w / 2, h / 2, sim.derived.euler.yaw);

    drawNorth(g);
    const { wind } = sim.derived, speed = Math.hypot(wind.x, wind.y) * 1.944;
    const from = String(Math.round((Math.atan2(-wind.y, -wind.x) / DEG + 360) % 360)).padStart(3, '0');
    drawWind(g, 10, h - 12, speed < 1 ? 'Angin tenang' : `Angin ${from}° / ${speed.toFixed(0)} kt`, speed < 1 ? null : Math.atan2(wind.y, wind.x));
    drawScale(g, w - 12, h - 14, scale);
  }
}

/** Kemiringan label bandara supaya tampak seperti stiker yang ditempel tangan (derajat). */
const TILTS = [-3, 2, -1.5, 3, -2];
const HAND = (size: number) => `700 ${size}px Caveat, "Comic Sans MS", cursive`;
const UI = (size: number, weight = 800) => `${weight} ${size}px "Plus Jakarta Sans", Arial, sans-serif`;

/** Garis kertas grafik yang ikut bergeser dengan peta; jaraknya 1, 5, atau 10 NM menurut zoom. */
function drawGrid(g: CanvasRenderingContext2D, w: number, h: number, X: (east: number) => number, Y: (north: number) => number, north: number, east: number, rangeNm: number) {
  const step = (rangeNm <= 8 ? 1 : rangeNm <= 25 ? 5 : 10) * NM, reach = (rangeNm + step / NM) * NM * 1.5;
  g.strokeStyle = 'rgba(31,42,68,.09)'; g.lineWidth = 1; g.beginPath();
  for (let e = Math.floor((east - reach) / step) * step; e <= east + reach; e += step) { const sx = Math.round(X(e)) + 0.5; g.moveTo(sx, 0); g.lineTo(sx, h); }
  for (let n = Math.floor((north - reach) / step) * step; n <= north + reach; n += step) { const sy = Math.round(Y(n)) + 0.5; g.moveTo(0, sy); g.lineTo(w, sy); }
  g.stroke();
}

/** Nama tempat ditulis tangan, dengan tepi putih supaya terbaca di atas relief. */
function handwrite(g: CanvasRenderingContext2D, text: string, sx: number, sy: number) {
  g.font = HAND(16); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = 4; g.strokeStyle = 'rgba(253,252,248,.9)'; g.strokeText(text, sx, sy);
  g.fillStyle = THEME.soft; g.fillText(text, sx, sy);
}

/** Simbol VOR seperti di peta penerbangan: segi enam bertitik tengah. */
function drawVor(g: CanvasRenderingContext2D, sx: number, sy: number) {
  g.beginPath();
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; g.lineTo(sx + Math.cos(a) * 6, sy + Math.sin(a) * 6); }
  g.closePath(); g.fillStyle = 'rgba(255,255,255,.85)'; g.fill(); g.strokeStyle = THEME.ink; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(sx, sy, 1.6, 0, Math.PI * 2); g.fillStyle = THEME.ink; g.fill();
}

/** Label stiker: kotak bertepi tinta dengan tepi potong putih, sedikit miring. */
function tag(g: CanvasRenderingContext2D, text: string, sx: number, sy: number, fill: string, tiltDeg: number) {
  g.save(); g.translate(sx, sy); g.rotate((tiltDeg * Math.PI) / 180);
  g.font = UI(11); g.textAlign = 'center'; g.textBaseline = 'middle';
  const width = g.measureText(text).width + 12, height = 18;
  g.beginPath(); g.roundRect(-width / 2, -height / 2, width, height, 6);
  g.shadowColor = 'rgba(31,42,68,.25)'; g.shadowOffsetX = 1; g.shadowOffsetY = 2;
  g.lineWidth = 6; g.strokeStyle = '#ffffff'; g.stroke(); g.shadowColor = 'transparent';
  g.fillStyle = fill; g.fill(); g.lineWidth = 1.5; g.strokeStyle = THEME.ink; g.stroke();
  g.fillStyle = THEME.ink; g.fillText(text, 0, 1);
  g.restore();
}

/** Penanda pesawat: stiker siluet stabilo dengan tepi potong putih, berputar mengikuti arah hidung. */
function drawAircraft(g: CanvasRenderingContext2D, sx: number, sy: number, yaw: number) {
  const size = 28, k = size / 24, plane = new Path2D(PLANE_PATH);
  g.save(); g.translate(sx, sy); g.rotate(yaw); g.scale(k, k); g.translate(-12, -12); g.lineJoin = 'round';
  g.shadowColor = 'rgba(31,42,68,.3)'; g.shadowOffsetX = 1.5; g.shadowOffsetY = 2.5;
  g.lineWidth = 5 / k; g.strokeStyle = '#ffffff'; g.stroke(plane); g.shadowColor = 'transparent';
  g.fillStyle = THEME.marker; g.fill(plane); g.lineWidth = 1.6 / k; g.strokeStyle = THEME.ink; g.stroke(plane);
  g.restore();
}

/** Panah utara digambar tangan di pojok kiri atas. */
function drawNorth(g: CanvasRenderingContext2D) {
  const cx = 24, cy = 26;
  g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill(); g.strokeStyle = THEME.ink; g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.moveTo(cx, cy - 21); g.lineTo(cx - 5, cy - 12); g.lineTo(cx + 5, cy - 12); g.closePath(); g.fillStyle = THEME.signal; g.fill(); g.stroke();
  g.font = HAND(18); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = THEME.ink; g.fillText('U', cx, cy + 1);
}

/** Label angin berupa stiker, dengan panah ke arah angin bertiup. `toward` dalam radian dari utara searah jarum jam. */
function drawWind(g: CanvasRenderingContext2D, left: number, bottom: number, text: string, toward: number | null) {
  g.font = UI(12, 700); g.textAlign = 'left'; g.textBaseline = 'middle';
  const arrow = toward === null ? 0 : 20, width = g.measureText(text).width + 16 + arrow, height = 22, top = bottom - height;
  g.beginPath(); g.roundRect(left, top, width, height, 8);
  g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.stroke(); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = THEME.ink; g.stroke();
  if (toward !== null) {
    g.save(); g.translate(left + 15, top + height / 2); g.rotate(toward);
    g.beginPath(); g.moveTo(0, 6); g.lineTo(0, -6); g.moveTo(-3.5, -2); g.lineTo(0, -6.5); g.lineTo(3.5, -2);
    g.strokeStyle = THEME.ink; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(); g.restore();
  }
  g.fillStyle = THEME.ink; g.fillText(text, left + 8 + arrow, top + height / 2 + 1);
}

/** Skala jarak: dua ruas hitam-putih sepanjang 1, 2, 5, 10, atau 20 NM. */
function drawScale(g: CanvasRenderingContext2D, right: number, bottom: number, scale: number) {
  const nm = [1, 2, 5, 10, 20].find((n) => n * NM * scale >= 50) ?? 20, length = nm * NM * scale, left = right - length;
  g.lineWidth = 1.5; g.strokeStyle = THEME.ink;
  g.fillStyle = THEME.ink; g.fillRect(left, bottom - 6, length / 2, 6);
  g.fillStyle = '#ffffff'; g.fillRect(left + length / 2, bottom - 6, length / 2, 6);
  g.strokeRect(left, bottom - 6, length, 6);
  handwrite(g, `${nm} NM`, right - length / 2, bottom - 16);
}

/** Relief pastel seperti peta di kertas: warna menurut ketinggian, bayangan bukit tipis, garis kontur, dan garis pantai. */
function drawRelief(terrain: TerrainData) {
  const w = Math.floor(terrain.width / SKIP), h = Math.floor(terrain.height / SKIP), canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d')!, image = g.createImageData(w, h), { heights, cover } = terrain, step = terrain.region.heightStep;
  const at = (x: number, y: number) => (Math.min(Math.max(y, 0), h - 1) * SKIP * terrain.width) + Math.min(Math.max(x, 0), w - 1) * SKIP;
  const isWater = (i: number) => cover[i * 3 + 2] > 128;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = at(x, y), o = (y * w + x) * 4, height = heights[i] * step;
    let color: number[];
    if (isWater(i)) {
      const isShore = [at(x + 1, y), at(x - 1, y), at(x, y + 1), at(x, y - 1)].some((n) => !isWater(n));
      color = isShore ? COAST : WATER;
    } else {
      const right = heights[at(x + 1, y)] * step, below = heights[at(x, y + 1)] * step;
      const shade = Math.min(Math.max(1 + (height - right + height - below) / 420, 0.82), 1.1);
      color = mix(mix(hypsometric(height), BUILT, (cover[i * 3] / 255) * 0.75), TREES, (cover[i * 3 + 1] / 255) * 0.3).map((c) => c * shade);
      const band = (value: number, every: number) => Math.floor(value / every);
      if (band(height, 1000) !== band(right, 1000) || band(height, 1000) !== band(below, 1000)) color = mix(color, CONTOUR, 0.75);
      else if (band(height, 250) !== band(right, 250) || band(height, 250) !== band(below, 250)) color = mix(color, CONTOUR, 0.4);
    }
    for (let k = 0; k < 3; k++) image.data[o + k] = color[k];
    image.data[o + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

const WATER = [191, 227, 247], COAST = [90, 169, 214], BUILT = [246, 227, 161], TREES = [176, 214, 160], CONTOUR = [150, 118, 82];
/** Warna menurut ketinggian (m), dari dataran hijau pucat ke gunung cokelat muda. */
const HYPSO: Array<[number, number[]]> = [[0, [234, 243, 223]], [300, [226, 237, 205]], [800, [236, 226, 196]], [1500, [226, 203, 166]], [2500, [212, 182, 142]]];
function hypsometric(height: number) {
  let i = 1;
  while (i < HYPSO.length - 1 && height > HYPSO[i][0]) i++;
  const [h0, c0] = HYPSO[i - 1], [h1, c1] = HYPSO[i];
  return mix(c0, c1, Math.min(Math.max((height - h0) / (h1 - h0), 0), 1));
}
const mix = (a: number[], b: number[], t: number) => a.map((v, k) => v + (b[k] - v) * t);
