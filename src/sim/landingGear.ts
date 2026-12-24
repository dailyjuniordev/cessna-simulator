/** Suspensi, ban, rem, dan benturan badan pesawat dengan tanah. */
import { add, bodyToWorld, clamp, cross, lerp, scale, vec, worldToBody } from '../core/math.ts';
import type { AircraftConfig } from '../config/aircraft.ts';
import type { Quat, Vec3 } from '../core/math.ts';

/** Titik tanah di bawah pesawat: ketinggian MSL (m), normal permukaan (NED), dan jenisnya. */
export interface GroundSample { height: number; normal: Vec3; surface: string }
/** Apa pun yang bisa ditanya tanah di posisi utara, timur (m). */
export interface TerrainSampler { sample(x: number, y: number): GroundSample }
export interface RigidBody { position: Vec3; velocity: Vec3; attitude: Quat; rates: Vec3 }

const SURFACES: Record<string, { rolling: number; grip: number }> = {
  asphalt: { rolling: 0.018, grip: 0.8 },
  wetAsphalt: { rolling: 0.022, grip: 0.45 },
  grass: { rolling: 0.065, grip: 0.45 },
};

/** Gaya roda dalam sumbu badan untuk satu sub-langkah. */
/**
 * Bagian cengkeraman ban yang dipakai rem: `share` saat bergulir, `staticShare` di bawah `staticSpeed` (m/s).
 * Rem mencapai cengkeraman penuh pada `gripSpeed` (m/s).
 */
const BRAKE = { share: 0.5, staticShare: 0.85, staticSpeed: 0.5, gripSpeed: 0.02 };

export function computeGear(config: AircraftConfig, body: RigidBody, ground: GroundSample, input: { steer: number; brakeLeft: number; brakeRight: number }) {
  let force = vec(), moment = vec();
  const contacts: boolean[] = [];
  const friction = SURFACES[ground.surface] ?? SURFACES.grass;
  const up = worldToBody(body.attitude, ground.normal);

  for (const wheel of config.gear.wheels) {
    const world = add(body.position, bodyToWorld(body.attitude, wheel));
    const compression = -(-world.z - ground.height) * -ground.normal.z;
    const isTouching = compression > 0;
    contacts.push(isTouching);
    if (!isTouching) continue;

    const velocity = add(body.velocity, cross(body.rates, wheel));
    const closing = -(velocity.x * up.x + velocity.y * up.y + velocity.z * up.z);
    const bottomed = Math.max(compression - wheel.maxCompression, 0);
    const load = Math.max(wheel.stiffness * compression + 400000 * bottomed + wheel.damping * closing, 0);

    // Arah gelinding dan arah samping roda, di bidang tanah.
    const angle = wheel.steer ? input.steer : 0;
    const forward = vec(Math.cos(angle), Math.sin(angle), 0);
    const side = vec(-Math.sin(angle), Math.cos(angle), 0);
    const rollSpeed = velocity.x * forward.x + velocity.y * forward.y;
    const sideSpeed = velocity.x * side.x + velocity.y * side.y;

    const brake = wheel.brake === 'left' ? input.brakeLeft : wheel.brake === 'right' ? input.brakeRight : 0;
    const slip = sideSpeed / (Math.abs(rollSpeed) + 0.5);
    // Rem mencengkeram hampir seketika dan lebih kuat saat roda nyaris diam (gesek statis),
    // supaya rem parkir menahan pesawat sampai gas penuh. Gesekan gelinding tetap halus.
    const brakeShare = lerp(BRAKE.staticShare, BRAKE.share, clamp(Math.abs(rollSpeed) / BRAKE.staticSpeed, 0, 1));
    let along = -load * (friction.rolling * clamp(rollSpeed / 0.15, -1, 1) + brake * friction.grip * brakeShare * clamp(rollSpeed / BRAKE.gripSpeed, -1, 1));
    let across = -load * friction.grip * clamp(slip / 0.14, -1, 1);
    const demand = Math.hypot(along, across), available = load * friction.grip;
    if (demand > available) { along *= available / demand; across *= available / demand; }

    const wheelForce = add(scale(up, load), add(scale(forward, along), scale(side, across)));
    force = add(force, wheelForce);
    moment = add(moment, cross(vec(wheel.x, wheel.y, wheel.z - compression), wheelForce));
  }
  return { force, moment, contacts, onGround: contacts.some(Boolean) };
}

/** Nama bagian badan pesawat yang menyentuh tanah, atau null. */
export function findStrike(config: AircraftConfig, body: RigidBody, ground: GroundSample): string | null {
  for (const point of config.gear.strikePoints) {
    const world = add(body.position, bodyToWorld(body.attitude, point));
    if (-world.z < ground.height) return point.name;
  }
  return null;
}
