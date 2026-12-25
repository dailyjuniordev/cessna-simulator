/**
 * Ketinggian dan tutupan lahan dalam koordinat lokal: x utara, y timur (m).
 * Peta ringkas 800 m selalu ada; petak 100 m dimuat di sekitar pesawat dan dilepas lagi setelah jauh.
 */
import { clamp } from '../core/math.ts';
import { decodePng } from '../core/png.ts';
import { Grid } from './Grid.ts';
import type { Vec3 } from '../core/math.ts';

const INDEX = './data/terrain.json', FOLDER = './data/terrain/';
/** Jarak petak rinci yang selalu disiapkan di sekitar pesawat (m). */
export const DETAIL_RADIUS = 30_000;
const KEEP_RADIUS = 90_000, CHECK_EVERY = 1000, RETRY_AFTER = 10_000;

/** Isi data/terrain.json, dibuat `tools/cut_terrain.ts`. */
export interface TerrainIndex {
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
  /** Piksel per sisi petak. */
  tile: number;
  /** Piksel rinci per piksel peta ringkas. */
  overviewStep: number;
  /** Berubah setiap kali isi petak berubah, supaya simpanan browser tidak tercampur. */
  version: string;
  /** Ketinggian bandara (menurut kode) dan tempat bernama (m). */
  elevations: Record<string, number>;
}

/** Satu petak rinci beserta letaknya dalam piksel seluruh wilayah. */
export interface TerrainTile { column: number; row: number; grid: Grid }

async function fetchPng(name: string, version: string) {
  const url = `${FOLDER}${name}?v=${version}`, response = await fetch(url);
  if (!response.ok) throw new Error(`Gagal memuat ${url} (${response.status})`);
  return decodePng(await response.arrayBuffer());
}

export class TerrainData {
  readonly index: TerrainIndex;
  readonly overview: Grid;
  readonly tiles = new Map<number, TerrainTile>();
  /** Tepi wilayah dalam koordinat lokal. */
  readonly north: number;
  readonly west: number;
  readonly south: number;
  readonly east: number;
  /** Ukuran satu petak (m). */
  readonly tileSize: number;
  private readonly columns: number;
  private readonly rows: number;
  private readonly pending = new Map<number, Promise<void>>();
  private readonly failedAt = new Map<number, number>();
  private readonly listeners = new Set<(tile: TerrainTile) => void>();
  /** Dipanggil saat petak di sekitar pesawat gagal dimuat. */
  onMissing = () => {};
  private followed = { x: Infinity, y: Infinity, at: 0 };

  static async load() {
    const response = await fetch(INDEX);
    if (!response.ok) throw new Error(`Gagal memuat ${INDEX} (${response.status})`);
    const index: TerrainIndex = await response.json();
    const [height, cover] = await Promise.all([fetchPng('overview-height.png', index.version), fetchPng('overview-cover.png', index.version)]);
    return new TerrainData(index, new Grid({ cell: index.cell * index.overviewStep, step: index.heightStep, width: height.width, height: height.height, heights: height.data, cover: cover.data }));
  }

  constructor(index: TerrainIndex, overview: Grid) {
    this.index = index;
    this.overview = overview;
    this.north = (index.latNorth - index.lat0) * index.metersPerLat;
    this.west = (index.lonWest - index.lon0) * index.metersPerLon;
    this.south = this.north - index.height * index.cell;
    this.east = this.west + index.width * index.cell;
    this.tileSize = index.tile * index.cell;
    this.columns = Math.ceil(index.width / index.tile);
    this.rows = Math.ceil(index.height / index.tile);
  }

  toLocal(lat: number, lon: number): { x: number; y: number } {
    const { lat0, lon0, metersPerLat, metersPerLon } = this.index;
    return { x: (lat - lat0) * metersPerLat, y: (lon - lon0) * metersPerLon };
  }

  /** Ketinggian bandara atau tempat bernama, tersedia sebelum petaknya dimuat. */
  elevationOf(name: string) {
    const elevation = this.index.elevations[name];
    if (elevation === undefined) throw new Error(`Ketinggian ${name} belum ada. Jalankan bun tools/cut_terrain.ts`);
    return elevation;
  }

  /** Ketinggian tanah (m di atas laut) dari data terbaik yang sudah dimuat. */
  heightAt(x: number, y: number) {
    const { cell, tile, width, height } = this.index, east = y - this.west, south = this.north - x;
    const column = clamp(Math.floor(east / cell - 0.5), 0, width - 2), row = clamp(Math.floor(south / cell - 0.5), 0, height - 2);
    const found = this.tiles.get(Math.floor(row / tile) * this.columns + Math.floor(column / tile));
    return found ? found.grid.heightAt(east - found.column * cell, south - found.row * cell) : this.overview.heightAt(east, south);
  }

  /** Ketinggian dari peta ringkas, untuk medan yang jauh. */
  roughHeightAt(x: number, y: number) { return this.overview.heightAt(y - this.west, this.north - x); }

