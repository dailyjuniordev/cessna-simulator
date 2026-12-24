/**
 * Model Walet 180, dibangun dari kode. Sumbu: −z depan, +x kanan, +y atas, titik nol di titik berat.
 * Bidang kendali, propeller, dan roda digerakkan dari keadaan simulasi.
 */
import * as THREE from 'three';
import { DEG } from '../core/units.ts';
import { GeometryBuilder } from './GeometryBuilder.ts';
import { addInkOutlines, createInkMaterial } from './inkOutline.ts';
import { BODY, LIVERY, createLiveryTexture } from './livery.ts';
import type { Controls } from '../sim/controls.ts';
import type { SimState } from '../sim/Simulation.ts';

/** Penampang badan: [z, pusat y, setengah lebar, setengah tinggi, kekotakan]. */
const FUSELAGE = [
  [-2.0, -0.07, 0.32, 0.3, 2.4], [-1.92, -0.06, 0.45, 0.42, 2.6], [-1.6, -0.05, 0.51, 0.49, 2.8], [-0.95, -0.06, 0.54, 0.53, 3],
  [-0.62, 0.08, 0.55, 0.68, 3], [-0.3, 0.16, 0.56, 0.8, 3.2], [0.2, 0.17, 0.57, 0.81, 3.2], [0.9, 0.17, 0.56, 0.8, 3.1], [1.5, 0.17, 0.51, 0.74, 2.9],
  [2.1, 0.17, 0.42, 0.6, 2.6], [2.9, 0.17, 0.3, 0.43, 2.4], [4.0, 0.2, 0.19, 0.28, 2.2], [5.1, 0.25, 0.1, 0.19, 2], [5.6, 0.28, 0.05, 0.12, 2],
];
const AIRFOIL = [[0, 0], [0.025, 0.045], [0.1, 0.085], [0.25, 0.115], [0.45, 0.108], [0.62, 0.082], [0.76, 0.055], [0.76, -0.02], [0.45, -0.035], [0.15, -0.034], [0.03, -0.022]];

export class AircraftModel {
  readonly root = new THREE.Group();
  readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  private readonly materials: { paint: THREE.MeshStandardMaterial; dark: THREE.MeshStandardMaterial };
  private flaps: THREE.Group[] = [];
  private ailerons: THREE.Group[] = [];
  private rudder: THREE.Group;
  private elevator: THREE.Group;
  private wheels: Array<{ group: THREE.Group; restY: number }>;
  private propeller: THREE.Group;
  private blades: THREE.Mesh;
  private disc: THREE.Mesh;
  private navLights: THREE.Mesh[];
  private beacon: THREE.Mesh;
  /** Garis tinta badan; disembunyikan di kokpit karena kamera ada di dalam badan. */
  private fuselageOutline: THREE.Mesh;

