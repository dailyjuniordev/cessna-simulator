/** Petunjuk rudder untuk mode tanpa rudder otomatis (Realistis), masing-masing muncul sekali per penerbangan. */
import type { Simulation } from '../sim/Simulation.ts';

const DEG = Math.PI / 180;
const wrap180 = (deg: number) => ((deg + 540) % 360) - 180;

/** Teks petunjuk per perangkat. Arah ditulis sesuai sisi yang perlu diinjak. */
const TEXT = {
  keyboard: {
    runway: (side: string) => `Pesawat menarik ke ${side === 'kanan' ? 'kiri' : 'kanan'}. Ketuk ${side === 'kanan' ? 'E' : 'Q'} (rudder ${side}) berulang supaya tetap lurus`,
    turn: 'Pesawat tergelincir. Saat memiringkan sayap, ketuk rudder searah: Q kiri, E kanan',
  },
  touch: {
    runway: (side: string) => `Pesawat menarik ke ${side === 'kanan' ? 'kiri' : 'kanan'}. Geser bilah Rudder sedikit ke ${side} supaya tetap lurus`,
    turn: 'Pesawat tergelincir. Saat memiringkan sayap, geser bilah Rudder searah',
  },
};

export class RudderCoach {
  readonly device: 'keyboard' | 'touch';
  runwayHeading: number | null = null;
  slipSeconds = 0;
  shown = { runway: false, turn: false };

  constructor(device: 'keyboard' | 'touch') {
    this.device = device;
    this.reset();
  }

  reset() {
    this.runwayHeading = null;
    this.slipSeconds = 0;
    this.shown = { runway: false, turn: false };
  }

  /** Periksa keadaan pesawat; kembalikan teks petunjuk bila saatnya muncul. */
  update(sim: Simulation, dt: number): string | null {
    if (sim.assists.autoRudder > 0) return null;
    const { state, controls, derived } = sim, text = TEXT[this.device];
    const isPilotYawing = Math.abs(controls.stick.yaw) > 0.05;

    if (state.onGround) {
      const isRolling = controls.throttle > 0.6 && derived.groundSpeedKt > 5;
      if (!isRolling) { this.runwayHeading = null; return null; }
      this.runwayHeading ??= state.instruments.headingDeg;
      const drift = wrap180(state.instruments.headingDeg - this.runwayHeading);
      if (!this.shown.runway && !isPilotYawing && Math.abs(drift) > 4) {
        this.shown.runway = true;
        return text.runway(drift < 0 ? 'kanan' : 'kiri');
      }
      return null;
    }

    const isSlipping = state.airborneTime > 10 && Math.abs(controls.stick.roll) > 0.3 && !isPilotYawing && Math.abs(state.beta) > 4 * DEG;
    this.slipSeconds = isSlipping ? this.slipSeconds + dt : 0;
    if (!this.shown.turn && this.slipSeconds > 0.8) {
      this.shown.turn = true;
      return text.turn;
    }
    return null;
  }
}
