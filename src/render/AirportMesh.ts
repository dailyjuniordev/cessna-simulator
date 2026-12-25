/** Landasan dengan marka standar, taxiway, apron, bangunan, lampu, dan PAPI. */
import * as THREE from 'three';
import { clamp } from '../core/math.ts';
import { DEG } from '../core/units.ts';
import { AIRPORT_LAYOUT, taxiLinks } from '../world/World.ts';
import { GeometryBuilder } from './GeometryBuilder.ts';
import { createMarkerMaterial } from './markerShading.ts';
import { headingToYaw, toScene } from './coordinates.ts';
import type { Airport, Runway, RunwayEnd } from '../world/World.ts';

interface Papi { end: RunwayEnd; points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>; cos: number; sin: number }

const ASPHALT = '#3a3b3d', TAXI = '#4a4a4a', CONCRETE = '#8f8d86', PAINT = '#e9e9e4', GRASS = '#66743c';
const PAPI_ANGLES = [3.5, 3.17, 2.83, 2.5];
const PAPI_DISTANCE = 300;

export class AirportMesh {
  readonly airport: Airport;
  readonly group = new THREE.Group();
  private readonly papis: Papi[] = [];
  private readonly lights: THREE.Points[] = [];
  private readonly materials = createMaterials();
  private night = 0;

  constructor(airport: Airport) {
    this.airport = airport;
    airport.runways.forEach((runway, i) => this.#addRunway(runway, i === 0));
  }

  #addRunway(runway: Runway, isMain: boolean) {
    const { airport, materials } = this;
    const frame = new THREE.Group();
    toScene({ x: runway.low.x, y: runway.low.y, z: -(airport.elevation + 0.02) }, frame.position);
    frame.rotation.y = headingToYaw(runway.low.headingDeg);
    this.group.add(frame);
    const layer = (builder: GeometryBuilder, material: THREE.Material, order: number) => {
      const mesh = new THREE.Mesh(builder.build(), material);
      mesh.renderOrder = order;
      frame.add(mesh);
    };
    layer(this.#pavement(runway, isMain), materials.pavement, 2);
    layer(paintMarkings(runway), materials.paint, 3);
    for (const [end, at, turn] of ([[runway.low, 0, 0], [runway.high, runway.length, Math.PI]] as const)) {
      const label = new THREE.Mesh(new THREE.PlaneGeometry(22, 20).rotateX(-Math.PI / 2), numberMaterial(end.id));
      label.position.set(0, 0.06, -(at + (turn ? -72 : 72)));
      label.rotation.y = turn; label.renderOrder = 4;
      frame.add(label);
      this.#addPapi(end);
    }
    if (isMain) layer(buildTerminal(airport, runway), materials.building, 1);
    const lights = runwayLights(runway, materials.lights);
    this.lights.push(lights);
    frame.add(lights);
  }

  #pavement(runway: Runway, isMain: boolean) {
    const { apronSide } = this.airport;
    const { taxiwayOffset, taxiwayHalf, apronDepth, apronHalf, apronAt } = AIRPORT_LAYOUT;
    const { length, width } = runway, b = new GeometryBuilder(), middle = length / 2;
    b.flat(620, length + 500, apronSide * 60, middle, GRASS, -0.06);
    b.flat(width, length + 120, 0, middle, ASPHALT, 0);
    // Bekas karet ban di zona sentuh.
    for (const at of [330, length - 330]) for (const x of [-4.4, 4.4]) b.flat(3.2, 420, x, at, '#2a2b2c', 0.015);
    b.flat(taxiwayHalf * 2, length, apronSide * taxiwayOffset, middle, TAXI, 0);
    for (const at of taxiLinks(length)) b.flat(taxiwayOffset, taxiwayHalf * 2, (apronSide * taxiwayOffset) / 2, at, TAXI, -0.01);
    if (isMain) b.flat(apronDepth, apronHalf * 2, apronSide * (taxiwayOffset + apronDepth / 2), length * apronAt, CONCRETE, -0.01);
    return b;
  }

