/**
 * Pencahayaan bertingkat seperti diwarnai spidol: bayangan, separuh terang, dan terang penuh, tanpa gradasi halus.
 * Dipakai pesawat dan bangunan bandara; medan, kota, dan kokpit tetap halus supaya jarak dan ketinggian mudah dibaca.
 */
import * as THREE from 'three';

/**
 * Terang dari sinar matahari menurut sudut permukaan, dari membelakangi (kiri) ke menghadap penuh (kanan).
 * Membelakangi hanya mendapat cahaya langit; miring separuh; menghadap penuh.
 */
export const MARKER_STEPS = [0, 0, 0.5, 0.9];

let ramp: THREE.DataTexture | null = null;

/** Tekstur tangga terang yang dibaca MeshToonMaterial; satu untuk semua material. */
export function markerRamp() {
  if (ramp) return ramp;
  ramp = new THREE.DataTexture(new Uint8Array(MARKER_STEPS.map((step) => Math.round(step * 255))), MARKER_STEPS.length, 1, THREE.RedFormat);
  ramp.minFilter = THREE.NearestFilter; ramp.magFilter = THREE.NearestFilter; ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

export function createMarkerMaterial(parameters: THREE.MeshToonMaterialParameters = {}) {
  return new THREE.MeshToonMaterial({ gradientMap: markerRamp(), ...parameters });
}
