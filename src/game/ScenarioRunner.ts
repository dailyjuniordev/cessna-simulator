/** Menyiapkan titik mulai, menjalankan langkah panduan, dan memicu kegagalan sistem. */
import { DEG, FT, NM } from '../core/units.ts';
import type { Scenario } from '../config/scenarios.ts';
import type { Simulation, StartState } from '../sim/Simulation.ts';
import { AIRPORT_LAYOUT } from '../world/World.ts';
import type { World } from '../world/World.ts';
import type { NavReading } from './Navigation.ts';

/** Jarak apron dari tepi taxiway (m), tempat pesawat diparkir. */
const APRON_PARK = 60;

/** Trim lepas landas: tanpa dipegang, pesawat menanjak di sekitar 75–80 knot. */
const TAKEOFF_TRIM = 0.6;

/** Terjemahkan titik mulai misi menjadi StartState simulasi. */
export function resolveStart(world: World, scenario: Scenario): StartState {
  const { start } = scenario, { end } = world.runwayEnd(start.airport, start.runway);
  const airport = world.airport(start.airport), cos = Math.cos(end.headingDeg * DEG), sin = Math.sin(end.headingDeg * DEG);
  const offset = (along: number, right: number) => ({ x: end.x + cos * along - sin * right, y: end.y + sin * along + cos * right });
  const common = { headingDeg: end.headingDeg, fuelGallons: scenario.fuel, payloadKg: { front: 77 + (scenario.passengers > 0 ? 70 : 0), rear: Math.max(scenario.passengers - 1, 0) * 70 } };
  if (start.place === 'final') {
    const distance = (start.distanceNm ?? 5) * NM;
    return { ...common, position: offset(-distance, 0), altitudeM: airport.elevation + Math.tan(3 * DEG) * (distance + 300), speedKt: start.speedKt ?? 90, trim: 0.44 };
  }
  if (start.place === 'air') {
    const { along, right } = start.offsetNm ?? { along: -1, right: 0 };
    return { ...common, position: start.at ? world.terrain.toLocal(start.at.lat, start.at.lon) : offset(along * NM, right * NM), headingDeg: start.headingDeg ?? end.headingDeg, altitudeM: start.altitudeFt ? start.altitudeFt * FT : airport.elevation + 3000 * FT, speedKt: start.speedKt ?? 100, trim: 0.16 };
  }
  if (start.place === 'apron') {
    const main = airport.runways[0].low, side = airport.apronSide, mainCos = Math.cos(main.headingDeg * DEG), mainSin = Math.sin(main.headingDeg * DEG);
    const along = airport.runways[0].length * AIRPORT_LAYOUT.apronAt, right = side * (AIRPORT_LAYOUT.taxiwayOffset + APRON_PARK);
    const position = { x: main.x + mainCos * along - mainSin * right, y: main.y + mainSin * along + mainCos * right };
    return { ...common, position, headingDeg: main.headingDeg - side * 90, engineRunning: false, trim: TAKEOFF_TRIM };
  }
  return { ...common, position: offset(18, 0), engineRunning: start.place !== 'cold', trim: TAKEOFF_TRIM };
}

export class ScenarioRunner {
  readonly scenario: Scenario;
  index = 0;
  elapsed = 0;
  isFinished = false;
  private held = 0;
  private stopped = 0;

  private world: World | null;

  /** `world` mengisi `ground` di konteks langkah: posisi relatif terhadap landasan mulai. */
  constructor(scenario: Scenario, world: World | null = null) { this.scenario = scenario; this.world = world; }

  #ground(sim: Simulation) {
    if (!this.world) return null;
    const { start } = this.scenario, { runway, end } = this.world.runwayEnd(start.airport, start.runway);
    return { ...this.world.runwayPosition(end, sim.state.position.x, sim.state.position.y), length: runway.length };
  }

  #sightNm(sim: Simulation) {
    if (!this.world || !this.step?.sight) return Infinity;
    const mark = this.world.landmark(this.step.sight);
    return Math.hypot(mark.x - sim.state.position.x, mark.y - sim.state.position.y) / NM;
  }

  /** Penjelasan langkah wajib yang belum dikerjakan, atau null. */
  get missed() { return this.scenario.steps.slice(this.index).find((step) => step.required)?.required ?? null; }

  get step() { return this.scenario.steps[this.index] ?? null; }

  update(sim: Simulation, nav: NavReading, dt: number): 'step' | 'finished' | 'stopped' | null {
    this.elapsed += dt;
    const { failure, steps } = this.scenario;
    if (failure && this.elapsed > failure.afterSeconds) sim.failures[failure.system] = true;

    // Berhenti total setelah mendarat menutup penerbangan.
    const hasLanded = sim.state.onGround && sim.state.landed && sim.derived.groundSpeedKt < 2;
    this.stopped = hasLanded ? this.stopped + dt : 0;
    if (this.stopped > 1.6) { this.stopped = -1e9; return 'stopped'; }

    const current = this.step;
    if (!current) return null;
    const context = { sim, inst: sim.state.instruments, derived: sim.derived, nav, elapsed: this.elapsed, ground: this.#ground(sim), sightNm: this.#sightNm(sim) };
    this.held = current.done(context) ? this.held + dt : 0;
    if (this.held < (current.hold ?? 0.2)) return null;
    this.index++; this.held = 0;
    if (this.index < steps.length) return 'step';
    if (this.isFinished) return null;
    this.isFinished = true;
    return this.scenario.finish ? 'finished' : null;
  }
}
