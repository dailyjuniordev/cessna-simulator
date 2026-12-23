/** Teks HUD yang dihitung dari keadaan pesawat: angin, label peringatan, dan checklist. Tanpa DOM. */
import { CHECKLISTS } from '../config/checklists.ts';
import type { Simulation } from '../sim/Simulation.ts';
import { windReport, windText } from '../sim/windReport.ts';
import type { NavReading } from './Navigation.ts';

export type ChipLevel = '' | 'warn' | 'caution' | 'active' | 'nav';
export interface Chip { label: string; level: ChipLevel }

export interface WindDisplay {
  text: string;
  label: 'Angin' | 'Hembus';
  /** Di layar HP teks "G.." tidak muat, jadi hembusan ditandai lewat label dan warna. */
  isGusty: boolean;
  ariaLabel: string;
  isCalm: boolean;
  /** Arah panah: ke mana angin bertiup, relatif terhadap hidung pesawat (derajat). */
  towardDeg: number;
}

export interface ChecklistView { name: string; items: Array<{ label: string; want: string; ok: boolean }> }

/** Layar HP (sempit atau pendek) memakai teks ringkas supaya baris angka di atas tetap muat. */
export const isCompactScreen = () => innerWidth <= 520 || (document.body.classList.contains('touch') && innerHeight <= 600);

/** Angin di HUD. Layar ringkas cukup menampilkan kecepatan. */
export function windDisplay(sim: Simulation, isCompact: boolean): WindDisplay {
  const wind = windReport(sim), isCalm = wind.kt < 0.5, isGusty = isCompact && wind.gustKt > 0;
  return {
    text: isCalm ? (isCompact ? '0' : 'Tenang') : isCompact ? String(Math.round(wind.kt)) : windText(wind),
    label: isGusty ? 'Hembus' : 'Angin',
    isGusty,
    ariaLabel: isCalm ? 'Angin tenang' : `Angin ${windText(wind)}${wind.gustKt > 0 ? ', berhembus' : ''}`,
    isCalm,
    towardDeg: Math.round(wind.fromDeg + 180 - sim.state.instruments.headingDeg),
  };
}

/** Label peringatan dan status di bawah angka utama, urut dari yang paling penting. */
export function flightChips(sim: Simulation, nav: NavReading, timeScale: number, isCompact: boolean): Chip[] {
  const { state, controls } = sim, { engine, electrical, fuel, autopilot, instruments } = state;
  const list: Chip[] = [];
  const add = (label: string, level: ChipLevel = '') => list.push({ label, level });
  if (instruments.isStallWarning && !state.onGround) add('STALL', 'warn');
  if (!engine.running) add('Mesin mati', 'warn');
  else if (engine.oilPressure < 20) add('Tekanan oli', 'warn');
  if (electrical.hasPower && electrical.volts < 24.5) add('Volt rendah', 'caution');
  if (Math.min(fuel.left, fuel.right) < 5) add('Bahan bakar tipis', 'caution');
  if (instruments.vacuum < 3 && engine.running && engine.rpm > 900) add('Vakum', 'caution');
  if (instruments.airspeedKt > 163) add('Terlalu cepat', 'warn');
  if (controls.flapDetent > 0 && instruments.airspeedKt > (controls.flapDetent === 1 ? 110 : 85) + 3) add('Flap: kurangi kecepatan', 'caution');
  if (controls.switches.parkingBrake) add('Rem parkir', !state.onGround || controls.throttle > 0.3 ? 'warn' : '');
  if (controls.flapDetent) add(`Flap ${controls.flapDetent * 10}°`);
  if (autopilot.engaged) add(`AP ${autopilot.lateral} ${autopilot.vertical}`, 'active');
  if (nav.name) add(`${nav.name}: ${nav.distanceNm.toFixed(1)} NM${nav.minutes && nav.minutes < 200 ? `, ${Math.ceil(nav.minutes)} mnt` : ''}`, 'nav');
  if (nav.name && nav.distanceNm < 8) {
    const wind = windReport(sim, nav.courseDeg), limit = sim.aircraft.limits.crosswindKt;
    if (wind.kt >= 0.5) {
      const along = wind.headKt >= -0.5 ? `haluan ${Math.round(Math.max(wind.headKt, 0))}` : `buritan ${Math.round(-wind.headKt)}`;
      const across = wind.crossSide ? ` · samping ${wind.crossSide} ${Math.round(wind.crossKt)}` : '';
      const level = wind.crossKt > limit || wind.headKt < -5 ? 'warn' : wind.crossKt > limit * 0.66 || wind.headKt < -0.5 ? 'caution' : '';
      add(`${isCompact ? 'Landasan' : 'Angin landasan'}: ${along}${across} kt${wind.crossKt > limit ? ` (batas ${limit})` : ''}`, level);
    }
  }
  if (timeScale > 1) add(`Waktu ${timeScale}×`, 'active');
  return list;
}

/** Checklist untuk fase terbang sekarang, dengan butir yang sudah beres ditandai. */
export function checklistView(sim: Simulation): ChecklistView {
  const list = CHECKLISTS.find((item) => item.phase({ sim })) ?? CHECKLISTS[0];
  return { name: list.name, items: list.items.map((item) => ({ label: item.label, want: item.want, ok: item.ok(sim) })) };
}
