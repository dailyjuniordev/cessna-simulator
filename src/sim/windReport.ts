/** Angin untuk ditampilkan: arah datang dan kecepatan rata-rata di ketinggian pesawat, serta komponennya terhadap landasan. */
import { DEG, FT, KT } from '../core/units.ts';
import type { Simulation } from './Simulation.ts';

const wrap360 = (deg: number) => ((deg % 360) + 360) % 360;

export interface WindReport { fromDeg: number; kt: number; gustKt: number; headKt: number; crossKt: number; crossSide: 'kiri' | 'kanan' | '' }

/**
 * @param runwayHeadingDeg arah landasan; bila ada, ikut dihitung angin haluan dan samping.
 *   Komponen landasan memakai angin permukaan (10 m), seperti yang dilaporkan menara.
 */
export function windReport(sim: Simulation, runwayHeadingDeg: number | null = null): WindReport {
  const mean = sim.wind.meanAt(runwayHeadingDeg === null ? Math.max(sim.derived.heightFt * FT, 1) : 10);
  const kt = Math.hypot(mean.x, mean.y) / KT;
  const fromDeg = kt < 0.5 ? 0 : wrap360(Math.atan2(-mean.y, -mean.x) / DEG);
  const { gustKt = 0 } = sim.wind.weather;
  const report: WindReport = { fromDeg, kt, gustKt: kt >= 0.5 ? gustKt : 0, headKt: 0, crossKt: 0, crossSide: '' };
  if (runwayHeadingDeg !== null && kt >= 0.5) {
    const angle = (fromDeg - runwayHeadingDeg) * DEG;
    report.headKt = kt * Math.cos(angle);
    const cross = kt * Math.sin(angle);
    report.crossKt = Math.abs(cross);
    report.crossSide = report.crossKt < 0.5 ? '' : cross > 0 ? 'kanan' : 'kiri';
  }
  return report;
}

/** Teks gaya laporan cuaca, misalnya "230°/8" atau "230°/8 G13"; "Tenang" bila hampir tanpa angin. */
export function windText({ fromDeg, kt, gustKt }: Pick<WindReport, 'fromDeg' | 'kt' | 'gustKt'>) {
  if (kt < 0.5) return 'Tenang';
  const direction = String(Math.round(fromDeg / 10) * 10 || 360).padStart(3, '0');
  return `${direction}°/${Math.round(kt)}${gustKt > 0 ? ` G${Math.round(kt + gustKt)}` : ''}`;
}
