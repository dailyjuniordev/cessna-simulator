/** Saklar kokpit dan autopilot sebagai data tampilan dan perintah. Tanpa DOM. */
import { wrap360 } from '../core/math.ts';
import { engageAutopilot } from '../sim/autopilot.ts';
import type { Controls } from '../sim/controls.ts';
import type { Simulation } from '../sim/Simulation.ts';

export type Switches = Controls['switches'];
/** Saklar yang cukup dibalik ON/OFF. */
export type ToggleSwitch = 'master' | 'alternator' | 'avionics' | 'navLights' | 'landingLight' | 'fuelPump' | 'pitotHeat' | 'alternateStatic' | 'parkingBrake';

export interface SystemsView {
  switches: Switches;
  autopilot: { engaged: boolean; lateral: 'HDG' | 'NAV' | 'ROL'; vertical: 'ALT' | 'VS'; headingBug: number; targetAltitudeFt: number; targetFpm: number };
  mixture: number;
  altimeterHpa: number;
}

export function systemsView(sim: Simulation): SystemsView {
  const { engaged, lateral, vertical, headingBug, targetAltitudeFt, targetFpm } = sim.state.autopilot;
  return {
    switches: { ...sim.controls.switches },
    autopilot: { engaged, lateral, vertical, headingBug, targetAltitudeFt, targetFpm },
    mixture: Math.round(sim.controls.mixture * 100) / 100,
    altimeterHpa: sim.state.instruments.altimeterHpa,
  };
}

/** Nyalakan atau matikan autopilot. Butuh avionik; arah dan ketinggian target diisi dari keadaan sekarang bila belum masuk akal. */
export function toggleAutopilot(sim: Simulation) {
  const { autopilot, instruments, surfaces, electrical } = sim.state, { elevatorUp, elevatorDown, trimRange } = sim.aircraft.surfaces;
  if (autopilot.engaged) { autopilot.engaged = false; return; }
  if (!electrical.hasAvionics) return;
  if (!autopilot.hasHeadingBug) autopilot.headingBug = Math.round(instruments.headingDeg);
  autopilot.hasHeadingBug = true;
  if (Math.abs(autopilot.targetAltitudeFt - instruments.altitudeFt) > 6000 || !autopilot.hasTargetAltitude) autopilot.targetAltitudeFt = Math.max(Math.round(instruments.altitudeFt / 100) * 100, 500);
  autopilot.hasTargetAltitude = true;
  const pull = -surfaces.elevator - sim.controls.trim * trimRange;
  engageAutopilot(autopilot, instruments, pull / (pull >= 0 ? elevatorUp : elevatorDown));
}

export const nudgeHeading = (sim: Simulation, delta: number) => { const ap = sim.state.autopilot; ap.hasHeadingBug = true; ap.headingBug = wrap360(ap.headingBug + delta); };
export const nudgeAltitude = (sim: Simulation, delta: number) => { const ap = sim.state.autopilot; ap.hasTargetAltitude = true; ap.targetAltitudeFt = Math.min(Math.max(ap.targetAltitudeFt + delta, 500), 14000); };
export const nudgeClimb = (sim: Simulation, delta: number) => { const ap = sim.state.autopilot; ap.targetFpm = Math.min(Math.max(ap.targetFpm + delta, -1200), 1000); };
