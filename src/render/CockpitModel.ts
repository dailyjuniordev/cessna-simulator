/** Interior yang terlihat dari kursi pilot: rangka kaca, glareshield, pintu, dan kemudi. */
import * as THREE from 'three';
import { GeometryBuilder } from './GeometryBuilder.ts';
import type { SimState } from '../sim/Simulation.ts';

const TRIM = '#2a2c2c', LINING = '#9a9488', METAL = '#55595a';
/** Letak mata pilot (kursi kiri). */
export const PILOT_EYE = new THREE.Vector3(-0.26, 0.63, 0.14);

export class CockpitModel {
  readonly root = new THREE.Group();
  private readonly yokes: THREE.Group[];

  constructor() {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide });
    const b = new GeometryBuilder(), v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    // Glareshield melengkung di atas panel.
    b.box(1.04, 0.03, 0.34, 0, 0.325, -0.7, TRIM, [0.06, 0, 0]).cylinder(0.022, 0.022, 1.04, 0, 0.317, -0.53, '#1b1c1d', [0, 0, Math.PI / 2]);
    b.box(1.04, 0.5, 0.03, 0, 0.065, -0.6, '#33383a', [-0.08, 0, 0]);
    // Rangka kaca depan dan tiang pintu.
    for (const s of [-1, 1]) {
      b.quad(v(s * 0.5, 0.36, -0.9), v(s * 0.53, 0.36, -0.865), v(s * 0.49, 0.94, -0.325), v(s * 0.45, 0.95, -0.36), LINING);
      b.quad(v(s * 0.545, 0.34, -0.3), v(s * 0.545, 0.34, -0.255), v(s * 0.53, 0.92, -0.225), v(s * 0.53, 0.92, -0.27), LINING);
      b.quad(v(s * 0.55, 0.34, 0.66), v(s * 0.55, 0.34, 0.8), v(s * 0.53, 0.92, 0.78), v(s * 0.53, 0.92, 0.64), LINING);
      b.quad(v(s * 0.55, 0.36, -0.9), v(s * 0.55, 0.36, 1.6), v(s * 0.53, -0.5, 1.6), v(s * 0.53, -0.5, -0.9), LINING);
      b.quad(v(s * 0.55, 0.86, -0.3), v(s * 0.55, 0.86, 1.6), v(s * 0.3, 0.965, 1.6), v(s * 0.3, 0.965, -0.36), LINING);
    }
    b.box(1.1, 0.04, 0.07, 0, 0.935, -0.34, LINING).box(0.7, 0.02, 1.9, 0, 0.965, 0.6, LINING);
    // Dek di antara glareshield dan moncong, mengikuti lengkung badan.
    const crest = (a: number) => v(Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** (2 / 3) * 0.535, -0.06 + Math.abs(Math.cos(a)) ** (2 / 3) * 0.528, -0.955);
    for (let i = -7; i < 7; i++) { const p = crest(i * 0.2), n = crest((i + 1) * 0.2); b.quad(p, n, v(n.x, 0.27, -0.86), v(p.x, 0.27, -0.86), '#3b4042'); }
    // Kompas magnetik menggantung di atas kaca depan.
    b.box(0.07, 0.05, 0.05, 0, 0.885, -0.4, '#191a1a');
    this.root.add(new THREE.Mesh(b.build(), material));

    this.yokes = [-0.27, 0.27].map((x) => {
      const yoke = new THREE.Group(), y = new GeometryBuilder();
      y.cylinder(0.014, 0.014, 0.3, 0, 0, -0.15, METAL, [Math.PI / 2, 0, 0]).box(0.26, 0.03, 0.03, 0, 0, 0, '#1d1e1f').box(0.03, 0.13, 0.03, -0.125, 0.05, 0.005, '#1d1e1f', [0, 0, 0.12]).box(0.03, 0.13, 0.03, 0.125, 0.05, 0.005, '#1d1e1f', [0, 0, -0.12]);
      yoke.add(new THREE.Mesh(y.build(), material));
      yoke.position.set(x, 0.12, -0.34);
      this.root.add(yoke);
      return yoke;
    });
  }

  update(state: SimState) {
    for (const yoke of this.yokes) {
      yoke.rotation.z = -state.surfaces.aileron * 3.4;
      yoke.position.z = -0.34 - state.surfaces.elevator * 0.22;
    }
  }
}
