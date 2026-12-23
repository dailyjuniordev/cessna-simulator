/** Penyusun geometri gabungan berwarna: banyak bentuk kecil jadi satu mesh. */
import * as THREE from 'three';

export class GeometryBuilder {
  constructor() {
    /** @type {number[]} */ this.positions = [];
    /** @type {number[]} */ this.normals = [];
    /** @type {number[]} */ this.colors = [];
    /** @type {number[]} */ this.indices = [];
  }

  /** Tambahkan geometri Three.js dengan satu warna. @param {THREE.BufferGeometry} geometry @param {THREE.ColorRepresentation} color @param {THREE.Matrix4} [matrix] */
  add(geometry, color, matrix) {
    const source = matrix ? geometry.clone().applyMatrix4(matrix) : geometry;
    const base = this.positions.length / 3, position = source.attributes.position, normal = source.attributes.normal, c = new THREE.Color(color);
    for (let i = 0; i < position.count; i++) {
      this.positions.push(position.getX(i), position.getY(i), position.getZ(i));
      this.normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      this.colors.push(c.r, c.g, c.b);
    }
    if (source.index) for (let i = 0; i < source.index.count; i++) this.indices.push(base + source.index.getX(i));
    else for (let i = 0; i < position.count; i++) this.indices.push(base + i);
    return this;
  }

  /** Kotak dengan pusat dan putaran opsional. */
  box(width, height, depth, x, y, z, color, rotation = [0, 0, 0]) {
    return this.add(new THREE.BoxGeometry(width, height, depth), color, place(x, y, z, rotation));
  }

  cylinder(top, bottom, height, x, y, z, color, rotation = [0, 0, 0], sides = 12) {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, sides), color, place(x, y, z, rotation));
  }

  /** Persegi datar di tanah. `x` = kanan, `along` = maju. */
  flat(width, length, x, along, color, y = 0) {
    return this.add(new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2), color, place(x, y, -along));
  }

  /** Segi empat bebas dari empat titik berurutan. */
  quad(a, b, c, d, color) {
    const n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(d, a)).normalize();
    const base = this.positions.length / 3, tint = new THREE.Color(color);
    for (const p of [a, b, c, d]) { this.positions.push(p.x, p.y, p.z); this.normals.push(n.x, n.y, n.z); this.colors.push(tint.r, tint.g, tint.b); }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    return this;
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

/** @param {number[]} rotation sudut Euler x, y, z */
function place(x, y, z, rotation = [0, 0, 0]) {
  const [rx, ry, rz] = rotation;
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
}
