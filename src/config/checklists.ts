/** Checklist yang memeriksa dirinya sendiri dari keadaan pesawat. */
import { RUN_UP, runUpResult } from '../sim/runUp.ts';
import type { Simulation } from '../sim/Simulation.ts';

export interface ChecklistItem { label: string; want: string; ok: (sim: Simulation) => boolean }
export interface Checklist { name: string; phase: (context: { sim: Simulation }) => boolean; items: ChecklistItem[] }

const s = (sim: Simulation) => sim.controls.switches;

export const CHECKLISTS: Checklist[] = [
  {
    name: 'Start mesin', phase: ({ sim }) => !sim.state.engine.running && sim.state.onGround,
    items: [
      { label: 'Rem parkir', want: 'Pasang', ok: (sim) => s(sim).parkingBrake },
      { label: 'Bahan bakar', want: 'KEDUANYA', ok: (sim) => s(sim).fuelSelector === 'both' },
      { label: 'Master dan alternator', want: 'ON', ok: (sim) => s(sim).master && s(sim).alternator },
      { label: 'Campuran', want: 'Kaya', ok: (sim) => sim.controls.mixture > 0.9 },
      { label: 'Gas', want: 'Buka sedikit', ok: (sim) => sim.controls.throttle > 0.05 && sim.controls.throttle < 0.35 || sim.state.engine.running },
      { label: 'Magneto', want: 'KEDUANYA', ok: (sim) => s(sim).magnetos === 3 },
      { label: 'Starter', want: 'Tahan sampai hidup', ok: (sim) => sim.state.engine.running },
      { label: 'Tekanan oli', want: 'Hijau', ok: (sim) => sim.state.engine.oilPressure > 25 },
    ],
  },
  {
    name: 'Sebelum lepas landas', phase: ({ sim }) => sim.state.onGround && sim.derived.groundSpeedKt < 30,
    items: [
      { label: 'Avionik', want: 'ON', ok: (sim) => s(sim).avionics },
      { label: 'Flap', want: '0–10°', ok: (sim) => sim.controls.flapDetent <= 1 },
      { label: 'Trim', want: 'Lepas landas', ok: (sim) => sim.controls.trim > 0.24 && sim.controls.trim < 0.9 },
      { label: 'Campuran', want: 'Kaya', ok: (sim) => sim.controls.mixture > 0.9 },
      { label: 'Gas run-up', want: `${RUN_UP.targetRpm} RPM`, ok: (sim) => sim.state.runUp.referenceRpm > 0 || runUpResult(sim.state.runUp).matched },
      { label: 'Vakum', want: '4,5–5,5 inHg', ok: (sim) => sim.state.instruments.vacuum > 2.8 },
      { label: 'Magneto R', want: `Turun ≤${RUN_UP.maxDrop} RPM`, ok: (sim) => runUpResult(sim.state.runUp).right },
      { label: 'Magneto L', want: `Turun ≤${RUN_UP.maxDrop}, selisih ≤${RUN_UP.maxDifference}`, ok: (sim) => runUpResult(sim.state.runUp).left && runUpResult(sim.state.runUp).matched },
      { label: 'Magneto', want: 'Kembali KEDUANYA', ok: (sim) => s(sim).magnetos === 3 && runUpResult(sim.state.runUp).matched },
      { label: 'Rem parkir', want: 'Lepas', ok: (sim) => !s(sim).parkingBrake },
    ],
  },
  {
    name: 'Menanjak dan jelajah', phase: ({ sim }) => !sim.state.onGround && (sim.derived.heightFt > 1500 || sim.derived.climbFpm > 100),
    items: [
      { label: 'Flap', want: 'Naik', ok: (sim) => sim.controls.flapDetent === 0 },
      { label: 'Kecepatan', want: '75–129 knot', ok: (sim) => sim.state.instruments.airspeedKt > 72 && sim.state.instruments.airspeedKt < 129 },
      { label: 'Suhu oli', want: 'Di bawah 245 °F', ok: (sim) => sim.state.engine.oilTempF < 245 },
      { label: 'Bahan bakar', want: 'Cukup', ok: (sim) => sim.state.fuel.left + sim.state.fuel.right > 10 },
    ],
  },
  {
    name: 'Sebelum mendarat', phase: () => true,
    items: [
      { label: 'Pemilih bahan bakar', want: 'KEDUANYA', ok: (sim) => s(sim).fuelSelector === 'both' },
      { label: 'Campuran', want: 'Kaya', ok: (sim) => sim.controls.mixture > 0.9 },
      { label: 'Autopilot', want: 'OFF', ok: (sim) => !sim.state.autopilot.engaged },
      { label: 'Flap', want: '20–30°', ok: (sim) => sim.controls.flapDetent >= 2 },
      { label: 'Kecepatan', want: '60–70 knot', ok: (sim) => sim.state.instruments.airspeedKt > 57 && sim.state.instruments.airspeedKt < 73 },
    ],
  },
];