  constructor() {
    const paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.05 });
    const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 });
    this.materials = { paint, dark };
    const fuselage = new THREE.Mesh(fuselageGeometry(), new THREE.MeshStandardMaterial({ map: createLiveryTexture(), roughness: 0.3, metalness: 0.05 }));
    this.root.add(fuselage);
    this.#addWings(paint);
    this.#addTail(paint);
    this.#addGear(paint, dark);
    this.#addPropeller();
    this.#addLights();
    const glowing = new Set<THREE.Object3D>([...this.navLights, this.beacon, this.disc]);
    const outlines = addInkOutlines(this.root, createInkMaterial(), (mesh) => glowing.has(mesh));
    this.fuselageOutline = outlines.find((outline) => outline.parent === fuselage)!;
    this.shadow = createShadow();
  }

  #addWings(material: THREE.Material) {
    const b = new GeometryBuilder(), strut = new GeometryBuilder();
    for (const side of [-1, 1]) {
      addWing(b, side);
      const from = new THREE.Vector3(side * 0.54, -0.38, -0.12), to = new THREE.Vector3(side * 2.55, 0.86, -0.18);
      strut.add(rod(from, to, 0.03, 0.09), LIVERY.white);
    }
    this.root.add(new THREE.Mesh(b.build(), material), new THREE.Mesh(strut.build(), material));
    for (const side of [-1, 1]) {
      const flap = hingedPanel(2.2, 0.4, 0.4, LIVERY.white, material), aileron = hingedPanel(2.2, 0.38, 0.27, LIVERY.white, material);
      flap.position.set(side * 1.72, 0.99, 0.49); aileron.position.set(side * 4.02, 1.04, 0.42);
      flap.rotation.z = side * 0.03; aileron.rotation.z = side * 0.03;
      this.root.add(flap, aileron); this.flaps.push(flap); this.ailerons.push(aileron);
    }
  }

  #addTail(material: THREE.Material) {
    const b = new GeometryBuilder();
    b.add(slab([[4.15, 0.4], [5.05, 1.72], [5.42, 1.74], [5.36, 0.32]], 0.07), LIVERY.marker);
    b.add(slab([[3.3, 0.45], [4.4, 0.72], [4.3, 0.38]], 0.05), LIVERY.white);
    for (const side of [-1, 1]) b.add(flatPanel([[0.05, 4.55], [1.66, 4.82], [1.66, 5.2], [0.05, 5.2]], side, 0.34, 0.06), LIVERY.white);
    this.root.add(new THREE.Mesh(b.build(), material));
    this.rudder = new THREE.Group();
    this.rudder.add(new THREE.Mesh(new GeometryBuilder().add(slab([[0, -0.02], [0.06, 1.36], [0.42, 1.36], [0.4, 0.05]], 0.05), LIVERY.ink).build(), material));
    this.rudder.position.set(0, 0.36, 5.4);
    this.elevator = new THREE.Group();
    this.elevator.add(new THREE.Mesh(new GeometryBuilder().box(3.3, 0.045, 0.36, 0, 0, 0.18, LIVERY.white).box(0.3, 0.046, 0.37, 1.55, 0, 0.18, LIVERY.marker).box(0.3, 0.046, 0.37, -1.55, 0, 0.18, LIVERY.marker).build(), material));
    this.elevator.position.set(0, 0.34, 5.21);
    this.root.add(this.rudder, this.elevator);
  }

  #addGear(material: THREE.Material, dark: THREE.Material) {
    this.wheels = [[0, -1.02, -1.26, 0.18], [-1.27, -1.0, 0.4, 0.21], [1.27, -1.0, 0.4, 0.21]].map(([x, y, z, radius]) => {
      const wheel = new THREE.Group(), side = Math.sign(x);
      const legs = new GeometryBuilder(), fairing = new THREE.SphereGeometry(1, 16, 10);
      if (side) legs.add(rod(new THREE.Vector3(-side * 0.85, 0.52, -0.06), new THREE.Vector3(0, 0.06, 0), 0.045, 0.13), LIVERY.white);
      else legs.add(rod(new THREE.Vector3(0, 0.62, 0.02), new THREE.Vector3(0, 0.1, 0), 0.05, 0.05), '#c9ccce');
      legs.add(fairing, LIVERY.white, new THREE.Matrix4().makeScale(0.12, radius * 0.92, 0.42).setPosition(side * 0.02, 0.05, 0.06));
      legs.add(fairing, LIVERY.ink, new THREE.Matrix4().makeScale(0.123, radius * 0.35, 0.43).setPosition(side * 0.02, 0.05, 0.065));
      const tyre = new THREE.Mesh(new GeometryBuilder().cylinder(radius, radius, 0.13, 0, 0, 0, '#17181a', [0, 0, Math.PI / 2], 20).cylinder(0.08, 0.08, 0.14, 0, 0, 0, '#a9adb0', [0, 0, Math.PI / 2], 10).build(), dark);
      wheel.add(new THREE.Mesh(legs.build(), material), tyre);
      wheel.position.set(x, y, z);
      this.root.add(wheel);
      return { group: wheel, restY: y };
    });
  }

  #addPropeller() {
    this.propeller = new THREE.Group();
    const blades = new GeometryBuilder();
    for (const turn of [0, Math.PI]) {
      const blade = new THREE.BoxGeometry(0.15, 0.94, 0.025, 1, 6), p = blade.attributes.position;
      for (let i = 0; i < p.count; i++) { const reach = p.getY(i) + 0.47, twist = 0.95 - reach * 0.75, x = p.getX(i) * (1 - (reach - 0.5) ** 2 * 1.4), z = p.getZ(i); p.setXYZ(i, x * Math.cos(twist) - z * Math.sin(twist), reach + 0.02, x * Math.sin(twist) + z * Math.cos(twist)); }
      blade.computeVertexNormals();
      blades.add(blade, '#2b2d2f', new THREE.Matrix4().makeRotationZ(turn));
    }
    this.blades = new THREE.Mesh(blades.build(), this.materials.dark);
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(0.965, 48), new THREE.MeshBasicMaterial({ map: discTexture(), transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }));
    const spinner = new THREE.Mesh(new GeometryBuilder().add(new THREE.SphereGeometry(0.17, 20, 12), LIVERY.marker, new THREE.Matrix4().makeScale(1, 1, 1.75)).build(), this.materials.paint);
    this.propeller.add(this.blades, spinner);
    this.propeller.position.set(0, -0.08, -2.08); this.disc.position.copy(this.propeller.position);
    this.root.add(this.propeller, this.disc);
  }

  #addLights() {
    const lamp = (x: number, y: number, z: number, color: THREE.ColorRepresentation) => { const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color, toneMapped: false })); mesh.position.set(x, y, z); this.root.add(mesh); return mesh; };
    this.navLights = [lamp(-5.52, 1.1, -0.35, '#ff2a1a'), lamp(5.52, 1.1, -0.35, '#25ff62'), lamp(0, 0.4, 5.82, '#ffffff')];
    this.beacon = lamp(0, 1.8, 5.2, '#ff3020');
  }

  /** Kamera kokpit ada di dalam badan: garis tinta badan akan menutupi pandangan, jadi disembunyikan. */
  setCockpitView(isCockpit: boolean) { this.fuselageOutline.visible = !isCockpit; }

  update(state: SimState, controls: Controls, dt: number) {
    const { surfaces, engine } = state;
    this.elevator.rotation.x = surfaces.elevator;
    this.rudder.rotation.y = surfaces.rudder;
    this.ailerons[0].rotation.x = surfaces.aileron; this.ailerons[1].rotation.x = -surfaces.aileron;
    for (const flap of this.flaps) flap.rotation.x = surfaces.flaps * DEG;
    this.propeller.rotation.z -= Math.min((engine.rpm / 60) * 2 * Math.PI * dt, 2.2);
    const isBlurred = engine.rpm > 420;
    this.disc.visible = isBlurred; this.blades.visible = !isBlurred;
    this.disc.rotation.z -= dt * 5;
    this.wheels.forEach((wheel, i) => { wheel.group.position.y = wheel.restY + (state.contacts[i] ? 0.09 : 0); });
    this.wheels[0].group.rotation.y = -controls.stick.yaw * 0.17;
    const hasLights = controls.switches.navLights && state.electrical.hasPower;
    for (const light of this.navLights) light.visible = hasLights;
    this.beacon.visible = hasLights && state.time % 1.1 < 0.12;
  }
}

