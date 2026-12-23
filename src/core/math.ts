/**
 * Matematika vektor dan quaternion untuk simulasi.
 * Dunia: x utara, y timur, z bawah (NED). Badan pesawat: x depan, y sayap kanan, z bawah.
 */

export interface Vec3 { x: number; y: number; z: number }
export interface Quat { w: number; x: number; y: number; z: number }
/** Sudut Euler penerbangan (radian). */
export interface Euler { roll: number; pitch: number; yaw: number }

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (lo: number, hi: number, v: number) => {
  const t = clamp((v - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Dekati target secara eksponensial; `tau` = tetapan waktu dalam detik. */
export const approach = (value: number, target: number, tau: number, dt: number) => value + (target - value) * (1 - Math.exp(-dt / tau));
/** Gerakkan nilai menuju target dengan laju maksimum tertentu. */
export const slew = (value: number, target: number, rate: number, dt: number) => value + clamp(target - value, -rate * dt, rate * dt);
export const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;
export const wrap180 = (deg: number) => wrap360(deg + 180) - 180;

/** Interpolasi linear pada tabel [[x, y], ...] yang urut menaik. */
export function lookup(table: readonly (readonly number[])[], x: number) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1];
      const [x1, y1] = table[i];
      return lerp(y0, y1, (x - x0) / (x1 - x0));
    }
  }
  return table[table.length - 1][1];
}

export const vec = (x = 0, y = 0, z = 0): Vec3 => ({ x, y, z });
export const add = (a: Vec3, b: Vec3) => vec(a.x + b.x, a.y + b.y, a.z + b.z);
export const sub = (a: Vec3, b: Vec3) => vec(a.x - b.x, a.y - b.y, a.z - b.z);
export const scale = (a: Vec3, s: number) => vec(a.x * s, a.y * s, a.z * s);
export const cross = (a: Vec3, b: Vec3) => vec(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
export const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
export const length = (a: Vec3) => Math.sqrt(dot(a, a));

/** Quaternion dari sudut Euler penerbangan (radian). */
export function quatFromEuler(roll: number, pitch: number, yaw: number): Quat {
  const cr = Math.cos(roll / 2), sr = Math.sin(roll / 2);
  const cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2);
  return {
    w: cr * cp * cy + sr * sp * sy,
    x: sr * cp * cy - cr * sp * sy,
    y: cr * sp * cy + sr * cp * sy,
    z: cr * cp * sy - sr * sp * cy,
  };
}

/** Sudut Euler (radian) dari quaternion. */
export function eulerFromQuat(q: Quat): Euler {
  return {
    roll: Math.atan2(2 * (q.w * q.x + q.y * q.z), 1 - 2 * (q.x * q.x + q.y * q.y)),
    pitch: Math.asin(clamp(2 * (q.w * q.y - q.z * q.x), -1, 1)),
    yaw: Math.atan2(2 * (q.w * q.z + q.x * q.y), 1 - 2 * (q.y * q.y + q.z * q.z)),
  };
}

/** Putar vektor dari sumbu badan ke dunia. */
export function bodyToWorld(q: Quat, v: Vec3) {
  const u = vec(q.x, q.y, q.z);
  const t = scale(cross(u, v), 2);
  return add(add(v, scale(t, q.w)), cross(u, t));
}

/** Putar vektor dari dunia ke sumbu badan. */
export const worldToBody = (q: Quat, v: Vec3) => bodyToWorld({ w: q.w, x: -q.x, y: -q.y, z: -q.z }, v);

/** Integrasikan orientasi dengan laju sudut badan (rad/s), lalu normalkan. */
export function integrateQuat(q: Quat, rate: Vec3, dt: number): Quat {
  const { x: p, y: qr, z: r } = rate;
  const h = dt / 2;
  const w = q.w + h * (-q.x * p - q.y * qr - q.z * r);
  const x = q.x + h * (q.w * p + q.y * r - q.z * qr);
  const y = q.y + h * (q.w * qr + q.z * p - q.x * r);
  const z = q.z + h * (q.w * r + q.x * qr - q.y * p);
  const n = 1 / Math.hypot(w, x, y, z);
  return { w: w * n, x: x * n, y: y * n, z: z * n };
}