  /** Vektor tegak lurus permukaan (NED, mengarah ke atas). */
  normalAt(x: number, y: number, reach = 60, isRough = false): Vec3 {
    const at = (north: number, east: number) => (isRough ? this.roughHeightAt(north, east) : this.heightAt(north, east));
    const dx = (at(x + reach, y) - at(x - reach, y)) / (2 * reach), dy = (at(x, y + reach) - at(x, y - reach)) / (2 * reach);
    const n = 1 / Math.hypot(dx, dy, 1);
    return { x: -dx * n, y: -dy * n, z: -n };
  }

  /** Bagian lahan 0–1: {built, trees, water}. */
  coverAt(x: number, y: number) {
    const { cell, tile, width, height } = this.index, east = y - this.west, south = this.north - x;
    const column = clamp(Math.floor(east / cell), 0, width - 1), row = clamp(Math.floor(south / cell), 0, height - 1);
    const found = this.tiles.get(Math.floor(row / tile) * this.columns + Math.floor(column / tile));
    const grid = found?.grid ?? this.overview;
    const i = found ? grid.coverIndex(east - found.column * cell, south - found.row * cell) : grid.coverIndex(east, south);
    return { built: grid.cover[i] / 255, trees: grid.cover[i + 1] / 255, water: grid.cover[i + 2] / 255 };
  }

  /** Petak rinci di baris dan kolom petak tertentu, bila sudah dimuat. */
  tileAt(row: number, column: number) {
    return row >= 0 && column >= 0 && row < this.rows && column < this.columns ? this.tiles.get(row * this.columns + column) : undefined;
  }

  /** Nomor petak yang menyentuh lingkaran di sekitar satu titik, yang terdekat dulu. */
  #near(x: number, y: number, radius: number) {
    const { tileSize } = this, east = y - this.west, south = this.north - x, found: Array<{ id: number; distance: number }> = [];
    for (let row = 0; row < this.rows; row++) for (let column = 0; column < this.columns; column++) {
      const dx = Math.max(column * tileSize - east, 0, east - (column + 1) * tileSize), dy = Math.max(row * tileSize - south, 0, south - (row + 1) * tileSize);
      const distance = Math.hypot(dx, dy);
      if (distance <= radius) found.push({ id: row * this.columns + column, distance });
    }
    return found.sort((a, b) => a.distance - b.distance).map(({ id }) => id);
  }

  isReady(x: number, y: number, radius = DETAIL_RADIUS) { return this.#near(x, y, radius).every((id) => this.tiles.has(id)); }

  /** Muat semua petak di sekitar satu titik. Gagal bila salah satunya tidak bisa diambil. */
  async loadAround(x: number, y: number, { radius = DETAIL_RADIUS, onProgress = () => {} }: { radius?: number; onProgress?: (fraction: number) => void } = {}) {
    const ids = this.#near(x, y, radius).filter((id) => !this.tiles.has(id));
    let done = 0;
    await Promise.all(ids.map((id) => this.#load(id).then(() => onProgress(++done / ids.length))));
  }

  /** Dipanggil tiap gambar: siapkan petak di depan dan lepaskan yang sudah jauh. Petak yang gagal dicoba lagi nanti. */
  follow(x: number, y: number) {
    const now = performance.now(), { followed } = this;
    if (Math.hypot(x - followed.x, y - followed.y) < CHECK_EVERY && now - followed.at < RETRY_AFTER) return;
    this.followed = { x, y, at: now };
    for (const id of this.#near(x, y, DETAIL_RADIUS)) {
      if (this.tiles.has(id) || now - (this.failedAt.get(id) ?? -Infinity) < RETRY_AFTER) continue;
      this.#load(id).catch((error) => { this.failedAt.set(id, performance.now()); console.warn('Petak medan belum termuat', error); this.onMissing(); });
    }
    const kept = new Set(this.#near(x, y, KEEP_RADIUS));
    for (const id of this.tiles.keys()) if (!kept.has(id)) this.tiles.delete(id);
  }

  /** Beri tahu setiap kali satu petak selesai dimuat. Mengembalikan fungsi untuk berhenti. */
  onTile(listener: (tile: TerrainTile) => void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  #load(id: number) {
    const running = this.pending.get(id);
    if (running) return running;
    const row = Math.floor(id / this.columns), column = id % this.columns, { cell, heightStep, tile, version } = this.index;
    const task = Promise.all([fetchPng(`${row}-${column}-height.png`, version), fetchPng(`${row}-${column}-cover.png`, version)]).then(([height, cover]) => {
      const grid = new Grid({ cell, step: heightStep, width: height.width, height: height.height, heights: height.data, cover: cover.data, coverWidth: cover.width });
      const loaded = { column: column * tile, row: row * tile, grid };
      this.tiles.set(id, loaded);
      this.failedAt.delete(id);
      for (const listener of this.listeners) listener(loaded);
    }).finally(() => { this.pending.delete(id); });
    this.pending.set(id, task);
    return task;
  }

  contains(x: number, y: number, margin = 0) {
    return x < this.north - margin && x > this.south + margin && y > this.west + margin && y < this.east - margin;
  }
}
