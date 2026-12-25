/**
 * Menyatukan medan, langit, bandara, dan pesawat menjadi satu gambar.
 * Dunia dan pesawat digambar dalam dua lintasan supaya kokpit 30 cm dan gunung 50 km
 * sama-sama tajam tanpa berkedip.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../core/math.ts';
import { DEG } from '../core/units.ts';
import { AircraftModel } from './AircraftModel.ts';
import { AirportMesh } from './AirportMesh.ts';
import { CameraRig } from './CameraRig.ts';
import { Clouds } from './Clouds.ts';
import { CockpitModel } from './CockpitModel.ts';
import { Rain } from './Rain.ts';
import { RunwayMarker } from './RunwayMarker.ts';
import type { MarkerTarget } from './RunwayMarker.ts';
import { Scenery } from './Scenery.ts';
import { Sky } from './Sky.ts';
import { TerrainMesh } from './TerrainMesh.ts';
import { headingToYaw, quatToScene, toScene } from './coordinates.ts';
import { createLighting } from './lighting.ts';
import type { Weather } from '../config/weather.ts';
import type { Simulation } from '../sim/Simulation.ts';
import type { Vec3 } from '../core/math.ts';
import type { Pose } from '../sim/pose.ts';
import type { World } from '../world/World.ts';
import type { Lighting } from './lighting.ts';

export const QUALITY = {
  low: { label: 'Rendah', detail: 1.1, scenery: 4, clouds: 60, pixelRatio: 1 },
  medium: { label: 'Sedang', detail: 1.5, scenery: 6, clouds: 110, pixelRatio: 1.5 },
  high: { label: 'Tinggi', detail: 2.1, scenery: 9, clouds: 170, pixelRatio: 2 },
};
export type QualityName = keyof typeof QUALITY;
export type Quality = (typeof QUALITY)[QualityName];
/** Kamera jauh: pesawat ikut lintasan dunia agar tertutup bangunan dengan benar. */
const REMOTE_VIEWS = new Set(['tower', 'flyby']);
/** Arah kamera foto hasil: dari belakang kanan pesawat (radian). */
const PHOTO_YAW = 0.6;

