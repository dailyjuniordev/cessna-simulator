/** Dunia nyata untuk uji di Node: fetch diarahkan ke berkas lokal. */
import { readFile } from 'node:fs/promises';
import { WALET_180 } from '../src/config/aircraft.js';
import { REALISM } from '../src/config/assists.js';
import { SCENARIOS } from '../src/config/scenarios.js';
import { WEATHER } from '../src/config/weather.js';
import { LandingJudge } from '../src/game/LandingJudge.js';
import { Navigation } from '../src/game/Navigation.js';
import { ScenarioRunner, resolveStart } from '../src/game/ScenarioRunner.js';
import { Simulation } from '../src/sim/Simulation.js';
import { WindField } from '../src/sim/WindField.js';
import { TerrainData } from '../src/world/TerrainData.js';
import { World } from '../src/world/World.js';

export const DT = 1 / 120;
let world;
export async function loadWorld() {
  globalThis.fetch = async (url) => new Response(await readFile(new URL(`../${String(url).slice(2)}`, import.meta.url)));
  return (world ??= new World(await TerrainData.load(() => {})));
}

/** Stik miring untuk mencapai sudut miring tertentu (derajat), seperti pilot yang menggerakkan kemudi sampai sayap pas. */
export function bankStick(sim, bankDeg) {
  return Math.max(-1, Math.min(1, (bankDeg / 57.3 - sim.derived.euler.roll) * 3 - sim.state.rates.x * 0.8));
}

/** Stik naik-turun untuk mencapai sudut hidung tertentu (derajat). */
export function pitchStick(sim, pitchDeg) {
  return Math.max(-1, Math.min(1, (pitchDeg / 57.3 - sim.derived.euler.pitch) * 6 - sim.state.rates.y * 1.5));
}

/** Jalankan satu misi (id di SCENARIOS atau objek misi) dengan fungsi pilot sampai berhenti, kecelakaan, atau waktu habis. */
export async function play(id, realism, seconds, pilot) {
  const w = await loadWorld(), scenario = typeof id === 'string' ? SCENARIOS.find((item) => item.id === id) : id;
  const weather = typeof scenario.weather === 'string' ? WEATHER[scenario.weather] : scenario.weather;
  const sim = new Simulation({ aircraft: WALET_180, terrain: w, wind: new WindField(weather), assists: REALISM[realism], start: resolveStart(w, scenario) });
  sim.controls.throttle = scenario.start.throttle ?? 0;
  const navigation = new Navigation(w), runner = new ScenarioRunner(scenario), judge = new LandingJudge(w), log = [];
  navigation.setTarget(scenario.target?.airport ?? null, scenario.target?.runway);
  let lowest = Infinity;
  for (let t = 0; t < seconds; t += DT) {
    navigation.update(sim);
    pilot(sim, navigation.reading, runner, t);
    sim.step(DT); judge.track(sim);
    for (const event of sim.takeEvents()) { log.push(event); if (event.type === 'touchdown') judge.touchdown(sim, event); }
    if (!sim.state.onGround && t > 200) lowest = Math.min(lowest, sim.derived.heightFt);
    const outcome = runner.update(sim, navigation.reading, DT);
    if (outcome === 'stopped' || outcome === 'finished' || sim.state.crashed) return { outcome: sim.state.crashed ?? outcome, sim, judge, runner, log, t, lowest };
  }
  return { outcome: 'waktu habis', sim, judge, runner, log, t: seconds, lowest };
}
