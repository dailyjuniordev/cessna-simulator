import type { Quat, Vec3 } from '../core/math.ts';

/** Posisi dan arah pesawat pada satu saat. */
export interface Pose { position: Vec3; attitude: Quat }

/** Perpindahan sejauh ini dalam satu langkah dianggap pindah tempat, jadi tidak dihaluskan. */
const JUMP_M = 60;

/** Salin pose supaya tidak ikut berubah bersama keadaan simulasi. */
export const copyPose = ({ position, attitude }: Pose): Pose => ({ position: { ...position }, attitude: { ...attitude } });

/**
 * Pose di antara dua langkah fisika, agar gerakan tetap halus walau jumlah langkah tiap gambar tidak rata.
 * @param t 0 = langkah sebelumnya, 1 = langkah terakhir
 */
export function blendPose(from: Pose | null, to: Pose, t: number): Pose {
  const a = from?.position, b = to.position;
  if (!a || t >= 1 || Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > JUMP_M) return to;
  const p = from.attitude, q = to.attitude, sign = p.w * q.w + p.x * q.x + p.y * q.y + p.z * q.z < 0 ? -1 : 1;
  const mix = (u: number, v: number) => u + (v - u) * t, turn = (u: number, v: number) => u + (sign * v - u) * t;
  const w = turn(p.w, q.w), x = turn(p.x, q.x), y = turn(p.y, q.y), z = turn(p.z, q.z), n = 1 / Math.hypot(w, x, y, z);
  return {
    position: { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z) },
    attitude: { w: w * n, x: x * n, y: y * n, z: z * n },
  };
}
