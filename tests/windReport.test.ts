import assert from 'node:assert/strict';
import test from 'node:test';
import { WindField } from '../src/sim/WindField.ts';
import { windReport, windText } from '../src/sim/windReport.ts';
import type { Simulation } from '../src/sim/Simulation.ts';

/** Pesawat tiruan: hanya medan angin dan tinggi di atas tanah (10 m, tempat angin permukaan diukur). */
const fakeSim = (windFromDeg: number, windKt: number, gustKt = 0, heightFt = 32.8) =>
  ({ wind: new WindField({ windFromDeg, windKt, gustKt, turbulence: 0, thermals: 0, qnhHpa: 1013, tempOffsetC: 0 }), derived: { heightFt } }) as unknown as Simulation;

test('Laporan angin: arah datang dan kecepatan sesuai cuaca', () => {
  const report = windReport(fakeSim(230, 10));
  assert.ok(Math.abs(report.fromDeg - 230) < 1, `arah ${report.fromDeg}`);
  assert.ok(Math.abs(report.kt - 10) < 0.3, `kecepatan ${report.kt}`);
  assert.equal(windText(report), '230°/10');
  assert.equal(windText(windReport(fakeSim(230, 10, 5))), '230°/10 G15');
  assert.equal(windText(windReport(fakeSim(0, 0))), 'Tenang');
});

test('Laporan angin: komponen haluan dan samping terhadap landasan', () => {
  const head = windReport(fakeSim(240, 10), 240);
  assert.ok(head.headKt > 9.5 && head.crossKt < 0.5 && head.crossSide === '');
  const fromRight = windReport(fakeSim(330, 10), 240);
  assert.ok(Math.abs(fromRight.headKt) < 0.5 && fromRight.crossKt > 9.5 && fromRight.crossSide === 'kanan');
  const tailLeft = windReport(fakeSim(90, 10), 240);
  assert.ok(tailLeft.headKt < -8 && tailLeft.crossSide === 'kiri');
});

test('Laporan angin: komponen landasan memakai angin permukaan, bukan angin di ketinggian pesawat', () => {
  const high = fakeSim(330, 10, 0, 2000);
  assert.ok(windReport(high).kt > 13, 'angin di ketinggian lebih kencang');
  assert.ok(Math.abs(windReport(high, 240).crossKt - 10) < 1.5, 'angin samping landasan tetap angin permukaan');
});
