/** Enam kamera: kokpit, belakang, sayap, menara, terbang lewat, dan atas. */
import * as THREE from 'three';
import { approach, clamp, wrap180 } from '../core/math.ts';
import { PILOT_EYE } from './CockpitModel.ts';
import type { Simulation } from '../sim/Simulation.ts';
import type { World } from '../world/World.ts';

export const VIEWS = [
  { id: 'cockpit', label: 'Kokpit' }, { id: 'chase', label: 'Belakang' }, { id: 'wing', label: 'Sayap' },
  { id: 'tower', label: 'Menara' }, { id: 'flyby', label: 'Lewat' }, { id: 'top', label: 'Atas' },
] as const;
export type ViewId = (typeof VIEWS)[number]['id'];
const UP = new THREE.Vector3(0, 1, 0);

export class CameraRig {
  readonly world: World;
  readonly camera = new THREE.PerspectiveCamera(62, 1, 1, 220000);
  view: ViewId = 'cockpit';
  readonly look = { yaw: 0, pitch: 0, zoom: 1 };
  isLooking = false;
  private heading: number | null = null;
  private flybyPoint: THREE.Vector3 | null = null;
  private shake = 0;

  constructor(world: World) {
    this.world = world;
  }

  setView(id: ViewId) { this.view = id; this.look.yaw = 0; this.look.pitch = 0; this.look.zoom = 1; this.flybyPoint = null; this.heading = null; }
  next() { this.setView(VIEWS[(VIEWS.findIndex((view) => view.id === this.view) + 1) % VIEWS.length].id); }

  drag(dx: number, dy: number) {
    this.look.yaw += dx * 0.0045;
    this.look.pitch = clamp(this.look.pitch + dy * 0.0035, -1.2, 1.2);
    if (this.view === 'cockpit') this.look.yaw = clamp(this.look.yaw, -2.6, 2.6);
  }
  zoom(factor: number) { this.look.zoom = clamp(this.look.zoom * factor, 0.4, 4); }

  update(aircraft: THREE.Object3D, sim: Simulation, dt: number) {
    const { camera, look } = this;
    if (this.view === 'cockpit' && !this.isLooking) { look.yaw = approach(look.yaw, 0, 0.5, dt); look.pitch = approach(look.pitch, 0, 0.5, dt); }
    camera.fov = this.view === 'cockpit' ? 66 / look.zoom : this.view === 'tower' ? 30 / look.zoom : 55;
    camera.up.copy(UP);
    this[`_${this.view}`](aircraft, sim, dt);
    const ground = this.world.terrain.heightAt(-camera.position.z, camera.position.x) + 1.2;
    if (camera.position.y < ground && this.view !== 'cockpit') camera.position.y = ground;
  }

  _cockpit(aircraft: THREE.Object3D, sim: Simulation, dt: number) {
    const { state } = sim;
    const buffet = state.stalled * 0.02 + (state.onGround ? Math.min(sim.derived.groundSpeedKt, 60) * 0.00005 : 0) + (state.engine.rpm > 50 && state.engine.rpm < 500 ? 0.002 : 0);
    this.shake = approach(this.shake, buffet, 0.1, dt);
    const push = clamp((state.instruments.gLoad - 1) * -0.018, -0.05, 0.05);
    const eye = PILOT_EYE.clone().add(new THREE.Vector3(Math.sin(state.time * 71) * this.shake, push + Math.sin(state.time * 93) * this.shake, 0));
    this.camera.position.copy(eye.applyQuaternion(aircraft.quaternion).add(aircraft.position));
    const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.045 - this.look.pitch, -this.look.yaw, 0, 'YXZ'));
    this.camera.quaternion.copy(aircraft.quaternion).multiply(turn);
  }

  _chase(aircraft: THREE.Object3D, sim: Simulation, dt: number) {
    // Mengikuti lintasan, bukan sudut miring, supaya pemain melihat gerak pesawatnya.
    const goal = THREE.MathUtils.radToDeg(sim.derived.euler.yaw);
    this.heading = this.heading === null ? goal : this.heading + wrap180(goal - this.heading) * (1 - Math.exp(-dt / 0.35));
    const yaw = -THREE.MathUtils.degToRad(this.heading) - this.look.yaw, pitch = 0.17 + this.look.pitch, distance = (this.camera.aspect < 1 ? 20 : 13) / this.look.zoom;
    const offset = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(distance);
    this.camera.position.copy(aircraft.position).add(offset);
    this.camera.lookAt(aircraft.position.clone().add(new THREE.Vector3(0, 1.1, 0)));
  }

  _wing(aircraft: THREE.Object3D) {
    this.camera.position.copy(new THREE.Vector3(-6.2, 1.9, 4.4).applyQuaternion(aircraft.quaternion).add(aircraft.position));
    this.camera.up.copy(UP).applyQuaternion(aircraft.quaternion);
    this.camera.lookAt(new THREE.Vector3(1.4 + this.look.yaw * 3, 0.1 - this.look.pitch * 3, -3.5).applyQuaternion(aircraft.quaternion).add(aircraft.position));
  }

  _tower(aircraft: THREE.Object3D, sim: Simulation) {
    const { airport } = this.world.nearestAirport(sim.state.position.x, sim.state.position.y);
    const runway = airport.runways[0], at = runway.length * 0.45, side = airport.apronSide * 170;
    this.camera.position.set(runway.low.y + runway.along.y * at + runway.across.y * side, airport.elevation + 32, -(runway.low.x + runway.along.x * at + runway.across.x * side));
    this.camera.lookAt(aircraft.position);
    this.camera.fov = clamp((26 / Math.max(this.camera.position.distanceTo(aircraft.position), 60)) * 57.3 * 1.6, 1.2, 40) / this.look.zoom;
  }

  _flyby(aircraft: THREE.Object3D, sim: Simulation) {
    if (!this.flybyPoint || this.flybyPoint.distanceTo(aircraft.position) > 420) {
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(aircraft.quaternion); ahead.y = 0; ahead.normalize();
      this.flybyPoint = aircraft.position.clone().addScaledVector(ahead, Math.max(sim.derived.groundSpeedKt * 1.6, 25)).add(new THREE.Vector3(ahead.z * 22, 3, -ahead.x * 22));
    }
    this.camera.position.copy(this.flybyPoint);
    this.camera.lookAt(aircraft.position);
    this.camera.fov = clamp((16 / this.flybyPoint.distanceTo(aircraft.position)) * 57.3, 8, 55);
  }

  _top(aircraft: THREE.Object3D) {
    this.camera.position.copy(aircraft.position).add(new THREE.Vector3(0, 90 / this.look.zoom, 1));
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(aircraft.position);
  }
}
