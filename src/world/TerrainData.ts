/** Grid ketinggian dan tutupan lahan 100 m, dalam koordinat lokal: x utara, y timur (m). */
import { clamp } from '../core/math.ts';
import { decodePng } from '../core/png.ts';
import type { Vec3 } from '../core/math.ts';

const FILES = { height: './data/height.png', cover: './data/cover.png', region: './data/region.json' };
const EXPECTED_BYTES = 4_470_000;

/** Isi data/region.json: titik acuan, skala, dan ukuran grid. */
export interface Region {
  lat0: number;
  lon0: number;
  metersPerLat: number;
  metersPerLon: number;
  latNorth: number;
  lonWest: number;
  cell: number;
  width: number;
  height: number;
  heightStep: number;
  airportElevation: Record<string, number>;
}

/** Unduh sambil melaporkan jumlah byte yang diterima. */
async function download(url: string, onBytes: (bytes: number) => void) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Gagal memuat ${url} (${response.status})`);
  const reader = response.body.getReader(), parts: Uint8Array<ArrayBuffer>[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    onBytes(value.length);
  }
  return new Blob(parts).arrayBuffer();
}

export class TerrainData {
  region: Region;
  heights: Uint8Array | Uint16Array;
  /** RGB per piksel: terbangun, pepohonan, air. */
  cover: Uint8Array | Uint16Array;
  width: number;
  height: number;
  /** Sudut barat laut grid dalam koordinat lokal. */
  north: number;
  west: number;
  south: number;
  east: number;

  static async load(onProgress: (fraction: number) => void) {
    let received = 0;
    const count = (bytes: number) => { received += bytes; onProgress(Math.min(received / EXPECTED_BYTES, 1)); };
    const region: Region = await (await fetch(FILES.region)).json();
    const [height, cover] = await Promise.all([download(FILES.height, count).then(decodePng), download(FILES.cover, count).then(decodePng)]);
    return new TerrainData(region, height.data, cover.data);
  }

  constructor(region: Region, heights: Uint8Array | Uint16Array, cover: Uint8Array | Uint16Array) {
    this.region = region;
    this.heights = heights;
    this.cover = cover;
    this.width = region.width;
    this.height = region.height;
    this.north = (region.latNorth - region.lat0) * region.metersPerLat;
    this.west = (region.lonWest - region.lon0) * region.metersPerLon;
    this.south = this.north - this.height * region.cell;
    this.east = this.west + this.width * region.cell;
  }

  toLocal(lat: number, lon: number): { x: number; y: number } {
    const { lat0, lon0, metersPerLat, metersPerLon } = this.region;
    return { x: (lat - lat0) * metersPerLat, y: (lon - lon0) * metersPerLon };
  }

  /** Ketinggian tanah (m di atas laut), interpolasi bilinear. */
  heightAt(x: number, y: number) {
    const { cell, heightStep } = this.region;
    const column = clamp((y - this.west) / cell - 0.5, 0, this.width - 1.001);
    const row = clamp((this.north - x) / cell - 0.5, 0, this.height - 1.001);
    const c = Math.floor(column), r = Math.floor(row), fc = column - c, fr = row - r;
    const i = r * this.width + c, h = this.heights;
    const top = h[i] * (1 - fc) + h[i + 1] * fc;
    const bottom = h[i + this.width] * (1 - fc) + h[i + this.width + 1] * fc;
    return (top * (1 - fr) + bottom * fr) * heightStep;
  }

  /** Vektor tegak lurus permukaan (NED, mengarah ke atas). */
  normalAt(x: number, y: number, reach = 60): Vec3 {
    const dx = (this.heightAt(x + reach, y) - this.heightAt(x - reach, y)) / (2 * reach);
    const dy = (this.heightAt(x, y + reach) - this.heightAt(x, y - reach)) / (2 * reach);
    const n = 1 / Math.hypot(dx, dy, 1);
    return { x: -dx * n, y: -dy * n, z: -n };
  }

  /** Bagian lahan 0–1: {built, trees, water}. */
  coverAt(x: number, y: number) {
    const column = clamp(Math.floor((y - this.west) / this.region.cell), 0, this.width - 1);
    const row = clamp(Math.floor((this.north - x) / this.region.cell), 0, this.height - 1);
    const i = (row * this.width + column) * 3;
    return { built: this.cover[i] / 255, trees: this.cover[i + 1] / 255, water: this.cover[i + 2] / 255 };
  }

  contains(x: number, y: number, margin = 0) {
    return x < this.north - margin && x > this.south + margin && y > this.west + margin && y < this.east - margin;
  }
}