function fuselageGeometry() {
  const around = 36, positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const steps = 70, first = FUSELAGE[0][0], last = FUSELAGE[FUSELAGE.length - 1][0];
  for (let j = 0; j <= steps; j++) {
    const z = first + (last - first) * (j / steps) ** 1.15, s = sectionAt(z);
    for (let i = 0; i <= around + 1; i++) {
      // Dua titik di puncak dan dasar, supaya tekstur kiri dan kanan tidak menyambung.
      const half = (around + 2) / 2, isLeft = i >= half, a = isLeft ? ((i - half) / (half - 1)) * Math.PI + Math.PI : (i / (half - 1)) * Math.PI;
      const sin = Math.sin(a), cos = Math.cos(a), e = 2 / s.square;
      const x = Math.sign(sin) * Math.abs(sin) ** e * s.width, y = s.y + Math.sign(cos) * Math.abs(cos) ** e * s.height;
      positions.push(Math.abs(sin) < 1e-6 ? 0 : x, y, z);
      const u = (z - BODY.front) / (BODY.back - BODY.front);
      uvs.push((isLeft ? 1 + u : u) / 2, (y - BODY.bottom) / (BODY.top - BODY.bottom));
    }
  }
  const row = around + 2;
  for (let j = 0; j < steps; j++) for (let i = 0; i < row - 1; i++) {
    const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function sectionAt(z: number) {
  let i = 1;
  while (i < FUSELAGE.length - 1 && z > FUSELAGE[i][0]) i++;
  const a = FUSELAGE[i - 1], b = FUSELAGE[i], t = Math.min(Math.max((z - a[0]) / (b[0] - a[0]), 0), 1), s = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
  const mix = (k: number) => a[k] + (b[k] - a[k]) * s;
  return { y: mix(1), width: mix(2), height: mix(3), square: mix(4) };
}

/** Sayap dari pangkal ke ujung; tepi belakang dipotong untuk flap dan aileron. */
function addWing(b: GeometryBuilder, side: number) {
  const stations = [[0, -0.72, 1.62, 0.92], [2.9, -0.72, 1.62, 1.0], [5.3, -0.55, 1.18, 1.07], [5.5, -0.42, 0.85, 1.08]];
  /** @param station [x, z tepi depan, chord, y] */
  const ring = (station: number[]) => { const [x, z, chord, y] = station; return AIRFOIL.map(([cx, cy]) => new THREE.Vector3(side * x, y + cy * chord * 0.95, z + cx * chord)); };
  for (let s = 0; s < stations.length - 1; s++) {
    const inner = ring(stations[s]), outer = ring(stations[s + 1]), color = s === 2 ? LIVERY.marker : LIVERY.white;
    for (let i = 0; i < AIRFOIL.length; i++) {
      const n = (i + 1) % AIRFOIL.length;
      if (side > 0) b.quad(inner[i], inner[n], outer[n], outer[i], color); else b.quad(inner[i], outer[i], outer[n], inner[n], color);
    }
  }
  const tip = ring(stations[3]), centre = tip.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(tip.length);
  for (let i = 0; i < tip.length; i++) { const n = tip[(i + 1) % tip.length]; if (side > 0) b.quad(centre, tip[i], n, n, LIVERY.marker); else b.quad(centre, n, tip[i], tip[i], LIVERY.marker); }
}

/** Panel berengsel di tepi depannya. */
function hingedPanel(width: number, chordInner: number, chordOuter: number, color: THREE.ColorRepresentation, material: THREE.Material) {
  const group = new THREE.Group(), geometry = new THREE.BoxGeometry(width, 0.085, 1, 1, 1, 1), p = geometry.attributes.position;
  const chord = (chordInner + chordOuter) / 2;
  for (let i = 0; i < p.count; i++) { const isBack = p.getZ(i) > 0; p.setY(i, isBack ? p.getY(i) * 0.12 - 0.015 : p.getY(i)); p.setZ(i, isBack ? chord : 0); }
  geometry.computeVertexNormals();
  group.add(new THREE.Mesh(new GeometryBuilder().add(geometry, color).build(), material));
  return group;
}

/** Lempeng tegak dari profil [z, y]. */
function slab(points: number[][], thickness: number) {
  const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }).translate(0, 0, -thickness / 2).rotateY(-Math.PI / 2);
}

