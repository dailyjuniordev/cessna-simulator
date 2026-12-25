/** Rumah, pohon, dan gedung tinggi di sekitar kamera, ditempatkan menurut tutupan lahan. */
import * as THREE from 'three';
import { createRandom } from '../core/random.ts';
import { GeometryBuilder } from './GeometryBuilder.ts';
import { toScene } from './coordinates.ts';
import type { World } from '../world/World.ts';

type Random = ReturnType<typeof createRandom>;
/** Satu benda yang ditempatkan: posisi adegan, putaran, skala, dan warna. */
interface ScatterItem { position: THREE.Vector3; yaw: number; scale: THREE.Vector3; color: THREE.Color }
type Placer = (random: Random, x0: number, z0: number, cell: number, count: number) => Array<ScatterItem | null>;
interface ScatterOptions { geometry: THREE.BufferGeometry; material: THREE.Material; cell: number; radius: number; perCell: number; place: Placer }

/** Di luar jarak ini (m) bandara pasti tidak menghalangi rumah dan pohon. */
const AIRPORT_REACH = 8000;
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const ROOFS = ['#a8705a', '#93604e', '#b58468', '#a3a19a', '#c4beb0', '#87918f', '#9b7a68'];
const LEAVES = ['#3f5f26', '#34541f', '#4d6c2c', '#587a35', '#2f4a1e'];

/** Kisi sel di sekitar kamera; isi tiap sel selalu sama karena benihnya dari posisi sel. */
class ScatterLayer {
  readonly cell: number;
  readonly radius: number;
  readonly perCell: number;
  readonly place: Placer;
  readonly cells: number;
  readonly mesh: THREE.InstancedMesh;
  /** Kunci sel yang sedang mengisi tiap petak. */
  readonly slots: Array<string | null>;
  readonly anchor = new THREE.Vector3();
  /** Semua instance berubah, jadi seluruh buffer dikirim ulang alih-alih per sel. Berlaku sampai benar-benar digambar. */
  private isAllDirty = false;

  constructor({ geometry, material, cell, radius, perCell, place }: ScatterOptions) {
    this.cell = cell;
    this.radius = radius;
    this.perCell = perCell;
    this.place = place;
    this.cells = (2 * radius + 1) ** 2;
    this.mesh = new THREE.InstancedMesh(geometry, material, this.cells * perCell);
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.slots = new Array(this.cells).fill(null);
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    this.mesh.onAfterRender = () => { this.isAllDirty = false; };
  }

  update(eye: THREE.Vector3, budget: number) {
    const side = 2 * this.radius + 1, cx = Math.floor(eye.x / this.cell), cz = Math.floor(eye.z / this.cell);
    if (Math.hypot(eye.x - this.anchor.x, eye.z - this.anchor.z) > 20000) this.#moveAnchor(cx, cz);
    let filled = 0;
    for (let ring = 0; ring <= this.radius && filled < budget; ring++) {
      for (let dx = -ring; dx <= ring && filled < budget; dx++) {
        for (let dz = -ring; dz <= ring && filled < budget; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const x = cx + dx, z = cz + dz, slot = mod(x, side) * side + mod(z, side), key = `${x},${z}`;
          if (this.slots[slot] === key) continue;
          this.slots[slot] = key;
          this.#fill(slot, x, z);
          filled++;
        }
      }
    }
    if (filled) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }

  /** Isi ulang sel di dalam satu petak (koordinat adegan), karena data tanahnya baru dimuat. */
  refresh(x0: number, z0: number, size: number) {
    this.slots.forEach((key, slot) => {
      if (!key) return;
      const [x, z] = key.split(',').map((value) => Number(value) * this.cell);
      if (x + this.cell > x0 && x < x0 + size && z + this.cell > z0 && z < z0 + size) this.slots[slot] = null;
    });
  }

