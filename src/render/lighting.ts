/** Warna langit dan cahaya matahari menurut jam dan cuaca. */
import * as THREE from 'three';
import { clamp, smoothstep } from '../core/math.ts';
import { DEG } from '../core/units.ts';

const LATITUDE = -6.4 * DEG, DECLINATION = -23 * DEG;
/** Dari malam sampai siang, menurut ketinggian matahari (derajat). */
const KEYS = [
  { at: -14, zenith: '#0a1026', horizon: '#1c2844', sun: '#8fa8d8', power: 0, ambient: 0.62 },
  { at: -6, zenith: '#15234c', horizon: '#564a66', sun: '#5a3040', power: 0.05, ambient: 0.5 },
  { at: 0, zenith: '#2c4a86', horizon: '#ea9a62', sun: '#ff8a4a', power: 0.9, ambient: 0.55 },
  { at: 7, zenith: '#3c6fb3', horizon: '#f0cfa0', sun: '#ffc07e', power: 2.3, ambient: 0.85 },
  { at: 20, zenith: '#2f6fbd', horizon: '#c3d9e6', sun: '#ffeccf', power: 3.1, ambient: 1.05 },
  { at: 60, zenith: '#1f5fb4', horizon: '#b4d0e4', sun: '#fff7ea', power: 3.5, ambient: 1.15 },
];

export function sunDirection(hour: number) {
  const h = (hour - 12) * 15 * DEG;
  const up = Math.sin(LATITUDE) * Math.sin(DECLINATION) + Math.cos(LATITUDE) * Math.cos(DECLINATION) * Math.cos(h);
  const east = -Math.cos(DECLINATION) * Math.sin(h);
  const north = Math.sin(DECLINATION) * Math.cos(LATITUDE) - Math.cos(DECLINATION) * Math.cos(h) * Math.sin(LATITUDE);
  return new THREE.Vector3(east, up, -north).normalize();
}

export function createLighting(hour: number, weather: { cloudCover: number; visibilityKm: number }) {
  const sun = sunDirection(hour);
  const elevation = Math.asin(sun.y) / DEG;
  let i = 1;
  while (i < KEYS.length - 1 && elevation > KEYS[i].at) i++;
  const a = KEYS[i - 1], b = KEYS[i], t = clamp((elevation - a.at) / (b.at - a.at), 0, 1);
  const blend = (key: 'zenith' | 'horizon' | 'sun') => new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), t);
  const overcast = smoothstep(0.55, 1, weather.cloudCover);
  const zenith = blend('zenith'), horizon = blend('horizon');
  const grey = new THREE.Color().setScalar((horizon.r + horizon.g + horizon.b) / 3 * 0.82);
  zenith.lerp(grey, overcast * 0.9);
  horizon.lerp(grey, overcast * 0.8 + (1 - overcast) * smoothstep(12, 3, weather.visibilityKm) * 0.5);
  return {
    sunDirection: sun, elevation, zenith, horizon,
    sunColor: blend('sun').multiplyScalar((a.power + (b.power - a.power) * t) * (1 - overcast * 0.85)),
    ambient: (a.ambient + (b.ambient - a.ambient) * t) * (1 + overcast * 0.15),
    night: smoothstep(2, -7, elevation),
    fogDensity: 1.75 / (weather.visibilityKm * 1000),
  };
}
export type Lighting = ReturnType<typeof createLighting>;