  #addPapi(end: RunwayEnd) {
    const cos = Math.cos(end.headingDeg * DEG), sin = Math.sin(end.headingDeg * DEG);
    const units = PAPI_ANGLES.map((_, i) => {
      const left = 32 + i * 9;
      return { x: end.x + cos * PAPI_DISTANCE + sin * left, y: end.y + sin * PAPI_DISTANCE - cos * left };
    });
    const positions = units.flatMap((u) => toScene({ x: u.x, y: u.y, z: -(this.airport.elevation + 1.2) }).toArray());
    const geometry = new THREE.BufferGeometry();
    const origin = new THREE.Vector3(positions[0], positions[1], positions[2]);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions.map((v, i) => v - origin.getComponent(i % 3)), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));
    const points = new THREE.Points(geometry, this.materials.papi);
    points.position.copy(origin); points.renderOrder = 6; points.frustumCulled = false;
    this.group.add(points);
    this.papis.push({ end, points, cos, sin });
  }

  /** Warna PAPI mengikuti sudut pandang pemain (posisi NED): putih di atas, merah di bawah. */
  update(eye: { x: number; y: number; z: number }) {
    const distance = Math.hypot(eye.x - this.airport.x, eye.y - this.airport.y), isNear = distance < 22000;
    // Ratusan titik lampu menumpuk jadi satu garis di kejauhan, jadi redupkan menurut jarak.
    this.materials.lights.opacity = (0.08 + 0.92 * this.night) * clamp(1.15 - distance / (6000 + 24000 * this.night), 0, 1);
    for (const lights of this.lights) lights.visible = this.materials.lights.opacity > 0.01;
    for (const { end, points, cos, sin } of this.papis) {
      const away = -((eye.x - end.x) * cos + (eye.y - end.y) * sin) + PAPI_DISTANCE;
      points.visible = isNear && away > 40;
      if (!points.visible) continue;
      const angle = Math.atan2(-eye.z - this.airport.elevation - 1, away) / DEG;
      const color = points.geometry.attributes.color;
      PAPI_ANGLES.forEach((limit, i) => (angle > limit ? color.setXYZ(i, 3, 3, 2.8) : color.setXYZ(i, 3, 0.12, 0.05)));
      color.needsUpdate = true;
    }
  }

  /** Bebaskan memori kartu grafis. */
  dispose() {
    this.group.traverse((item) => {
      if (!(item instanceof THREE.Mesh || item instanceof THREE.Points)) return;
      item.geometry.dispose();
      item.material.map?.dispose();
      item.material.dispose();
    });
  }

  setNight(night: number) { this.night = night; this.materials.lights.size = 2 + 5 * night; }
}

/**
 * Campur kabut sebelum pemetaan warna, sama seperti medan. Bawaan Three.js mencampurnya sesudah itu,
 * sehingga bandara yang jauh menjadi bercak pucat yang tidak pernah hilang di balik kabut.
 * `fogColor` datang dalam sRGB karena dunia digambar langsung ke layar, jadi dikembalikan ke linear dulu.
 */
const HAZE = `
  gl_FragColor.rgb = mix(gl_FragColor.rgb, sRGBTransferEOTF(vec4(fogColor, 1.)).rgb, 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth));
  #include <tonemapping_fragment>`;

function fadeLikeTerrain<T extends THREE.Material>(material: T) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', HAZE);
  };
  return material;
}