  /** Titik acuan ikut berpindah supaya matriks instance tetap kecil dan presisi. */
  #moveAnchor(cx: number, cz: number) {
    this.anchor.set(cx * this.cell, 0, cz * this.cell);
    this.mesh.position.copy(this.anchor);
    this.slots.fill(null);
    for (let i = 0; i < this.mesh.count; i++) this.mesh.setMatrixAt(i, HIDDEN);
    this.isAllDirty = true;
    this.mesh.instanceMatrix.clearUpdateRanges();
    this.mesh.instanceColor?.clearUpdateRanges();
  }

  #fill(slot: number, x: number, z: number) {
    const random = createRandom((x * 73856093) ^ (z * 19349663) ^ this.perCell);
    const items = this.place(random, x * this.cell, z * this.cell, this.cell, this.perCell);
    if (!this.isAllDirty) {
      // Kirim hanya bagian sel ini ke kartu grafis: 16 angka matriks dan 3 angka warna per instance.
      this.mesh.instanceMatrix.addUpdateRange(slot * this.perCell * 16, this.perCell * 16);
      this.mesh.instanceColor?.addUpdateRange(slot * this.perCell * 3, this.perCell * 3);
    }
    for (let i = 0; i < this.perCell; i++) {
      const item = items[i], at = slot * this.perCell + i;
      if (!item) { this.mesh.setMatrixAt(at, HIDDEN); continue; }
      M.compose(P.copy(item.position).sub(this.anchor), Q.setFromAxisAngle(UP, item.yaw), item.scale);
      this.mesh.setMatrixAt(at, M);
      this.mesh.setColorAt(at, item.color);
    }
  }
}
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const mod = (a: number, n: number) => ((a % n) + n) % n;

export class Scenery {
  readonly world: World;
  readonly group = new THREE.Group();
  private readonly houses: ScatterLayer;
  private readonly trees: ScatterLayer;
  /** Lepaskan langganan data medan sebelum objek ini dibuang. */
  readonly dispose: () => void;

  constructor(world: World, quality: { scenery: number }) {
    this.world = world;
    const lambert = () => new THREE.MeshLambertMaterial({ vertexColors: true });
    const isClear = (x: number, y: number) => world.airports.every((airport) => Math.max(Math.abs(x - airport.x), Math.abs(y - airport.y)) > AIRPORT_REACH || airport.runways.every((runway) => {
      const at = world.runwayPosition(runway.low, x, y);
      return at.along < -700 || at.along > runway.length + 700 || Math.abs(at.right - airport.apronSide * 100) > 480 || (Math.abs(at.right) > 160 && (at.along < -260 || at.along > runway.length + 260));
    }));
    const scatter = (kind: 'built' | 'trees', threshold: number, makeItem: (random: Random) => Omit<ScatterItem, 'position'>): Placer => (random, x0, z0, cell, count) => {
      const items: Array<ScatterItem | null> = [];
      for (let i = 0; i < count; i++) {
        const sx = x0 + random.next() * cell, sz = z0 + random.next() * cell, north = -sz, east = sx, roll = random.next();
        const cover = world.terrain.coverAt(north, east);
        const item = makeItem(random);
        if (cover[kind] < threshold || cover.water > 0.3 || roll > cover[kind] || !isClear(north, east)) { items.push(null); continue; }
        items.push({ ...item, position: new THREE.Vector3(sx, world.terrain.heightAt(north, east) - 0.4, sz) });
      }
      return items;
    };
    const pick = (random: Random, list: string[]) => new THREE.Color(list[Math.floor(random.next() * list.length)]);
    this.houses = new ScatterLayer({
      geometry: houseGeometry(), material: lambert(), cell: 260, radius: quality.scenery, perCell: 26,
      place: scatter('built', 0.35, (r) => ({ yaw: Math.floor(r.next() * 4) * 1.5708 + 0.2, scale: new THREE.Vector3(r.range(9, 20), r.next() > 0.93 ? r.range(12, 26) : r.range(4, 8), r.range(9, 18)), color: pick(r, ROOFS) })),
    });
    this.trees = new ScatterLayer({
      geometry: treeGeometry(), material: lambert(), cell: 150, radius: quality.scenery, perCell: 22,
      place: scatter('trees', 0.2, (r) => ({ yaw: r.next() * 6.28, scale: new THREE.Vector3(1, 1, 1).multiplyScalar(r.range(7, 15)), color: pick(r, LEAVES) })),
    });
    const skyline = buildSkyline(world), { terrain } = world;
    this.group.add(this.houses.mesh, this.trees.mesh, skyline.group);
    this.dispose = terrain.onTile(({ column, row, grid }) => {
      for (const layer of [this.houses, this.trees]) layer.refresh(terrain.west + column * grid.cell, -terrain.north + row * grid.cell, terrain.tileSize);
      skyline.settle();
    });
  }

  update(eye: THREE.Vector3, budget = 6) {
    const height = eye.y - this.world.terrain.heightAt(-eye.z, eye.x);
    this.houses.mesh.visible = height < 2600; this.trees.mesh.visible = height < 1500;
    if (this.houses.mesh.visible) this.houses.update(eye, budget);
    if (this.trees.mesh.visible) this.trees.update(eye, budget);
  }
}

