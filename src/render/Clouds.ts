/**
 * Awan kumulus bergaya stiker: kepulan bertepi tegas bergelombang seperti digambar tangan, bergaris tinta,
 * dan diwarnai dua tingkat (atas terkena matahari, bawah bayangan); lapisan stratus saat mendung.
 */
import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { FT } from '../core/units.ts';
import { THEME } from '../config/theme.ts';
import { NOISE } from './shaderChunks.ts';
import type { Lighting } from './lighting.ts';

const FIELD = 44000, PUFFS = 7;

interface Puff { dx: number; dy: number; dz: number; r: number; seed: number }
/** Satu gumpalan awan; `sx`, `sz`, dan `distance` dihitung ulang tiap gambar terhadap kamera. */
interface Cluster { x: number; z: number; size: number; lift: number; sx: number; sz: number; distance: number; puffs: Puff[] }

export class Clouds {
  /** Ketinggian dasar awan (m). */
  readonly base: number;
  readonly cover: number;
  readonly group = new THREE.Group();
  /** Geseran awan oleh angin sejak awal (m, sumbu adegan x dan z). */
  readonly drift = new THREE.Vector2();
  readonly uniforms = {
    uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
    uAmbient: { value: 1 }, uFog: { value: 1e-5 }, uInk: { value: new THREE.Color(THEME.ink) },
  };
  puffs: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private clusters: Cluster[];
  private place: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private deck: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  private deckAmount: number;

  constructor(quality: { clouds: number }, weather: { cloudCover: number; cloudBaseFt: number }) {
    this.base = weather.cloudBaseFt * FT;
    this.cover = weather.cloudCover;
    this.#createPuffs(Math.round(quality.clouds * clamp(weather.cloudCover * 1.6, 0, 1)));
    this.#createDeck();
  }

