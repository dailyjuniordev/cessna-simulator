/** Bahan medan: tutupan lahan nyata ditambah pola prosedural sawah, atap, hutan, dan air. */
import * as THREE from 'three';
import { CLOUD_SHADOW, NOISE } from './shaderChunks.ts';
import { DETAIL_RADIUS } from '../world/TerrainData.ts';
import type { TerrainData } from '../world/TerrainData.ts';
import type { CoverWindow } from './CoverWindow.ts';

/** Panjang ulang koordinat halus (m). */
const FINE_PERIOD = 12_800;

const vertexShader = /* glsl */ `
  varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vFine; varying float vDepth;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.);
    vWorld = (modelMatrix * vec4(position, 1.)).xyz;
    // Pola halus dihitung dari pusat petak: jauh dari titik acuan, angka 32-bit terlalu kasar untuk meter ke bawah.
    vFine = mod(modelMatrix[3].xz, ${FINE_PERIOD.toFixed(1)}) + position.xz;
    vNormalW = normal; vDepth = length(view.xyz);
    gl_Position = projectionMatrix * view;
  }`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uCover, uDetail; uniform vec4 uBounds; uniform float uDetailSpan;
  uniform vec3 uSun, uSunColor, uZenith, uHorizon, uEye; uniform float uAmbient, uNight, uFog, uCloud, uTime; uniform vec2 uDrift;
  varying vec3 vWorld; varying vec3 vNormalW; varying vec2 vFine; varying float vDepth;
  ${NOISE} ${CLOUD_SHADOW}

  // Petak-petak sawah: hijau muda, hijau tua, kuning panen, dan genangan.
  vec3 fields(vec2 p, float px) {
    float a = floor(noise(p / 900.) * 5.) * .55; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 q = r * p / vec2(58., 34.), id = floor(q), f = abs(fract(q) - .5);
    float h = hash(id), wide = noise(p / 1500. + 9.);
    vec3 c = mix(vec3(.115, .19, .035), vec3(.2, .27, .06), h);
    c = mix(c, vec3(.36, .3, .1), step(.74 - wide * .25, hash(id + 3.)));
    c = mix(c, vec3(.13, .15, .13), step(.9, hash(id + 8.)));
    float bank = smoothstep(.5 - .05, .5, max(f.x, f.y));
    vec3 far = mix(vec3(.17, .225, .06), vec3(.24, .25, .085), wide);
    return mix(mix(c, vec3(.1, .11, .04), bank * .7), far, smoothstep(.25, 1.1, px / 34.));
  }

  // Permukiman: atap genting, seng, beton, dengan jalan di antaranya.
  vec3 town(vec2 p, float px, out float lit) {
    float a = floor(noise(p / 700. + 4.) * 4.) * .4; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
    vec2 q = r * p / vec2(15., 12.), id = floor(q), f = fract(q);
    float h = hash(id), big = noise(p / 420.);
    vec3 roof = mix(vec3(.36, .13, .065), vec3(.26, .1, .06), h);
    roof = mix(roof, vec3(.4, .4, .4), step(.68, hash(id + 2.)));
    roof = mix(roof, vec3(.12, .17, .06), step(.84, hash(id + 6.)));
    roof *= .8 + .35 * step(.5, f.x);
    vec2 street = fract(q / vec2(5., 7.));
    float road = max(step(street.x, .13), step(street.y, .11));
    vec3 far = mix(vec3(.23, .15, .115), vec3(.31, .285, .26), clamp(big * .6 + noise(p / 95.) * .5, 0., 1.));
    far = mix(far, vec3(.12, .15, .06), smoothstep(.55, .85, noise(p / 180. + 30.)) * .6);
    lit = step(.72, hash(id + 11.)) * smoothstep(.2, .02, length(f - .5)) * (1. - smoothstep(.3, 1.6, px / 12.)) * 2.4
        + road * .35 * (1. - smoothstep(.6, 3., px / 12.)) + .10 + .16 * big;
    return mix(mix(roof, vec3(.15), road), far, smoothstep(.25, 1.1, px / 12.));
  }

  vec3 forest(vec2 p, float px) {
    float crown = noise(vFine / 7.) * (1. - smoothstep(.3, 1.2, px / 7.)), stand = fbm(p / 160.);
    vec3 c = mix(vec3(.028, .06, .018), vec3(.085, .135, .035), stand * .75 + crown * .4);
    return mix(c, vec3(.13, .17, .045), smoothstep(.62, .8, noise(p / 640. + 2.)) * .5);
  }

  void main() {
    vec2 p = vWorld.xz;
    vec3 toEye = uEye - vWorld, eye = normalize(toEye);
    float px = max(length(dFdx(vFine)), length(dFdy(vFine)));
    vec2 wobble = vec2(noise(p / 70.), noise(p / 70. + 40.)) - .5;
    vec2 place = p + wobble * 110. - uBounds.xy;
    vec4 detail = texture2D(uDetail, place / uDetailSpan);
    float near = detail.a * (1. - smoothstep(${(DETAIL_RADIUS * 0.8).toFixed(1)}, ${DETAIL_RADIUS.toFixed(1)}, length(toEye.xz)));
    vec3 cover = mix(texture2D(uCover, place / uBounds.zw).rgb, detail.rgb, near);
    float water = smoothstep(.45, .6, cover.b);
    float built = smoothstep(.3, .6, cover.r + (noise(p / 45.) - .5) * .25), trees = smoothstep(.3, .62, cover.g);

    vec3 normal = normalize(vNormalW);
    float steep = 1. - normal.y, lit = 0.;
    vec3 color = fields(p, px);
    color = mix(color, forest(p, px), max(trees, smoothstep(.06, .2, steep)));
    color = mix(color, mix(vec3(.2, .17, .12), vec3(.27, .25, .23), noise(p / 90.)), smoothstep(.3, .5, steep) * .75);
    if (built > .01) color = mix(color, town(p, px, lit), built);
    color = mix(color, vec3(.13, .16, .06), smoothstep(1900., 2700., vWorld.y) * .45);
    lit *= built;
    color *= mix(1., .72 + .56 * noise(vFine / 1.3) * (.6 + .8 * noise(vFine / 11.)), 1. - smoothstep(.2, 1.4, px));

    float shade = cloudShadow(p, uCloud, uDrift);
    float sun = max(dot(normal, uSun), 0.) * shade;
    vec3 sky = mix(uHorizon, uZenith, .45);
    vec3 result = color * (uSunColor * sun * .82 + sky * uAmbient * (.55 + .45 * normal.y));

    if (water > .01) {
      float t = uTime * .6, calm = 1. - smoothstep(600., 9000., vDepth);
      vec2 ripple = (vec2(noise(vFine / 9. + t), noise(vFine / 9. - t + 20.)) - .5) * .11 * calm + (vec2(noise(p / 60. + t * .3), noise(p / 60. + 9. - t * .2)) - .5) * .05;
      vec3 n = normalize(vec3(ripple.x, 1., ripple.y));
      float fresnel = .03 + .97 * pow(1. - max(dot(n, eye), 0.), 5.);
      vec3 mirror = reflect(-eye, n);
      vec3 deep = mix(vec3(.018, .06, .075), vec3(.07, .09, .065), smoothstep(2., 30., vWorld.y)) * (uSunColor * .3 * shade + sky * uAmbient * .7);
      vec3 reflected = mix(uHorizon, uZenith, 1. - exp(-max(mirror.y, 0.) * 4.2));
      vec3 glint = uSunColor * pow(max(dot(mirror, uSun), 0.), mix(420., 90., smoothstep(0., 9000., vDepth))) * 1.6 * shade;
      result = mix(result, mix(deep, reflected, fresnel) + glint, water);
      lit *= 1. - water;
    }

    result += vec3(1., .62, .3) * lit * uNight * .55;
    float haze = 1. - exp(-uFog * uFog * vDepth * vDepth);
    result = mix(result, uHorizon, haze);
    gl_FragColor = vec4(result, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function createTerrainMaterial(terrain: TerrainData, detail: CoverWindow) {
  const { overview } = terrain, pixels = overview.width * overview.height;
  const rgba = new Uint8Array(pixels * 4);
  for (let i = 0; i < pixels; i++) {
    rgba[i * 4] = overview.cover[i * 3]; rgba[i * 4 + 1] = overview.cover[i * 3 + 1]; rgba[i * 4 + 2] = overview.cover[i * 3 + 2]; rgba[i * 4 + 3] = 255;
  }
  const cover = new THREE.DataTexture(rgba, overview.width, overview.height, THREE.RGBAFormat);
  cover.magFilter = THREE.LinearFilter; cover.minFilter = THREE.LinearMipmapLinearFilter; cover.generateMipmaps = true; cover.needsUpdate = true;
  return new THREE.ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      uCover: { value: cover },
      uDetail: { value: detail.texture }, uDetailSpan: { value: detail.span },
      uBounds: { value: new THREE.Vector4(terrain.west, -terrain.north, overview.width * overview.cell, overview.height * overview.cell) },
      uSun: { value: new THREE.Vector3() }, uSunColor: { value: new THREE.Color() }, uZenith: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
      uEye: { value: new THREE.Vector3() }, uAmbient: { value: 1 }, uNight: { value: 0 }, uFog: { value: 1e-5 }, uCloud: { value: 0 }, uTime: { value: 0 }, uDrift: { value: new THREE.Vector2() },
    },
  });
}
