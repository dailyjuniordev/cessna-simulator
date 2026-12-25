/**
 * Checklist berurutan seperti buku manual (POH) pesawat latih, yang memeriksa dirinya sendiri dari keadaan pesawat.
 * Urutan larik adalah urutan penerbangan; `phase` menyatakan kapan checklist itu berlaku.
 */
import { PRIME, isFlooded, isMixtureForPower } from '../sim/powerplant.ts';
import { RUN_UP, runUpResult } from '../sim/runUp.ts';
import type { Simulation } from '../sim/Simulation.ts';

export interface ChecklistItem { label: string; want: string; ok: (sim: Simulation) => boolean }
export interface Checklist { name: string; phase: (sim: Simulation) => boolean; items: ChecklistItem[] }

const s = (sim: Simulation) => sim.controls.switches;
const running = (sim: Simulation) => sim.state.engine.running;
const airborne = (sim: Simulation) => !sim.state.onGround;
const rich = (sim: Simulation) => sim.controls.mixture > 0.9;
/** Di bawah ketinggian ini (kaki MSL) campuran kaya sudah benar; di atasnya dikurangi sampai RPM tertinggi. */
const LEAN_ABOVE_FT = 3000;
const leanedOrLow = (sim: Simulation) => sim.assists.autoMixture || isMixtureForPower(sim.state.engine) || (sim.derived.altitudeFt < LEAN_ABOVE_FT && rich(sim));
const angleBetween = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

const item = {
  mixtureRich: { label: 'Campuran', want: 'Kaya', ok: rich },
  fuelBoth: { label: 'Pemilih bahan bakar', want: 'KEDUANYA', ok: (sim: Simulation) => s(sim).fuelSelector === 'both' },
  flapsUp: { label: 'Flap', want: 'Naik', ok: (sim: Simulation) => sim.controls.flapDetent === 0 },
  parkingBrakeSet: { label: 'Rem parkir', want: 'Pasang', ok: (sim: Simulation) => s(sim).parkingBrake },
  qnh: { label: 'Altimeter', want: 'QNH setempat', ok: (sim: Simulation) => Math.abs(sim.state.instruments.altimeterHpa - sim.wind.weather.qnhHpa) <= 1 },
  oilPressure: { label: 'Tekanan oli', want: 'Hijau', ok: (sim: Simulation) => sim.state.engine.oilPressure > 25 },
};

