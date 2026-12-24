/** Pencatat run-up: RPM acuan pada kedua magneto dan penurunannya saat hanya satu magneto menyala. */
import { RESTART_SECONDS } from './powerplant.ts';
import type { EngineState } from './powerplant.ts';

export const RUN_UP = { targetRpm: 1800, minRpm: 1650, maxRpm: 1950, settleSeconds: 2, maxDrop: 150, maxDifference: 50, groundingMaxRpm: 1300, stallRpm: 280, restartSeconds: RESTART_SECONDS };

export const createRunUpState = () => ({
  magnetos: 3, settled: 0,
  /** RPM terakhir pada kedua magneto di rentang run-up; 0 bila belum ada. */
  referenceRpm: 0,
  /** Penurunan RPM pada magneto kanan dan kiri; null bila belum diuji. */
  dropRight: null as number | null,
  dropLeft: null as number | null,
  /** Uji grounding: magneto OFF sebentar di langsam lalu kembali KEDUANYA, dan mesin hidup lagi. */
  groundingPending: false,
  groundingPassed: false,
});

export type RunUpState = ReturnType<typeof createRunUpState>;

export function stepRunUp(runUp: RunUpState, engine: EngineState, magnetos: number, onGround: boolean, dt: number) {
  if (magnetos !== runUp.magnetos) {
    if (magnetos === 0) runUp.groundingPending = onGround && runUp.magnetos === 3 && engine.stoppedFor < RUN_UP.restartSeconds && engine.rpm > RUN_UP.stallRpm && engine.rpm < RUN_UP.groundingMaxRpm;
    else if (magnetos !== 3) runUp.groundingPending = false;
    runUp.magnetos = magnetos; runUp.settled = 0;
  }
  if (runUp.groundingPending) {
    if (magnetos === 3 && engine.running) { runUp.groundingPassed = true; runUp.groundingPending = false; }
    else if (!engine.running && (engine.rpm <= RUN_UP.stallRpm || engine.stoppedFor >= RUN_UP.restartSeconds)) runUp.groundingPending = false;
  }
  runUp.settled += dt;
  if (!onGround || !engine.running || runUp.settled < RUN_UP.settleSeconds) return;
  if (magnetos === 3) {
    const inRange = engine.rpm >= RUN_UP.minRpm && engine.rpm <= RUN_UP.maxRpm;
    if (inRange) runUp.referenceRpm = engine.rpm;
    else if (engine.rpm > RUN_UP.maxRpm || engine.rpm < RUN_UP.minRpm - 300) runUp.referenceRpm = 0;
    return;
  }
  if (!runUp.referenceRpm || magnetos === 0) return;
  const drop = Math.round(runUp.referenceRpm - engine.rpm);
  if (magnetos === 1) runUp.dropRight = drop;
  else runUp.dropLeft = drop;
}

/** Hasil run-up: setiap magneto turun tidak lebih dari batas dan selisih keduanya kecil. */
export function runUpResult(runUp: RunUpState) {
  const { dropRight: r, dropLeft: l } = runUp;
  const isGood = (drop: number | null) => drop !== null && drop > 0 && drop <= RUN_UP.maxDrop;
  const right = isGood(r), left = isGood(l), matched = r !== null && l !== null && Math.abs(r - l) <= RUN_UP.maxDifference;
  return { right, left, matched, passed: right && left && matched };
}
