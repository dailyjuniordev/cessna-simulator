/** Sistem listrik 24 V: baterai, alternator 60 A, dan beban per perangkat. */
import { approach, clamp } from '../core/math.ts';
import type { Controls } from './controls.ts';

const LOADS = { avionics: 9, pitotHeat: 6, landingLight: 9, navLights: 5, fuelPump: 5, flapMotor: 9, starter: 180, base: 2 };
const BATTERY_AMP_SECONDS = 12.75 * 3600;
/** Hambatan dalam baterai (ohm): tegangan turun sebanding arus yang ditarik darinya. */
const BATTERY_OHMS = 0.045;

export const createElectricalState = (isOn: boolean) => ({ volts: isOn ? 28 : 0, amps: 0, charge: 1, hasPower: isOn, hasAvionics: isOn, hasAlternator: isOn });

export type ElectricalState = ReturnType<typeof createElectricalState>;

export interface ElectricalLoad { rpm: number; isCranking: boolean; isFlapMoving: boolean; alternatorFailed: boolean }

export function stepElectrical(state: ElectricalState, switches: Controls['switches'], { rpm, isCranking, isFlapMoving, alternatorFailed }: ElectricalLoad, dt: number) {
  const on = switches.master;
  const demand = !on ? 0 : LOADS.base
    + (switches.avionics ? LOADS.avionics : 0) + (switches.pitotHeat ? LOADS.pitotHeat : 0)
    + (switches.landingLight ? LOADS.landingLight : 0) + (switches.navLights ? LOADS.navLights : 0)
    + (switches.fuelPump ? LOADS.fuelPump : 0) + (isFlapMoving ? LOADS.flapMotor : 0) + (isCranking ? LOADS.starter : 0);
  // Alternator 60 A sudah memberi sekitar sepertiganya saat langsam dan penuh di atas 1300 RPM.
  const available = on && switches.alternator && !alternatorFailed ? 60 * clamp((rpm - 400) / 900, 0, 1) : 0;
  state.hasAlternator = available >= demand && available > 0;
  const chargeCurrent = state.hasAlternator ? Math.min(available - demand, 20 * (1 - state.charge) + 1) : available - demand;
  state.charge = clamp(state.charge + (chargeCurrent * dt) / BATTERY_AMP_SECONDS, 0, 1);
  state.amps = approach(state.amps, chargeCurrent, 0.4, dt);
  const restVolts = 19 + 6.2 * Math.pow(state.charge, 0.35);
  const drawn = isCranking ? 0 : clamp(demand - available, 0, 40);
  const batteryVolts = restVolts - drawn * BATTERY_OHMS - (isCranking ? 3 : 0);
  state.volts = approach(state.volts, !on ? 0 : state.hasAlternator ? 28 : batteryVolts, 0.3, dt);
  state.hasPower = on && state.volts > 18.5 && state.charge > 0;
  state.hasAvionics = state.hasPower && switches.avionics;
}
