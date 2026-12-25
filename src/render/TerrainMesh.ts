/** Medan bertingkat detail: quadtree petak 32×32 yang makin halus di dekat kamera. */
import * as THREE from 'three';
import { CoverWindow } from './CoverWindow.ts';
import { createTerrainMaterial } from './terrainMaterial.ts';
import type { TerrainData, TerrainTile } from '../world/TerrainData.ts';

const SEGMENTS = 32, SMALLEST = 1600, BUILD_PER_FRAME = 5, CACHE_LIMIT = 520;

export class TerrainMesh {
  readonly terrain: TerrainData;
  detail: number;
  readonly material: THREE.ShaderMaterial;
  readonly group = new THREE.Group();
  private readonly index = createIndex();
  private readonly tiles = new Map<string, THREE.Mesh>();
  private readonly cover: CoverWindow;
  /** Petak terbesar, cukup untuk menutup seluruh wilayah. */
  private readonly root: { x: number; z: number; size: number };
  private frame = 0;
  private budget = 0;

  constructor(terrain: TerrainData, quality: { detail: number }) {
    this.terrain = terrain;
    this.detail = quality.detail;
    this.cover = new CoverWindow(terrain);
    this.material = createTerrainMaterial(terrain, this.cover);
    let size = SMALLEST;
    while (size < Math.max(terrain.east - terrain.west, terrain.north - terrain.south)) size *= 2;
    this.root = { x: (terrain.west + terrain.east - size) / 2, z: (-terrain.north - terrain.south - size) / 2, size };
    terrain.onTile((tile) => this.#markStale(tile));
  }

  /** @param budget petak baru yang boleh dibuat pada gambar ini */
  update(eye: THREE.Vector3, budget = BUILD_PER_FRAME) {
    this.frame++;
    this.budget = budget;
    for (const tile of this.tiles.values()) tile.visible = false;
    this.#visit(this.root.x, this.root.z, this.root.size, eye);
    this.cover.update(eye);
    this.material.uniforms.uEye.value.copy(eye);
    if (this.tiles.size > CACHE_LIMIT) this.#evict();
  }

  /** Bangun semua petak yang dibutuhkan sekaligus, dipakai saat memuat. */
  prepare(eye: THREE.Vector3) { for (let i = 0; i < 9; i++) this.update(eye, 400); }

  #visit(x: number, z: number, size: number, eye: THREE.Vector3) {
    const dx = Math.max(x - eye.x, 0, eye.x - x - size), dz = Math.max(z - eye.z, 0, eye.z - z - size);
    const distance = Math.hypot(dx, dz, eye.y * 0.8);
    const tile = this.#tile(x, z, size, true);
    if (size > SMALLEST && distance < size * this.detail) {
      const half = size / 2;
      const children = [[x, z], [x + half, z], [x, z + half], [x + half, z + half]];
      // Induk tetap tampil sampai keempat anaknya siap, supaya tidak ada lubang.
      const ready = children.map(([cx, cz]) => this.#tile(cx, cz, half, false)).every(Boolean);
      if (ready) { for (const [cx, cz] of children) this.#visit(cx, cz, half, eye); return; }
    }
    if (tile) tile.visible = true;
  }

  #tile(x: number, z: number, size: number, isRequired: boolean) {
    const key = `${x}|${z}|${size}`;
    let tile = this.tiles.get(key);
    if (!tile) {
      if (!isRequired && this.budget <= 0) return null;
      this.budget--;
      tile = this.#build(x, z, size);
      this.tiles.set(key, tile);
    } else if (tile.userData.isStale && this.budget > 0) {
      this.budget--;
      tile.geometry.dispose();
      tile.geometry = this.#shape(x, z, size);
      tile.userData.isStale = false;
    }
    tile.userData.frame = this.frame;
    return tile;
  }

  /** Data rinci baru tiba: bentuk yang tadinya memakai peta ringkas dibangun ulang saat giliran. */
  #markStale({ column, row, grid }: TerrainTile) {
    const { terrain } = this, west = terrain.west + column * grid.cell, north = -terrain.north + row * grid.cell, { tileSize } = terrain;
    for (const { userData } of this.tiles.values()) {
      if (userData.isRough || userData.x > west + tileSize || userData.x + userData.size < west || userData.z > north + tileSize || userData.z + userData.size < north) continue;
      userData.isStale = true;
    }
  }

  /** Jarak antartitik sekasar peta ringkas, jadi petak rinci tidak diperlukan. */
  #isRough(size: number) { return size / SEGMENTS >= this.terrain.overview.cell; }

  #build(x: number, z: number, size: number) {
    const mesh = new THREE.Mesh(this.#shape(x, z, size), this.material);
    mesh.position.set(x + size / 2, 0, z + size / 2);
    mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
    Object.assign(mesh.userData, { x, z, size, isRough: this.#isRough(size), isStale: false });
    this.group.add(mesh);
    return mesh;
  }

  #shape(x: number, z: number, size: number) {
    const { terrain } = this, isRough = this.#isRough(size);
    const row = SEGMENTS + 3, step = size / SEGMENTS;
    const positions = new Float32Array(row * row * 3), normals = new Float32Array(row * row * 3);
    const cx = x + size / 2, cz = z + size / 2;
    let low = Infinity, high = -Infinity;
    for (let j = 0, at = 0; j < row; j++) {
      for (let i = 0; i < row; i++, at += 3) {
        // Baris terluar adalah rok yang menutup celah antar tingkat detail.
        const isSkirt = i === 0 || j === 0 || i === row - 1 || j === row - 1;
        const px = x + Math.min(Math.max(i - 1, 0), SEGMENTS) * step, pz = z + Math.min(Math.max(j - 1, 0), SEGMENTS) * step;
        const height = isRough ? terrain.roughHeightAt(-pz, px) : terrain.heightAt(-pz, px), normal = terrain.normalAt(-pz, px, Math.max(step, 60), isRough);
        low = Math.min(low, height); high = Math.max(high, height);
        positions[at] = px - cx; positions[at + 1] = height - (isSkirt ? size * 0.03 + 5 : 0); positions[at + 2] = pz - cz;
        normals[at] = normal.y; normals[at + 1] = -normal.z; normals[at + 2] = -normal.x;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geometry.setIndex(this.index);
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (low + high) / 2, 0), Math.hypot(size * 0.71, (high - low) / 2 + size * 0.03));
    return geometry;
  }

  #evict() {
    const old = [...this.tiles].sort((a, b) => a[1].userData.frame - b[1].userData.frame).slice(0, 80);
    for (const [key, tile] of old) {
      if (tile.userData.frame === this.frame) continue;
      this.group.remove(tile); tile.geometry.dispose(); this.tiles.delete(key);
    }
  }
}

function createIndex() {
  const row = SEGMENTS + 3, list: number[] = [];
  for (let j = 0; j < row - 1; j++) {
    for (let i = 0; i < row - 1; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      list.push(a, c, b, b, c, d);
    }
  }
  return new THREE.BufferAttribute(new Uint16Array(list), 1);
}
