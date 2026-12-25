/**
 * Tekstur tutupan lahan rinci di sekitar kamera: 4×4 petak yang berputar di tempat, jadi saat kamera pindah
 * hanya petak baru yang ditulis. Alfa 0 berarti petaknya belum dimuat dan shader memakai peta ringkas.
 */
import * as THREE from 'three';
import type { TerrainData, TerrainTile } from '../world/TerrainData.ts';

const SIDE = 4;

export class CoverWindow {
  readonly texture: THREE.DataTexture;
  private readonly terrain: TerrainData;
  private readonly pixels: Uint8Array;
  private readonly tile: number;
  /** Petak yang sedang mengisi tiap tempat, `baris|kolom|sudah dimuat`. */
  private readonly slots = new Array<string>(SIDE * SIDE).fill('');

  constructor(terrain: TerrainData) {
    this.terrain = terrain;
    this.tile = terrain.index.tile;
    const size = this.tile * SIDE;
    this.pixels = new Uint8Array(size * size * 4);
    this.texture = new THREE.DataTexture(this.pixels, size, size, THREE.RGBAFormat);
    this.texture.wrapS = this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.magFilter = THREE.LinearFilter; this.texture.minFilter = THREE.LinearMipmapLinearFilter; this.texture.generateMipmaps = true;
  }

  /** Lebar tekstur (m). */
  get span() { return this.terrain.tileSize * SIDE; }

  update(eye: THREE.Vector3) {
    const { terrain } = this;
    const column = Math.round((eye.x - terrain.west) / terrain.tileSize) - SIDE / 2, row = Math.round((eye.z + terrain.north) / terrain.tileSize) - SIDE / 2;
    for (let r = row; r < row + SIDE; r++) for (let c = column; c < column + SIDE; c++) {
      const slot = mod(r) * SIDE + mod(c), found = terrain.tileAt(r, c), key = `${r}|${c}|${Boolean(found)}`;
      if (this.slots[slot] === key) continue;
      this.slots[slot] = key;
      this.#fill(mod(r), mod(c), r, c, found);
      this.texture.needsUpdate = true;
    }
  }

  #fill(slotRow: number, slotColumn: number, row: number, column: number, found: TerrainTile | undefined) {
    const { tile, pixels, terrain } = this, { overview, index } = terrain, size = tile * SIDE;
    for (let y = 0; y < tile; y++) {
      const start = ((slotRow * tile + y) * size + slotColumn * tile) * 4;
      for (let x = 0; x < tile; x++) {
        const at = start + x * 4, east = (x + 0.5) * index.cell, south = (y + 0.5) * index.cell;
        const grid = found?.grid ?? overview;
        const i = found ? grid.coverIndex(east, south) : grid.coverIndex(east + column * terrain.tileSize, south + row * terrain.tileSize);
        pixels[at] = grid.cover[i]; pixels[at + 1] = grid.cover[i + 1]; pixels[at + 2] = grid.cover[i + 2]; pixels[at + 3] = found ? 255 : 0;
      }
      this.texture.addUpdateRange(start, tile * 4);
    }
  }
}

const mod = (value: number) => ((value % SIDE) + SIDE) % SIDE;