/** Rumah satuan 1×1×1 dengan atap limas; badan putih, atap mengikuti warna instance. */
function houseGeometry() {
  const b = new GeometryBuilder(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  b.box(0.9, 0.7, 0.9, 0, 0.35, 0, '#d9d2c4');
  const [a, c, d, e] = [v(-0.5, 0.68, 0.5), v(0.5, 0.68, 0.5), v(0.5, 0.68, -0.5), v(-0.5, 0.68, -0.5)], r1 = v(0, 1, 0.2), r2 = v(0, 1, -0.2);
  b.quad(c, d, r2, r1, '#ffffff').quad(e, a, r1, r2, '#ffffff').quad(a, c, r1, r1, '#ffffff').quad(d, e, r2, r2, '#ffffff');
  return b.build();
}

function treeGeometry() {
  const b = new GeometryBuilder(), crown = new THREE.IcosahedronGeometry(0.42, 1);
  b.cylinder(0.035, 0.06, 0.4, 0, 0.2, 0, '#6b5a44', [0, 0, 0], 5);
  b.add(crown, '#ffffff', new THREE.Matrix4().makeScale(1, 0.8, 1).setPosition(0, 0.62, 0));
  b.add(crown, '#d8e0c8', new THREE.Matrix4().makeScale(0.6, 0.55, 0.6).setPosition(0.16, 0.9, 0.08));
  return b.build();
}

/** Kelompok gedung tinggi di pusat Jakarta dan Bandung, plus tugu di Lapangan Merdeka. */
function buildSkyline(world: World) {
  const group = new THREE.Group(), random = createRandom(45), towers: Array<{ x: number; y: number; height: number }> = [];
  const cluster = (lat: number, lon: number, count: number, spread: number, tall: number) => {
    const centre = world.terrain.toLocal(lat, lon);
    for (let i = 0; i < count; i++) towers.push({ x: centre.x + random.normal() * spread, y: centre.y + random.normal() * spread * 0.6, height: random.range(0.3, 1) ** 1.5 * tall + 35 });
  };
  cluster(-6.195, 106.823, 70, 700, 220); cluster(-6.215, 106.818, 90, 800, 250); cluster(-6.228, 106.83, 70, 800, 230);
  cluster(-6.17, 106.79, 30, 900, 170); cluster(-6.245, 106.8, 40, 1200, 150); cluster(-6.915, 107.61, 34, 1500, 90);
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), windowMaterial(), towers.length);
  const origin = toScene({ ...world.terrain.toLocal(-6.21, 106.82), z: 0 });
  mesh.position.copy(origin); mesh.frustumCulled = false;
  const shapes = towers.map((tower, i) => {
    const shape = { yaw: random.range(-0.2, 0.4), scale: new THREE.Vector3(random.range(24, 48), tower.height, random.range(24, 44)) };
    mesh.setColorAt(i, new THREE.Color().setHSL(random.range(0.52, 0.62), random.range(0.03, 0.2), random.range(0.45, 0.78)));
    return shape;
  });
  const monument = new GeometryBuilder();
  monument.box(45, 4, 45, 0, 2, 0, '#d8d4ca').box(30, 3, 30, 0, 15, 0, '#e5e1d6').cylinder(1.4, 4, 112, 0, 70, 0, '#efece4', [0, 0, 0], 4).cylinder(0.4, 3.2, 9, 0, 130, 0, '#e3b23c');
  const tower = new THREE.Mesh(monument.build(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  const place = world.terrain.toLocal(-6.17539, 106.82715);
  /** Dudukkan semua gedung di tanah menurut data yang sudah dimuat. */
  const settle = () => {
    towers.forEach(({ x, y }, i) => {
      M.compose(toScene({ x, y, z: -world.terrain.heightAt(x, y) + 3 }).sub(origin), Q.setFromAxisAngle(UP, shapes[i].yaw), shapes[i].scale);
      mesh.setMatrixAt(i, M);
    });
    mesh.instanceMatrix.needsUpdate = true;
    toScene({ ...place, z: -world.terrain.heightAt(place.x, place.y) }, tower.position);
  };
  settle();
  group.add(mesh, tower);
  group.userData.windows = mesh.material;
  return { group, settle };
}

function windowMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 256;
  const g = canvas.getContext('2d')!, random = createRandom(9);
  g.fillStyle = '#c4ccd2'; g.fillRect(0, 0, 64, 256);
  for (let y = 4; y < 256; y += 8) for (let x = 3; x < 64; x += 8) { g.fillStyle = random.next() > 0.5 ? '#4d6472' : '#5f7886'; g.fillRect(x, y, 6, 5); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map: texture });
}
