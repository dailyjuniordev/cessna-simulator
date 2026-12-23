/** Potongan GLSL yang dipakai bersama oleh medan, langit, dan awan. */
export const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.13 + 7.) * .3 + noise(p * 4.31 + 3.) * .15; }
`;
/** Bayangan awan di tanah: 1 = terang. */
export const CLOUD_SHADOW = /* glsl */ `
  float cloudShadow(vec2 p, float cover, vec2 drift) {
    float n = fbm((p + drift) / 2600.);
    return 1. - .55 * smoothstep(.72 - cover * .42, .86 - cover * .3, n) * step(.02, cover);
  }
`;
