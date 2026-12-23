/** Kubah langit: gradasi atmosfer, matahari, dan bintang. */
import * as THREE from 'three';
import { NOISE } from './shaderChunks.ts';
import type { Lighting } from './lighting.ts';

export class Sky {
  readonly uniforms: {
    uSun: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uZenith: { value: THREE.Color };
    uHorizon: { value: THREE.Color };
    uNight: { value: number };
    uOvercast: { value: number };
  };
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;

  constructor() {
    this.uniforms = {
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() },
      uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uNight: { value: 0 }, uOvercast: { value: 0 },
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .99999, p.w); }',
      fragmentShader: /* glsl */ `
        uniform vec3 uSun, uSunColor, uZenith, uHorizon; uniform float uNight, uOvercast; varying vec3 vDir;
        ${NOISE}
        void main() {
          vec3 d = normalize(vDir);
          float up = max(d.y, 0.), s = max(dot(d, uSun), 0.);
          vec3 color = mix(uHorizon, uZenith, 1. - exp(-up * 4.2));
          float clear = 1. - uOvercast;
          float low = exp(-max(uSun.y, 0.) * 5.);
          color += uSunColor * (pow(s, 6.) * .05 * low + pow(s, 48.) * .10 + pow(s, 700.) * .5) * clear * exp(-up * 1.5 * low);
          color += uSunColor * smoothstep(.99988, .99994, s) * 14. * clear * step(-.01, d.y);
          if (uNight > .05 && d.y > 0.) {
            vec2 cell = d.xz / (1. + d.y) * 85.;
            float star = step(.985, hash(floor(cell))) * smoothstep(.16, .0, length(fract(cell) - .5));
            color += vec3(.85, .9, 1.) * star * uNight * clear * smoothstep(.02, .25, d.y) * hash(floor(cell) + 5.);
          }
          gl_FragColor = vec4(color, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -100;
  }

  apply(light: Lighting, overcast: number) {
    const u = this.uniforms;
    u.uSun.value.copy(light.sunDirection); u.uSunColor.value.copy(light.sunColor);
    u.uZenith.value.copy(light.zenith); u.uHorizon.value.copy(light.horizon);
    u.uNight.value = light.night; u.uOvercast.value = overcast;
  }
}