/** Lempeng mendatar dari profil [x, z]. */
function flatPanel(points: number[][], side: number, y: number, thickness: number) {
  const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(side * x, -z)));
  return new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y - thickness / 2, 0);
}

function rod(from: THREE.Vector3, to: THREE.Vector3, thickness: number, depth: number) {
  const length = from.distanceTo(to), middle = from.clone().add(to).multiplyScalar(0.5);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  return new THREE.BoxGeometry(thickness, length, depth).applyMatrix4(new THREE.Matrix4().compose(middle, turn, new THREE.Vector3(1, 1, 1)));
}

function discTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  const sweep = g.createConicGradient(0, 128, 128);
  for (let i = 0; i <= 8; i++) sweep.addColorStop(i / 8, i % 4 === 0 ? 'rgba(40,42,44,.62)' : 'rgba(60,62,64,.13)');
  g.fillStyle = sweep; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill();
  g.strokeStyle = 'rgba(240,220,120,.35)'; g.lineWidth = 5; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.stroke();
  return new THREE.CanvasTexture(canvas);
}

/** Bayangan siluet yang diletakkan di tanah oleh SceneRenderer. */
function createShadow() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.translate(128, 100); g.scale(20, 20); g.fillStyle = '#000'; g.filter = 'blur(1.5px)';
  g.fillRect(-5.5, -0.75, 11, 1.55); g.fillRect(-1.7, 4.5, 3.4, 1);
  g.beginPath(); g.moveTo(-0.45, -2); g.lineTo(0.45, -2); g.lineTo(0.56, 1); g.lineTo(0.1, 5.6); g.lineTo(-0.1, 5.6); g.lineTo(-0.56, 1); g.fill();
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -40 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 12.8).rotateX(-Math.PI / 2).translate(0, 0, 1.4), material);
  mesh.renderOrder = 10;
  return mesh;
}
