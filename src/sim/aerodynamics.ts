/**
 * Gaya dan momen aerodinamika.
 * Di bawah stall memakai turunan stabilitas; di atas stall tiap panel sayap menambahkan
 * selisihnya terhadap garis linear, sehingga autorotasi (spin) muncul dengan sendirinya.
 */
import { clamp, lerp, smoothstep, vec } from '../core/math.ts';
import type { AircraftConfig } from '../config/aircraft.ts';

/** Aliran udara relatif dalam sumbu badan (m/s), kepadatan, laju sudut (rad/s), dan laju sudut serang. */
export interface AirFlow { u: number; v: number; w: number; density: number; p: number; q: number; r: number; alphaDot: number }
/** Defleksi bidang kendali (radian) dan flap (derajat). */
export interface SurfaceDeflection { elevator: number; aileron: number; rudder: number; flaps: number }
export interface AeroContext {
  wingHeight: number;
  /** Tekanan slipstream baling-baling (Pa). */
  slipstream: number;
  /** Geseran titik berat (fraksi chord). */
  cgShift: number;
  /** Pengali efek baling-baling 0–1. */
  handling: number;
}

/** Interpolasi tabel flap pada sudut flap tertentu. */
function flapValue(flaps: AircraftConfig['flaps'], table: number[], degrees: number) {
  const i = clamp(Math.floor(degrees / 10), 0, table.length - 2);
  return lerp(table[i], table[i + 1], (degrees - flaps.detents[i]) / 10);
}

/** Kurva CL satu panel: linear, membulat di puncak, lalu jatuh ke model pelat datar. */
function sectionLift(alpha: number, CL0: number, CLa: number, CLmax: number, stall: AircraftConfig['stall']) {
  const side = alpha >= -CL0 / CLa ? 1 : -1;
  const peak = side > 0 ? CLmax : stall.CLmin;
  const roundStart = (peak - side * CLa * stall.roundWidth / 2 - CL0) / CLa;
  const critical = roundStart + side * stall.roundWidth;
  const linear = CL0 + CLa * alpha;
  const beyond = side * (alpha - roundStart);
  if (beyond <= 0) return { CL: linear, stalled: 0 };
  if (side * (alpha - critical) <= 0) {
    return { CL: linear - (side * CLa * beyond * beyond) / (2 * stall.roundWidth), stalled: 0 };
  }
  const stalled = smoothstep(0, stall.breakWidth, side * (alpha - critical));
  return { CL: lerp(peak, 1.1 * Math.sin(2 * alpha), stalled), stalled };
}

export function computeAerodynamics(config: AircraftConfig, flow: AirFlow, surfaces: SurfaceDeflection, context: AeroContext) {
  const { wing, aero, stall, flaps, propeller } = config;
  const { u, v, w, density, p, q, r } = flow;
  const speed = Math.hypot(u, v, w);
  if (speed < 0.5) return { force: vec(), moment: vec(), alpha: 0, beta: 0, CL: 0, stalled: 0 };

  const alpha = Math.atan2(w, u);
  const beta = Math.asin(clamp(v / speed, -1, 1));
  const qbar = 0.5 * density * speed * speed;
  const safeSpeed = Math.max(speed, 8);
  const pHat = (p * wing.span) / (2 * safeSpeed);
  const qHat = (q * wing.chord) / (2 * safeSpeed);
  const rHat = (r * wing.span) / (2 * safeSpeed);
  const alphaDotHat = (flow.alphaDot * wing.chord) / (2 * safeSpeed);
  const elevatorPressure = qbar + propeller.slipstreamElevator * context.slipstream;
  const rudderPressure = qbar + propeller.slipstreamRudder * context.slipstream;

  // --- Panel sayap: koreksi nonlinier di sekitar dan di atas stall ---
  const CL0 = aero.CL0 + flapValue(flaps, flaps.dCL, surfaces.flaps);
  const CLmax = flapValue(flaps, flaps.CLmax, surfaces.flaps);
  const rollShare = Math.abs(aero.Clp) / (aero.CLa / 6);
  let dCL = 0, dCD = 0, dRoll = 0, dYaw = 0, stalled = 0;
  for (let i = 0; i < wing.strips; i++) {
    const eta = (2 * i + 1) / wing.strips - 1; // −1 ujung kiri … +1 ujung kanan
    const y = (eta * wing.span) / 2;
    const twist = wing.washout * (0.5 - Math.abs(eta));
    const local = alpha + twist + clamp((p * y) / safeSpeed, -0.6, 0.6);
    const pressure = clamp(1 - (r * y) / safeSpeed, 0.3, 1.7) ** 2;
    const section = sectionLift(local, CL0, aero.CLa, CLmax, stall);
    const excess = (section.CL - (CL0 + aero.CLa * local)) * pressure;
    const drag = section.stalled * (1.15 * Math.sin(local) ** 2 + 0.03) * pressure;
    dCL += excess; dCD += drag; stalled += section.stalled;
    dRoll -= (excess * rollShare + drag * Math.sin(alpha)) * (eta / 2);
    dYaw += drag * (eta / 2);
  }
  dCL /= wing.strips; dCD /= wing.strips; dRoll /= wing.strips; dYaw /= wing.strips; stalled /= wing.strips;

  // --- Longitudinal ---
  const tail = elevatorPressure / qbar;
  const elevatorPower = lerp(1, stall.elevatorRetained, stalled);
  const wingCL = CL0 + aero.CLa * clamp(alpha, -1.2, 1.2) + dCL;
  const CL = wingCL + aero.CLq * qHat + aero.CLde * surfaces.elevator * tail * elevatorPower;
  const heightRatio = (16 * Math.max(context.wingHeight, 0.5)) / wing.span;
  const groundEffect = heightRatio ** 2 / (1 + heightRatio ** 2);
  const CD = aero.CD0 + groundEffect * aero.K * wingCL * wingCL + dCD
    + flapValue(flaps, flaps.dCD, surfaces.flaps) + aero.CDbeta * beta * beta;
  const Cma = aero.Cma + aero.CLa * context.cgShift;
  const Cm = aero.Cm0 + Cma * clamp(alpha, -1.2, 1.2) + flapValue(flaps, flaps.dCm, surfaces.flaps)
    + aero.Cmde * surfaces.elevator * tail * elevatorPower
    + (aero.Cmq * qHat + aero.Cmadot * alphaDotHat) * Math.sqrt(tail);

  // --- Lateral ---
  const fin = rudderPressure / qbar;
  const CY = aero.CYb * beta + aero.CYp * pHat + aero.CYr * rHat + aero.CYdr * surfaces.rudder * fin;
  const Cl = aero.Clb * beta + aero.Clp * pHat + aero.Clr * rHat + dRoll
    + aero.Clda * surfaces.aileron * lerp(1, 0.55, stalled) + aero.Cldr * surfaces.rudder * fin
    + aero.ClRig * context.handling;
  const Cn = aero.Cnb * beta + aero.Cnp * pHat + aero.Cnr * rHat + dYaw
    + aero.Cnda * surfaces.aileron + aero.Cndr * surfaces.rudder * fin + aero.CnRig * context.handling;

  // --- Dari sumbu angin ke sumbu badan ---
  const qS = qbar * wing.area;
  const lift = qS * CL, drag = qS * CD;
  const ca = Math.cos(alpha), sa = Math.sin(alpha);
  return {
    force: vec(lift * sa - drag * ca, qS * CY, -lift * ca - drag * sa),
    moment: vec(qS * wing.span * Cl, qS * wing.chord * Cm, qS * wing.span * Cn),
    alpha, beta, CL, stalled,
  };
}
