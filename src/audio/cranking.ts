/** Suara starter dari keadaan pesawat: dengung motor starter dan denyut kompresi silinder. Tanpa Web Audio, supaya bisa diuji. */
import type { Simulation } from '../sim/Simulation.ts';

/** Mesin 4 silinder 4 langkah: dua langkah kompresi tiap putaran. */
const COMPRESSIONS_PER_REV = 2;

export function crankingSound(sim: Simulation) {
  const { engine, electrical } = sim.state;
  const isCranking = sim.controls.switches.starter && electrical.hasPower && !engine.running && engine.rpm < 500;
  return {
    level: isCranking ? 1 : 0,
    /** Dengung motor starter naik bersama putarannya. */
    whineHz: 90 + engine.rpm * 0.9,
    /** Denyut kompresi; melambat saat baterai lemah atau mesin kebanjiran. */
    pulseHz: Math.max((engine.rpm / 60) * COMPRESSIONS_PER_REV, 1),
  };
}
