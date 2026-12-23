/** Garis hujan di sekitar kamera. */
import * as THREE from 'three';
import { createRandom } from '../core/random.ts';

const BOX = 26;
export class Rain {
  readonly mesh: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: { uShift: { value: THREE.Vector3 }; uStreak: { value: THREE.Vector3 } };
  private readonly shift = new THREE.Vector3();

  /** @param amount kerapatan hujan 0–1 */
  constructor(amount: number) {
    const count = Math.round(amount * 900), random = createRandom(3), positions: number[] = [], ends: number[] = [];
    for (let i = 0; i < count; i++) {
      const p = [random.range(0, BOX), random.range(0, BOX), random.range(0, BOX)];
      positions.push(...p, ...p); ends.push(0, 1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aEnd', new THREE.Float32BufferAttribute(ends, 1));
    this.uniforms = { uShift: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3(0, -0.6, 0) } };
    this.mesh = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
      uniforms: this.uniforms, transparent: true, depthWrite: false,
      vertexShader: `attribute float aEnd; uniform vec3 uShift, uStreak; varying float vFade;
        void main() { vec3 p = mod(position + uShift, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)}; vFade = smoothstep(13., 4., length(p)); gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + p + uStreak * aEnd, 1.); }`,
      fragmentShader: 'varying float vFade; void main() { gl_FragColor = vec4(.78, .83, .87, .28 * vFade); }',
    }));
    this.mesh.frustumCulled = false; this.mesh.visible = count > 0;
  }

  /** @param velocity gerak kamera (m/s) */
  update(velocity: THREE.Vector3, dt: number) {
    const fall = new THREE.Vector3(-velocity.x, -9 - velocity.y, -velocity.z);
    this.shift.addScaledVector(fall, dt);
    this.uniforms.uShift.value.set(this.shift.x % BOX, this.shift.y % BOX, this.shift.z % BOX).addScalar(BOX);
    this.uniforms.uStreak.value.copy(fall).multiplyScalar(0.035);
  }
}