export class SceneRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly world: World;
  quality: Quality;
  qualityName: QualityName;
  readonly gl: THREE.WebGLRenderer;
  resolution = 1;
  width: number;
  height: number;
  readonly scene = new THREE.Scene();
  readonly nearScene = new THREE.Scene();
  readonly fog = new THREE.FogExp2('#ffffff', 1e-5);
  readonly lights: Array<{ sun: THREE.DirectionalLight; sky: THREE.HemisphereLight }>;
  readonly sky = new Sky();
  readonly terrain: TerrainMesh;
  readonly airports: AirportMesh[];
  scenery: Scenery;
  readonly aircraft = new AircraftModel();
  readonly cockpit = new CockpitModel();
  readonly rig: CameraRig;
  readonly runwayMarker = new RunwayMarker();
  /** Landasan yang diberi penanda; null menyembunyikannya. */
  markerTarget: MarkerTarget | null = null;
  readonly nearCamera = new THREE.PerspectiveCamera();
  readonly pmrem: THREE.PMREMGenerator;
  private readonly previousEye = new THREE.Vector3();
  /** Bagian layar yang tertutup antarmuka (px); kamera memusatkan gambar di sisa layar. */
  readonly covered = { bottom: 0, left: 0, top: 0 };
  light: Lighting;
  weather: Weather;
  clouds: Clouds;
  /** Percobaan ?debug: lewati gambar 3D untuk melihat apakah fps dibatasi perangkat. */
  isDrawingOff = false;
  private fitted = { width: 0, height: 0, pixelRatio: 0 };
  rain: Rain;
  /** Garis jalur pesawat saat siaran ulang. */
  private trail: THREE.Line | null = null;

  constructor(canvas: HTMLCanvasElement, world: World, qualityName: QualityName) {
    const quality = QUALITY[qualityName];
    this.canvas = canvas;
    this.world = world;
    this.quality = quality;
    this.qualityName = qualityName;
    // `?aa=0` mematikan antialias, untuk percobaan kinerja dari kotak ?debug.
    const antialias = new URLSearchParams(location.search).get('aa') !== '0';
    this.gl = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' });
    this.gl.toneMapping = THREE.ACESFilmicToneMapping;
    this.gl.toneMappingExposure = 0.72;
    this.gl.autoClear = false;
    this.scene.fog = this.fog;
    this.lights = [this.scene, this.nearScene].map((scene) => {
      const sun = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight();
      scene.add(sun, sun.target, sky);
      return { sun, sky };
    });

    this.terrain = new TerrainMesh(world.terrain, quality);
    this.airports = world.airports.map((airport) => new AirportMesh(airport));
    this.scenery = new Scenery(world, quality);
    this.rig = new CameraRig(world);
    this.scene.add(this.sky.mesh, this.terrain.group, this.scenery.group, this.aircraft.shadow, this.runwayMarker.sprite, ...this.airports.map((airport) => airport.group));
    this.nearScene.add(this.aircraft.root, this.cockpit.root);
    this.pmrem = new THREE.PMREMGenerator(this.gl);
  }

  /** Terapkan jam dan cuaca baru. */
  setConditions(hour: number, weather: Weather) {
    if (this.clouds) this.scene.remove(this.clouds.group);
    if (this.rain) this.nearScene.remove(this.rain.mesh);
    const light = createLighting(hour, weather);
    this.light = light;
    this.weather = weather;
    this.sky.apply(light, smoothstep(0.55, 1, weather.cloudCover));
    this.clouds = new Clouds(this.quality, weather);
    this.clouds.apply(light);
    this.rain = new Rain(weather.rain);
    this.scene.add(this.clouds.group);
    this.nearScene.add(this.rain.mesh);
    this.fog.color.copy(light.horizon);

    const u = this.terrain.material.uniforms;
    u.uSun.value.copy(light.sunDirection); u.uSunColor.value.copy(light.sunColor); u.uZenith.value.copy(light.zenith); u.uHorizon.value.copy(light.horizon);
    u.uAmbient.value = light.ambient; u.uNight.value = light.night; u.uCloud.value = weather.cloudCover;
    const skyTint = light.horizon.clone().lerp(light.zenith, 0.4);
    for (const { sun, sky } of this.lights) {
      sun.position.copy(light.sunDirection).multiplyScalar(100); sun.color.copy(light.sunColor); sun.intensity = 2.6;
      sky.color.copy(skyTint); sky.groundColor.set('#4d4a38').multiply(light.horizon); sky.intensity = light.ambient * (2.6 + light.night * 5);
    }
    for (const airport of this.airports) airport.setNight(light.night);
    this.aircraft.shadow.material.opacity = 0.55 * clamp(light.sunColor.r / 2, 0, 1);
    this.#bakeReflections();
  }

  #bakeReflections() {
    const scene = new THREE.Scene(), sky = new Sky();
    sky.apply(this.light, smoothstep(0.55, 1, this.weather.cloudCover));
    sky.uniforms.uSunColor.value.multiplyScalar(0.15);
    scene.add(sky.mesh);
    this.nearScene.environment?.dispose();
    this.nearScene.environment = this.pmrem.fromScene(scene, 0.02, 0.1, 100).texture;
    this.nearScene.environmentIntensity = 0.55;
    this.scene.environment = this.nearScene.environment;
    this.scene.environmentIntensity = 0.55;
  }

  /** Ganti kualitas grafis tanpa memuat ulang halaman. */
  setQuality(name: QualityName) {
    if (this.qualityName === name) return;
    this.qualityName = name;
    this.quality = QUALITY[name];
    this.terrain.detail = this.quality.detail;
    this.scene.remove(this.scenery.group);
    this.scenery.dispose();
    this.scenery = new Scenery(this.world, this.quality);
    this.scene.add(this.scenery.group);
  }

  /** Tampilkan jalur terbang (koordinat simulasi), atau hapus dengan `null`. */
  setTrail(points: Vec3[] | null) {
    if (this.trail) { this.scene.remove(this.trail); this.trail.geometry.dispose(); (this.trail.material as THREE.Material).dispose(); this.trail = null; }
    if (!points || points.length < 2) return;
    const geometry = new THREE.BufferGeometry(), start = toScene(points[0]);
    geometry.setFromPoints(points.map((point) => toScene(point).sub(start)));
    this.trail = new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: '#ffc531', transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    this.trail.position.copy(start);
    this.trail.frustumCulled = false;
    this.scene.add(this.trail);
  }

  /** Siapkan medan di sekitar pesawat sebelum layar pemuatan ditutup. */
  prepare(sim: Simulation) {
    const eye = toScene(sim.state.position);
    this.terrain.prepare(eye);
    this.scenery.update(eye, 1000);
  }

  /** Catat ukuran baru. Kanvas baru diubah saat menggambar, karena mengubahnya mengosongkan gambar dan tampak sebagai kedipan. */
  resize(width: number, height: number) { this.width = Math.max(width, 1); this.height = Math.max(height, 1); }

  #fitCanvas() {
    const pixelRatio = Math.min(window.devicePixelRatio, this.quality.pixelRatio) * this.resolution, { fitted } = this;
    if (fitted.width === this.width && fitted.height === this.height && fitted.pixelRatio === pixelRatio) return;
    this.fitted = { width: this.width, height: this.height, pixelRatio };
    this.gl.setPixelRatio(pixelRatio);
    this.gl.setSize(this.width, this.height, false);
  }

  /** @param scale bagian dari resolusi penuh, diatur `FrameGovernor` */
  setResolution(scale: number) { this.resolution = scale; }

  /** @param pose posisi dan arah yang digambar, bisa di antara dua langkah fisika */
  render(sim: Simulation, dt: number, pose: Pose = sim.state) {
    const { state, controls } = sim, { rig, aircraft } = this, { camera } = rig;
    this.#fitCanvas();
    toScene(pose.position, aircraft.root.position);
    quatToScene(pose.attitude, aircraft.root.quaternion);
    aircraft.update(state, controls, dt);
    this.cockpit.root.position.copy(aircraft.root.position); this.cockpit.root.quaternion.copy(aircraft.root.quaternion);
    this.cockpit.update(state);
    rig.update(aircraft.root, sim, dt);

    const isCockpit = rig.view === 'cockpit', isRemote = REMOTE_VIEWS.has(rig.view);
    this.cockpit.root.visible = isCockpit;
    aircraft.setCockpitView(isCockpit);
    const host = isRemote ? this.scene : this.nearScene;
    if (aircraft.root.parent !== host) host.add(aircraft.root);
    this.#frameCamera(pose);

    const eye = camera.position;
    this.world.terrain.follow(-eye.z, eye.x);
    this.terrain.update(eye);
    this.terrain.material.uniforms.uTime.value = state.time;
    this.terrain.material.uniforms.uDrift.value.copy(this.clouds.drift).negate();
    this.scenery.update(eye);
    this.clouds.update(eye, sim.wind.meanAt(this.clouds.base), dt);
    this.rain.update(this.previousEye.subVectors(eye, this.previousEye).divideScalar(Math.max(dt, 0.001)).clampLength(0, 90), dt);
    this.previousEye.copy(eye);
    const inCloud = this.clouds.densityAt(eye);
    const density = lerp(this.light.fogDensity, 0.016, inCloud ** 2);
    this.fog.density = density; this.terrain.material.uniforms.uFog.value = density;
    this.clouds.puffs.visible = inCloud < 0.97;
    for (const airport of this.airports) airport.update({ x: -eye.z, y: eye.x, z: -eye.y });
    this.#placeShadow(sim, pose);
    this.runwayMarker.update(this.markerTarget, camera, { visibility: this.weather.visibilityKm * 1000, cloud: inCloud, screenHeight: this.height });

    this.gl.clear();
    if (this.isDrawingOff) return;
    this.gl.render(this.scene, camera);
    this.gl.clearDepth();
    this.gl.render(this.nearScene, this.nearCamera);
  }

  /** Foto pesawat dari belakang samping, tanpa ruang untuk menu atau panel. Kamera dikembalikan setelahnya. */
  photo(sim: Simulation) {
    const { rig, covered, canvas } = this, { view } = rig, look = { ...rig.look }, area = { ...covered };
    rig.setView('chase');
    rig.look.yaw = PHOTO_YAW;
    Object.assign(covered, { left: 0, top: 0, bottom: 0 });
    this.render(sim, 0);
    const photo = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
    // Disalin di tugas yang sama dengan render: isi kanvas WebGL hilang setelah ditampilkan.
    photo.getContext('2d')!.drawImage(canvas, 0, 0);
    Object.assign(covered, area);
    rig.setView(view);
    Object.assign(rig.look, look);
    this.render(sim, 0);
    return photo;
  }

  #frameCamera({ position }: Pose) {
    const { camera } = this.rig;
    const height = -position.z - this.world.terrain.heightAt(position.x, position.y);
    camera.aspect = this.width / this.height;
    // Layar tegak butuh sudut pandang vertikal lebih lebar agar sisi kiri-kanan tidak terlalu sempit.
    if (camera.aspect < 1) camera.fov = Math.min(camera.fov * lerp(1.35, 1, camera.aspect), 95);
    camera.near = clamp(height * 0.05, 0.8, 12);
    camera.setViewOffset(this.width, this.height, -this.covered.left / 2, (this.covered.bottom - this.covered.top) / 2, this.width, this.height);
    camera.updateMatrixWorld();
    this.nearCamera.copy(camera, false);
    this.nearCamera.near = 0.05; this.nearCamera.far = 400;
    this.nearCamera.updateProjectionMatrix();
    this.nearCamera.updateMatrixWorld();
  }

  #placeShadow(sim: Simulation, { position }: Pose) {
    const { shadow } = this.aircraft, { derived } = sim, sun = this.light.sunDirection;
    const height = Math.max(derived.heightFt * 0.3048, 0), reach = height / Math.max(sun.y, 0.2);
    const x = position.y - sun.x * reach, z = -position.x - sun.z * reach;
    shadow.position.set(x, this.world.terrain.heightAt(-z, x) + 0.12, z);
    shadow.rotation.y = headingToYaw(derived.euler.yaw / DEG);
    shadow.visible = height < 500 && sun.y > 0.03 && this.rig.view !== 'cockpit';
    shadow.scale.setScalar(1 + height / 300);
  }
}