  #createPuffs(count: number) {
    const random = createRandom(2026);
    this.clusters = Array.from({ length: count }, () => {
      const size = random.range(260, 900), x = random.range(0, FIELD), z = random.range(0, FIELD);
      return { x, z, size, sx: 0, sz: 0, distance: 0, lift: random.range(0, 260), puffs: Array.from({ length: PUFFS }, (_, i) => ({
        dx: random.normal() * size * 0.55, dy: (i / PUFFS) * size * 0.5 + random.next() * size * 0.12, dz: random.normal() * size * 0.55, r: size * random.range(0.42, 0.75) * (1 - (i / PUFFS) * 0.35), seed: random.next() * 50,
      })) };
    });
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(count * PUFFS * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(count * PUFFS * 2), 2).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aPlace', this.place); geometry.setAttribute('aLook', this.look);
    geometry.instanceCount = count * PUFFS;
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace; attribute vec2 aLook; varying vec2 vUv; varying vec2 vLook; varying float vDepth;
        void main() {
          vec4 view = modelViewMatrix * vec4(aPlace.xyz, 1.); vDepth = length(view.xyz);
          view.xy += position.xy * aPlace.w * vec2(1.25, .85); vUv = position.xy; vLook = aLook;
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uSunColor, uZenith, uHorizon, uInk; uniform float uAmbient, uFog; varying vec2 vUv; varying vec2 vLook; varying float vDepth;
        ${NOISE}
        void main() {
          float shape = length(vUv) + (noise(vUv * 2.6 + vLook.x) - .5) * .16;
          float edge = fwidth(shape);
          if (shape > 1. + edge) discard;
          float alpha = (1. - smoothstep(1. - edge, 1. + edge, shape)) * smoothstep(60., 420., vDepth) * smoothstep(${(FIELD * 0.5).toFixed(1)}, ${(FIELD * 0.4).toFixed(1)}, vDepth);
          if (alpha < .01) discard;
          float top = vLook.y + vUv.y * .4 + (noise(vUv * 2.2 + vLook.x * 3.) - .5) * .08;
          float band = fwidth(top), lit = smoothstep(.4 - band, .4 + band, top);
          vec3 sky = mix(uHorizon, uZenith, .35), sun = uSunColor * (.55 + .45 * max(uSun.y, .25));
          float day = smoothstep(-.05, .2, uSun.y);
          vec3 paper = mix(sky, vec3(1.), .72 * day) * uAmbient * mix(.85, 1., day) + sun * .32, shade = mix(sky, vec3(.72, .74, .86), .55 * day) * uAmbient * mix(.55, .78, day) + sun * .12;
          vec3 color = mix(shade, paper, lit);
          float ink = smoothstep(1. - edge * 3.2, 1. - edge * 2.2, shape) * smoothstep(14000., 5000., vDepth);
          color = mix(color, uInk * (.35 + .65 * uAmbient), ink);
          color = mix(color, uHorizon, 1. - exp(-uFog * uFog * vDepth * vDepth * .7));
          gl_FragColor = vec4(color, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * alpha, alpha);
        }`,
    });
    this.puffs = new THREE.Mesh(geometry, material);
    this.puffs.frustumCulled = false; this.puffs.renderOrder = 20;
    this.group.add(this.puffs);
  }

  /** Lapisan rata untuk cuaca mendung dan hujan. */
  #createDeck() {
    this.deckAmount = smoothstep(0.7, 0.95, this.cover);
    const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: this.deckAmount, side: THREE.DoubleSide, depthWrite: false });
    this.deck = new THREE.Mesh(new THREE.CircleGeometry(70000, 48).rotateX(Math.PI / 2), material);
    this.deck.renderOrder = 19; this.deck.visible = this.deckAmount > 0; this.deck.frustumCulled = false;
    this.group.add(this.deck);
  }

  apply(light: Lighting) {
    const u = this.uniforms;
    u.uSun.value.copy(light.sunDirection); u.uSunColor.value.copy(light.sunColor); u.uZenith.value.copy(light.zenith); u.uHorizon.value.copy(light.horizon);
    u.uAmbient.value = light.ambient; u.uFog.value = light.fogDensity;
    this.deck.material.color.copy(light.horizon).multiplyScalar(0.8);
  }

  /** @param wind angin NED (m/s) */
  update(eye: THREE.Vector3, wind: { x: number; y: number }, dt: number) {
    this.drift.x += wind.y * dt; this.drift.y -= wind.x * dt;
    const wrap = (value: number, centre: number) => value - Math.floor((value - centre) / FIELD + 0.5) * FIELD;
    for (const cluster of this.clusters) {
      cluster.sx = wrap(cluster.x + this.drift.x, eye.x) - eye.x; cluster.sz = wrap(cluster.z + this.drift.y, eye.z) - eye.z;
      cluster.distance = cluster.sx ** 2 + cluster.sz ** 2;
    }
    this.clusters.sort((a, b) => b.distance - a.distance);
    let i = 0;
    for (const { sx, sz, lift, size, puffs } of this.clusters) {
      for (const puff of puffs) {
        this.place.setXYZW(i, sx + puff.dx, this.base + lift + puff.dy + size * 0.2, sz + puff.dz, puff.r);
        this.look.setXY(i++, puff.seed, puff.dy / (size * 0.62));
      }
    }
    this.place.needsUpdate = true; this.look.needsUpdate = true;
    this.puffs.position.set(eye.x, 0, eye.z);
    this.deck.position.set(eye.x, this.base + 40, eye.z);
  }

  /** Seberapa pekat awan di titik mata, 0–1. */
  densityAt(eye: THREE.Vector3) {
    let density = this.deckAmount * smoothstep(this.base, this.base + 60, eye.y) * smoothstep(this.base + 900, this.base + 700, eye.y);
    for (const { sx, sz, lift, size } of this.clusters) {
      const flat = Math.hypot(sx, sz) / (size * 0.9), tall = (eye.y - this.base - lift - size * 0.35) / (size * 0.55);
      density = Math.max(density, smoothstep(1, 0.5, Math.hypot(flat, tall)));
    }
    return density;
  }
}