function createMaterials() {
  const ground = (factor: number) => fadeLikeTerrain(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -factor, polygonOffsetUnits: -factor * 4 }));
  const dot = circleTexture();
  return {
    pavement: ground(2), paint: ground(5), building: fadeLikeTerrain(createMarkerMaterial({ vertexColors: true })),
    lights: new THREE.PointsMaterial({ vertexColors: true, size: 3, sizeAttenuation: false, transparent: true, map: dot, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
    papi: new THREE.PointsMaterial({ vertexColors: true, size: 7, sizeAttenuation: false, transparent: true, map: dot, depthWrite: false, fog: false, toneMapped: false }),
  };
}

function paintMarkings(runway: Runway) {
  const { length, width } = runway, b = new GeometryBuilder(), y = 0.04, half = width / 2;
  for (const side of [-1, 1]) b.flat(0.9, length, side * (half - 1), length / 2, PAINT, y);
  for (let at = 120; at < length - 120; at += 60) b.flat(0.9, 36, 0, at + 18, PAINT, y);
  const mirror = (at: number) => [at, length - at];
  const stripes = width >= 45 ? 6 : 4;
  for (let i = 0; i < stripes; i++) for (const side of [-1, 1]) for (const at of mirror(27)) b.flat(1.8, 42, side * (2.4 + i * 3.1), at, PAINT, y);
  for (const side of [-1, 1]) {
    for (const at of mirror(PAPI_DISTANCE)) b.flat(6, 45, side * 10, at, PAINT, y);
    for (const at of mirror(160)) b.flat(3, 22, side * 9, at, PAINT, y);
    for (const at of mirror(460)) b.flat(3, 22, side * 9, at, PAINT, y);
    for (const at of mirror(610)) b.flat(2, 22, side * 8, at, PAINT, y);
  }
  return b;
}

/** Terminal, menara, hanggar, dan pesawat parkir. */
function buildTerminal(airport: Airport, runway: Runway) {
  const b = new GeometryBuilder(), { taxiwayOffset, apronDepth, apronAt } = AIRPORT_LAYOUT;
  const at = runway.length * apronAt, edge = airport.apronSide * (taxiwayOffset + apronDepth + 32), s = airport.apronSide;
  b.box(46, 13, 230, edge, 6.5, -at, '#d8d5cc').box(48, 1.2, 238, edge, 13.6, -at, '#b5533c');
  b.box(1, 7, 220, edge - s * 23.4, 5.5, -at, '#2d4c5c');
  for (let i = 0; i < 9; i++) b.box(1.6, 12, 1.6, edge - s * 25, 6, -at - 100 + i * 25, '#efece4');
  b.cylinder(3.4, 4.6, 30, edge + s * 10, 15, -at + 165, '#dcd9d0').cylinder(6.6, 5, 5, edge + s * 10, 32.5, -at + 165, '#24404c', [0, 0, 0], 8).cylinder(7.2, 7.2, 0.8, edge + s * 10, 35.4, -at + 165, '#b5533c', [0, 0, 0], 8);
  for (let i = 0; i < 4; i++) {
    const z = -at - 175 - i * 48;
    b.cylinder(20, 20, 46, edge, 0, z, i % 2 ? '#7f97a0' : '#a8adab', [0, 0, Math.PI / 2], 20);
    b.box(1, 14, 32, edge - s * 23.2, 7, z, '#3d4a50');
  }
  for (let i = 0; i < 3; i++) addAirliner(b, edge - s * 66, -at - 60 + i * 62, s, ['#9c2f2f', '#2f6f8c', '#c98a2b'][i]);
  return b;
}

/** Pesawat penumpang sederhana dengan corak rekaan. */
function addAirliner(b: GeometryBuilder, x: number, z: number, side: number, accent: string) {
  const lie = [0, 0, Math.PI / 2];
  b.cylinder(1.95, 1.95, 28, x, 3.6, z, '#f1f1ee', lie).cylinder(0.3, 1.95, 7, x - side * 17.4, 3.9, z, accent, [0, 0, (side * Math.PI) / 2]).cylinder(1.95, 0.7, 4, x + side * 16, 3.4, z, '#f1f1ee', [0, 0, (side * Math.PI) / 2]);
  b.box(5, 0.5, 33, x - side * 1, 2.9, z, '#c9cdd0').box(3, 0.3, 12, x - side * 17, 4.6, z, '#c9cdd0').box(4.4, 6, 0.4, x - side * 17.4, 8, z, accent);
  for (const wing of [-5.5, 5.5]) b.cylinder(1, 0.9, 3.8, x + side * 1.8, 1.8, z + wing, accent, lie);
}

function runwayLights(runway: Runway, material: THREE.PointsMaterial) {
  const positions: number[] = [], colors: number[] = [], { length, width } = runway;
  const light = (x: number, at: number, color: number[]) => { positions.push(x, 0.5, -at); colors.push(...color); };
  for (let at = 0; at <= length; at += 60) for (const side of [-1, 1]) light(side * (width / 2 + 1.5), at, [1.6, 1.4, 1]);
  for (let x = -width / 2; x <= width / 2; x += 3) { light(x, -3, [0.2, 1.8, 0.5]); light(x, length + 3, [0.2, 1.8, 0.5]); }
  for (let i = 1; i <= 14; i++) for (const x of i === 5 ? [-9, -6, -3, 0, 3, 6, 9] : [-1.5, 0, 1.5]) { light(x, -i * 30, [1.8, 1.6, 1.2]); light(x, length + i * 30, [1.8, 1.6, 1.2]); }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 5;
  return points;
}

function numberMaterial(id: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = PAINT; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 170px "Barlow Semi Condensed", Arial Narrow, sans-serif';
  const letter = /[LRC]$/.exec(id)?.[0];
  if (letter) { g.font = '700 128px "Barlow Semi Condensed", Arial Narrow, sans-serif'; g.fillText(id.slice(0, 2), 128, 66); g.fillText(letter, 128, 188); } else g.fillText(id, 128, 136);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return new THREE.MeshLambertMaterial({ map: texture, transparent: true, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -26, depthWrite: false });
}

export function circleTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  const glow = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  glow.addColorStop(0, '#fff'); glow.addColorStop(0.35, 'rgba(255,255,255,.95)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}
