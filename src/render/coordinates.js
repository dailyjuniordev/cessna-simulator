/**
 * Pertemuan dua sistem sumbu. Simulasi: x utara/depan, y timur/kanan, z bawah.
 * Three.js: x timur/kanan, y atas, −z utara/depan.
 */
import * as THREE from 'three';
export const toScene = (v, target = new THREE.Vector3()) => target.set(v.y, -v.z, -v.x);
export const quatToScene = (q, target = new THREE.Quaternion()) => target.set(q.y, -q.z, -q.x, q.w);
/** Putaran Three.js untuk benda yang menghadap arah kompas tertentu. */
export const headingToYaw = (headingDeg) => (-headingDeg * Math.PI) / 180;
