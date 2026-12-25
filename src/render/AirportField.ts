/** Bandara 3D di sekitar kamera. Yang jauh dilepas dari memori, jadi jumlah bandara di peta tidak menambah beban gambar. */
import * as THREE from 'three';
import { AirportMesh } from './AirportMesh.ts';
import type { Airport } from '../world/World.ts';

/** Pada 50 km bandara sudah hilang di balik kabut, juga saat cuaca paling cerah (m). */
const SHOW_WITHIN = 50_000, DROP_BEYOND = 60_000;

export class AirportField {
  readonly group = new THREE.Group();
  private readonly airports: Airport[];
  private readonly meshes = new Map<Airport, AirportMesh>();
  private night = 0;

  constructor(airports: Airport[]) { this.airports = airports; }

  /**
   * @param eye posisi pandang (NED)
   * @param budget bandara baru yang boleh dibangun pada gambar ini, yang terdekat dulu
   */
  update(eye: { x: number; y: number; z: number }, budget = 1) {
    const away = (airport: Airport) => Math.hypot(eye.x - airport.x, eye.y - airport.y);
    for (const [airport, mesh] of this.meshes) {
      if (away(airport) <= DROP_BEYOND) continue;
      this.group.remove(mesh.group);
      mesh.dispose();
      this.meshes.delete(airport);
    }
    const missing = this.airports.filter((airport) => !this.meshes.has(airport) && away(airport) < SHOW_WITHIN);
    if (missing.length > budget) missing.sort((a, b) => away(a) - away(b));
    for (const airport of missing.slice(0, budget)) {
      const mesh = new AirportMesh(airport);
      mesh.setNight(this.night);
      this.meshes.set(airport, mesh);
      this.group.add(mesh.group);
    }
    for (const mesh of this.meshes.values()) mesh.update(eye);
  }

  setNight(night: number) {
    this.night = night;
    for (const mesh of this.meshes.values()) mesh.setNight(night);
  }
}