export const CHECKLISTS: Checklist[] = [
  {
    name: 'Start mesin', phase: (sim) => sim.state.onGround && !running(sim) && !sim.state.landed,
    items: [
      item.parkingBrakeSet,
      { label: 'Avionik', want: 'OFF', ok: (sim) => !s(sim).avionics },
      item.fuelBoth,
      { label: 'Master dan alternator', want: 'ON', ok: (sim) => s(sim).master && s(sim).alternator },
      { label: 'Lampu navigasi', want: 'ON', ok: (sim) => s(sim).navLights },
      item.mixtureRich,
      {
        label: 'Pompa bantu', want: `ON ${PRIME.seconds}–5 detik, lalu OFF`,
        ok: (sim) => sim.assists.autoPrime || (!s(sim).fuelPump && !isFlooded(sim.state.engine, false) && (sim.state.engine.prime >= PRIME.needed || sim.state.engine.oilTempF > PRIME.warmOilF)),
      },
      { label: 'Gas', want: 'Buka sedikit', ok: (sim) => sim.controls.throttle > 0.05 && sim.controls.throttle < 0.35 },
      { label: 'Magneto', want: 'KEDUANYA', ok: (sim) => s(sim).magnetos === 3 },
      { label: 'Starter', want: 'Tahan sampai hidup', ok: running },
    ],
  },
  {
    name: 'Setelah start', phase: (sim) => sim.state.onGround && running(sim) && !sim.state.landed,
    items: [
      item.oilPressure,
      { label: 'Gas', want: '1000 RPM', ok: (sim) => sim.state.engine.rpm > 850 && sim.state.engine.rpm < 1250 },
      { label: 'Avionik', want: 'ON', ok: (sim) => s(sim).avionics },
      item.flapsUp,
      item.qnh,
      { label: 'Indikator arah', want: 'Cocok dengan kompas', ok: (sim) => angleBetween(sim.state.instruments.headingDeg, sim.state.instruments.compassDeg) <= 5 },
    ],
  },
  {
    name: 'Sebelum lepas landas', phase: (sim) => sim.state.onGround && running(sim) && !sim.state.landed,
    items: [
      item.parkingBrakeSet,
      item.fuelBoth,
      item.mixtureRich,
      { label: 'Trim', want: 'Lepas landas', ok: (sim) => sim.controls.trim > 0.24 && sim.controls.trim < 0.9 },
      { label: 'Gas run-up', want: `${RUN_UP.targetRpm} RPM`, ok: (sim) => sim.state.runUp.referenceRpm > 0 || runUpResult(sim.state.runUp).passed },
      { label: 'Vakum', want: '4,5–5,5 inHg', ok: (sim) => sim.state.instruments.vacuum > 2.8 },
      { label: 'Magneto R', want: `Turun ≤${RUN_UP.maxDrop} RPM`, ok: (sim) => runUpResult(sim.state.runUp).right },
      { label: 'Magneto L', want: `Turun ≤${RUN_UP.maxDrop}, selisih ≤${RUN_UP.maxDifference}`, ok: (sim) => runUpResult(sim.state.runUp).left && runUpResult(sim.state.runUp).matched },
      { label: 'Magneto', want: 'Kembali KEDUANYA', ok: (sim) => s(sim).magnetos === 3 && runUpResult(sim.state.runUp).passed },
      { label: 'Gas', want: 'Langsam', ok: (sim) => sim.controls.throttle < 0.2 && runUpResult(sim.state.runUp).passed },
    ],
  },
  {
    name: 'Lepas landas', phase: (sim) => sim.state.onGround && running(sim) && !sim.state.landed,
    items: [
      { label: 'Flap', want: '0–10°', ok: (sim) => sim.controls.flapDetent <= 1 },
      { label: 'Lampu landing', want: 'ON', ok: (sim) => s(sim).landingLight },
      { label: 'Rem parkir', want: 'Lepas', ok: (sim) => !s(sim).parkingBrake },
      item.mixtureRich,
      { label: 'Gas', want: 'Penuh', ok: (sim) => sim.controls.throttle > 0.95 },
      { label: 'Angkat hidung', want: '55 KIAS', ok: (sim) => sim.state.instruments.airspeedKt >= 50 || airborne(sim) },
    ],
  },
  {
    name: 'Menanjak', phase: (sim) => airborne(sim) && sim.derived.climbFpm > 200,
    items: [
      { label: 'Kecepatan', want: '70–85 KIAS', ok: (sim) => sim.state.instruments.airspeedKt >= 68 && sim.state.instruments.airspeedKt <= 87 },
      item.flapsUp,
      { label: 'Gas', want: 'Penuh', ok: (sim) => sim.controls.throttle > 0.95 },
      { label: 'Campuran', want: 'Kaya, atau RPM tertinggi di atas 3.000 kaki', ok: (sim) => rich(sim) || leanedOrLow(sim) },
      { label: 'Suhu oli', want: 'Di bawah 245 °F', ok: (sim) => sim.state.engine.oilTempF < 245 },
    ],
  },
  {
    name: 'Jelajah', phase: (sim) => airborne(sim) && sim.derived.heightFt > 1000 && Math.abs(sim.derived.climbFpm) < 300,
    items: [
      { label: 'Gas', want: '2100–2500 RPM', ok: (sim) => sim.state.engine.rpm >= 2100 && sim.state.engine.rpm <= 2500 },
      { label: 'Campuran', want: 'Kurangi sampai RPM tertinggi', ok: leanedOrLow },
      { label: 'Kecepatan', want: 'Di bawah 129 KIAS', ok: (sim) => sim.state.instruments.airspeedKt < 129 },
      { label: 'Suhu oli', want: 'Di bawah 245 °F', ok: (sim) => sim.state.engine.oilTempF < 245 },
      item.fuelBoth,
      { label: 'Bahan bakar', want: 'Cukup', ok: (sim) => sim.state.fuel.left + sim.state.fuel.right > 10 },
    ],
  },
  {
    name: 'Turun', phase: (sim) => airborne(sim) && sim.derived.climbFpm < -300 && sim.derived.heightFt > 1500,
    items: [
      item.qnh,
      item.fuelBoth,
      item.mixtureRich,
      { label: 'Kecepatan', want: 'Di bawah 129 KIAS', ok: (sim) => sim.state.instruments.airspeedKt < 129 },
    ],
  },
  {
    name: 'Sebelum mendarat', phase: (sim) => airborne(sim) && sim.derived.heightFt < 1500 && sim.derived.climbFpm < -150,
    items: [
      item.fuelBoth,
      item.mixtureRich,
      { label: 'Lampu landing', want: 'ON', ok: (sim) => s(sim).landingLight },
      { label: 'Autopilot', want: 'OFF', ok: (sim) => !sim.state.autopilot.engaged },
      { label: 'Flap', want: '20–30°', ok: (sim) => sim.controls.flapDetent >= 2 },
      { label: 'Kecepatan', want: '60–70 KIAS', ok: (sim) => sim.state.instruments.airspeedKt > 57 && sim.state.instruments.airspeedKt < 73 },
    ],
  },
  {
    name: 'Setelah mendarat', phase: (sim) => sim.state.onGround && sim.state.landed,
    items: [
      item.flapsUp,
      { label: 'Lampu landing', want: 'OFF', ok: (sim) => !s(sim).landingLight },
      { label: 'Pemanas pitot', want: 'OFF', ok: (sim) => !s(sim).pitotHeat },
    ],
  },
  {
    name: 'Mematikan mesin', phase: (sim) => sim.state.onGround && sim.state.landed && sim.derived.groundSpeedKt < 1,
    items: [
      item.parkingBrakeSet,
      { label: 'Gas', want: 'Langsam', ok: (sim) => sim.controls.throttle < 0.15 },
      { label: 'Avionik', want: 'OFF', ok: (sim) => !s(sim).avionics },
      { label: 'Lampu', want: 'OFF', ok: (sim) => !s(sim).navLights && !s(sim).landingLight },
      { label: 'Uji grounding magneto', want: 'OFF sebentar, lalu KEDUANYA', ok: (sim) => sim.state.runUp.groundingPassed },
      { label: 'Campuran', want: 'Idle cut-off', ok: (sim) => sim.controls.mixture < 0.05 },
      { label: 'Magneto', want: 'OFF', ok: (sim) => s(sim).magnetos === 0 },
      { label: 'Master', want: 'OFF', ok: (sim) => !s(sim).master },
    ],
  },
];
