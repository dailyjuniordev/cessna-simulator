/** Dunia nyata untuk uji di Node: fetch diarahkan ke berkas lokal. */
import { readFile } from 'node:fs/promises';
import { WALET_180 } from '../src/config/aircraft.ts';
import { REALISM } from '../src/config/assists.ts';
import type { RealismLevel } from '../src/config/assists.ts';
import { SCENARIOS } from '../src/config/scenarios.ts';
import type { Scenario } from '../src/config/scenarios.ts';
import { WEATHER } from '../src/config/weather.ts';
import { LandingJudge } from '../src/game/LandingJudge.ts';
import { Navigation } from '../src/game/Navigation.ts';
import type { NavReading } from '../src/game/Navigation.ts';
import { ScenarioRunner, resolveStart } from '../src/game/ScenarioRunner.ts';
import { Simulation } from '../src/sim/Simulation.ts';
import type { SimEvent } from '../src/sim/Simulation.ts';
import { WindField } from '../src/sim/WindField.ts';
import { TerrainData } from '../src/world/TerrainData.ts';
import { World } from '../src/world/World.ts';

export const DT = 1 / 120;
let world: World | undefined;
export async function loadWorld() {
  globalThis.fetch = Object.assign(async (url: string | URL | Request) => new Response(await readFile(new URL(`../${String(url).slice(2).split('?')[0]}`, import.meta.url))), { preconnect: () => {} });
  if (world) return world;
  const terrain = await TerrainData.load();
  await terrain.loadAround(0, 0, { radius: Infinity });
  return (world = new World(terrain));
}

/** Stik miring untuk mencapai sudut miring tertentu (derajat), seperti pilot yang menggerakkan kemudi sampai sayap pas. */
export function bankStick(sim: Simulation, bankDeg: number) {
  return Math.max(-1, Math.min(1, (bankDeg / 57.3 - sim.derived.euler.roll) * 3 - sim.state.rates.x * 0.8));
}

/** Stik naik-turun untuk mencapai sudut hidung tertentu (derajat). */
export function pitchStick(sim: Simulation, pitchDeg: number) {
  return Math.max(-1, Math.min(1, (pitchDeg / 57.3 - sim.derived.euler.pitch) * 6 - sim.state.rates.y * 1.5));
}

/** Jalankan satu misi (id di SCENARIOS atau objek misi) dengan fungsi pilot sampai berhenti, kecelakaan, atau waktu habis. */
export type TestPilot = (sim: Simulation, nav: NavReading, runner: ScenarioRunner, t: number) => void;

export async function play(id: string | Scenario, realism: RealismLevel, seconds: number, pilot: TestPilot) {
  const w = await loadWorld(), scenario = typeof id === 'string' ? SCENARIOS.find((item) => item.id === id)! : id;
  const weather = typeof scenario.weather === 'string' ? WEATHER[scenario.weather] : scenario.weather;
  const sim = new Simulation({ aircraft: WALET_180, terrain: w, wind: new WindField(weather), assists: REALISM[realism], start: resolveStart(w, scenario) });
  sim.controls.throttle = scenario.start.throttle ?? 0;
  const navigation = new Navigation(w), runner = new ScenarioRunner(scenario, w), judge = new LandingJudge(w), log: SimEvent[] = [];
  navigation.setTarget(scenario.target?.airport ?? null, scenario.target?.runway);
  let lowest = Infinity;
  for (let t = 0; t < seconds; t += DT) {
    navigation.setSight(runner.step?.sight ?? null);
    navigation.update(sim);
    pilot(sim, navigation.reading, runner, t);
    sim.step(DT); judge.track(sim);
    for (const event of sim.takeEvents()) { log.push(event); if (event.type === 'touchdown') judge.touchdown(sim, event); }
    if (!sim.state.onGround && t > 200) lowest = Math.min(lowest, sim.derived.heightFt);
    const outcome = runner.update(sim, navigation.reading, DT);
    if (outcome === 'stopped' || outcome === 'finished' || sim.state.crashed) return { outcome: sim.state.crashed ?? outcome, sim, judge, runner, log, t, lowest };
  }
  return { outcome: 'waktu habis' as string, sim, judge, runner, log, t: seconds, lowest };
}
