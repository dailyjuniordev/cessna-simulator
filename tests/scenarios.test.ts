/** Memastikan tiap misi bisa diselesaikan oleh pilot otomatis sederhana di medan yang sebenarnya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { clamp, wrap180 } from '../src/core/math.ts';
import { engageAutopilot } from '../src/sim/autopilot.ts';
import { alignHeading } from '../src/sim/instruments.ts';
import { dailyChallenge } from '../src/game/daily.ts';
import { SCENARIOS } from '../src/config/scenarios.ts';
import { LandingCoach } from '../src/game/LandingCoach.ts';
import { resolveStart } from '../src/game/ScenarioRunner.ts';
import { DT, bankStick, loadWorld, pitchStick, play } from './helpers.ts';
import type { NavReading } from '../src/game/Navigation.ts';
import type { Simulation } from '../src/sim/Simulation.ts';

/** Ingatan pilot uji antar langkah. */
interface Memory { gas?: number; last?: number; isFlaring?: boolean; pitchGoal?: number; isFinal?: boolean; isCaptured?: boolean }

/** Pendekatan dan pendaratan memakai localizer dan glideslope. */
function land(sim: Simulation, nav: NavReading, { flaps = 3, speed = 65, memory, isLevelUntilCapture = false }: { flaps?: number; speed?: number; memory: Memory; isLevelUntilCapture?: boolean }) {
  const { controls: c, derived: d, state: s } = sim, { stick } = c, inst = s.instruments;
  const before = nav.distanceNm * 1852, right = -Math.tan((nav.localizer ?? 0) * 2.5 / 57.3) * (before + 2800);
  if (s.onGround) { c.throttle = 0; stick.roll = 0; stick.pitch = 0.1; c.brakeLeft = c.brakeRight = 0.6; stick.yaw = clamp(wrap180(nav.courseDeg - inst.headingDeg - right * 0.4) * 0.05, -0.4, 0.4); return; }
  c.flapDetent = d.heightFt < 1000 ? flaps : 1;
  const goal = d.heightFt < 1000 ? speed : 75;
  memory.gas = clamp((memory.gas ?? c.throttle) + ((goal - inst.airspeedKt) * 0.004 - (memory.last ? (inst.airspeedKt - memory.last) * 0.9 : 0)) * 0.05, 0, 1);
  memory.last = inst.airspeedKt;
  if (d.heightFt < 24) memory.isFlaring = true;
  c.throttle = memory.isFlaring ? 0 : memory.gas;
  const track = nav.courseDeg + clamp(-right * 0.12, -25, 25), bank = clamp(wrap180(track - d.trackDeg) * 1.6, -20, 20);
  stick.roll = bankStick(sim, bank);
  if (memory.isFlaring) stick.pitch = clamp(((d.heightFt < 9 ? 6 : 2.5) / 57.3 - d.euler.pitch) * 9, -1, 1);
  else {
    if (nav.glideslope !== null && nav.glideslope < 0.25) memory.isCaptured = true;
    const climbGoal = isLevelUntilCapture && !memory.isCaptured ? 0 : -(d.groundSpeedKt * 101.3 * Math.tan((3 - (nav.glideslope ?? 0) * 1.6) / 57.3));
    // Sudut hidung yang dituju digeser pelan menurut selisih laju turun, lalu dikejar dengan stik.
    memory.pitchGoal = clamp((memory.pitchGoal ?? d.euler.pitch * 57.3) + (climbGoal - d.climbFpm) * 0.0016 * 11 * DT, -10, 12);
    stick.pitch = pitchStick(sim, memory.pitchGoal);
  }
}
const report = ({ outcome, judge, t, log }: Awaited<ReturnType<typeof play>>) => { const r = judge.result(); console.log(`  ${outcome}, ${t.toFixed(0)} dtk, nilai ${r?.total} (${r?.verdict}), ${r?.rows.map((x) => `${x.value}=${x.points}`).join('; ')}`, log.filter((e) => e.type !== 'liftoff').length); return r; };

test('Terbang perdana selesai mengikuti panduan', async () => {
  const run = await play('perdana', 'santai', 400, (sim, nav, runner) => {
    const { controls: c, state: s } = sim, inst = s.instruments, at = runner.index;
    c.switches.parkingBrake = false; c.throttle = at < 5 ? 1 : 0.62;
    if (s.onGround) { c.stick.pitch = inst.airspeedKt > 55 ? 0.5 : 0; return; }
    const climb = at < 5 ? clamp((inst.airspeedKt - 78) * 0.04, -0.5, 0.5) : Math.abs(inst.verticalSpeedFpm) < 200 ? 0 : clamp(-sim.derived.climbFpm * 0.0005, -0.3, 0.3);
    c.stick.pitch = sim.derived.heightFt < 200 ? clamp((7 / 57 - sim.derived.euler.pitch) * 8, -0.5, 0.6) : climb; c.stick.roll = at === 4 ? clamp(wrap180(150 - inst.headingDeg) * 0.02, -0.7, 0.7) : 0;
  });
  console.log(`  ${run.outcome}, ${run.t.toFixed(0)} dtk, langkah ${run.runner.index}, ${run.sim.derived.altitudeFt.toFixed(0)} kaki, ${run.sim.state.engine.rpm.toFixed(0)} RPM`);
  assert.equal(run.outcome, 'finished');
});
for (const [id, options] of ([['mendarat', {}], ['angin-samping', { flaps: 2, speed: 68 }]] as const)) {
  test(`Misi ${id} bisa mendarat di landasan`, async () => {
    const memory: Memory = {}, coach = new LandingCoach('keyboard'), tips: string[] = [];
    const result = report(await play(id, 'santai', 400, (sim, nav) => {
      land(sim, nav, { ...options, memory });
      const tip = coach.update(sim, nav, DT);
      if (tip) tips.push(tip);
    }));
    console.log(`  petunjuk: ${tips.join(' | ')}`);
    assert.ok(result && result.total >= 50 && !/luar/.test(result.verdict));
    assert.ok(tips.filter((tip) => /^Terlalu|^Landasan/.test(tip)).length <= 1, 'pendaratan rapi hampir tidak dikoreksi');
    assert.equal(tips.filter((tip) => /ratakan/.test(tip)).length, 1);
  });
}
test('ILS dalam awan: jarum saja cukup untuk mendarat', async () => {
  const memory: Memory = {}, run = await play('ils', 'santai', 600, (sim, nav) => land(sim, nav, { memory, isLevelUntilCapture: true }));
  const result = report(run);
  console.log(`  langkah ${run.runner.index}/${run.runner.scenario.steps.length}, titik terendah ${run.lowest.toFixed(0)} kaki`);
  assert.equal(run.runner.isFinished, true);
  assert.ok(result && result.isOnRunway && result.total >= 50);
});
test('Tantangan harian bisa didaratkan di berbagai bandara dan cuaca', async () => {
  const world = await loadWorld(), seen = new Set<string>();
  for (let day = 0; seen.size < 5 && day < 40; day++) {
    const challenge = dailyChallenge(new Date(2026, 11, 22 + day), world);
    if (seen.has(challenge.start.airport)) continue;
    seen.add(challenge.start.airport);
    const memory: Memory = {}, result = report(await play(challenge, 'santai', 400, (sim, nav) => land(sim, nav, { flaps: challenge.weather.windKt > 10 ? 2 : 3, speed: challenge.weather.windKt > 10 ? 68 : 65, memory })));
    console.log(`  ${challenge.date}: ${challenge.conditions.join(' · ')}`);
    assert.ok(result && result.isOnRunway && result.code === challenge.target.airport, `${challenge.date} gagal mendarat di ${challenge.target.airport}`);
  }
  assert.equal(seen.size, 5);
});
test('Setiap bandara bisa didarati', async () => {
  const world = await loadWorld(), free = SCENARIOS.find((scenario) => scenario.id === 'mendarat')!;
  for (const { code, runways: [{ low }] } of world.airports) {
    const memory: Memory = {}, start = { ...free.start, airport: code, runway: low.id }, target = { airport: code, runway: low.id };
    const result = report(await play({ ...free, start, target }, 'santai', 400, (sim, nav) => land(sim, nav, { memory })));
    assert.ok(result?.isOnRunway && result.code === code, `gagal mendarat di ${code} ${low.id}`);
  }
});
test('Mesin mati: landasan masih terjangkau dengan melayang', async () => {
  const memory: Memory = {}, run = await play('mesin-mati', 'santai', 500, (sim, nav) => {
    const { controls: c, derived: d, state: s } = sim, inst = s.instruments;
    if (s.onGround) { c.brakeLeft = c.brakeRight = 0.6; c.stick.pitch = 0; c.stick.roll = 0; return; }
    // Posisi relatif terhadap ambang landasan, lalu berputar di titik 0,5 NM sebelum ambang sampai cukup rendah.
    const off = wrap180(nav.bearingDeg - nav.courseDeg) / 57.3, before = nav.distanceNm * Math.cos(off), right = -nav.distanceNm * Math.sin(off);
    if (d.heightFt < 1050 && Math.abs(wrap180(d.trackDeg - nav.courseDeg)) < 80) memory.isFinal = true;
    const keyDistance = Math.hypot(before - 0.5, right), toKey = nav.courseDeg + Math.atan2(-right, before - 0.5) * 57.3;
    const track = memory.isFinal ? nav.courseDeg + clamp(-right * 220, -40, 40) : toKey;
    c.stick.roll = bankStick(sim, !memory.isFinal && keyDistance < 0.45 ? -24 : clamp(wrap180(track - d.trackDeg) * 1.2, -30, 30));
    if (memory.isFinal && d.heightFt / 6076 / Math.max(before + 0.12, 0.05) > 0.13) c.flapDetent = 3;
    const goal = c.flapDetent ? 64 : 69;
    if (d.heightFt < 45) c.stick.pitch = clamp(((d.heightFt < 9 ? 6 : 1.5) / 57.3 - d.euler.pitch) * 9, -1, 1);
    else c.stick.pitch = clamp((inst.airspeedKt - goal) * 0.03 - (inst.airspeedKt - (memory.last ?? inst.airspeedKt)) * -8 , -0.8, 0.8);
    memory.last = inst.airspeedKt;
  });
  const result = report(run);
  assert.equal(run.outcome, 'stopped');
  assert.ok(result && !/luar/.test(result.verdict));
});
test('Halim ke Bandung: autopilot NAV aman dari gunung dan sampai', async () => {
  const run = await play('lintas', 'standar', 3000, (sim, nav, runner, t) => {
    const { controls: c, state: s, derived: d } = sim, inst = s.instruments, ap = s.autopilot;
    c.switches.parkingBrake = false;
    if (nav.distanceNm < 4) { s.crashed = 'sampai'; return; }
    if (s.onGround) { c.throttle = 1; c.stick.pitch = inst.airspeedKt > 55 ? 0.35 : 0; return; }
    if (d.heightFt < 600 && !ap.engaged) { c.stick.pitch = clamp((8 / 57 - d.euler.pitch) * 3 + 0.1, -1, 1); c.stick.roll = clamp(-d.euler.roll * 2, -1, 1); return; }
    if (!ap.engaged) { ap.lateral = 'NAV'; ap.vertical = 'VS'; ap.targetFpm = 450; ap.targetAltitudeFt = 7500; engageAutopilot(ap, inst, 0.1); }
    c.stick.pitch = c.stick.roll = 0;
    if (nav.distanceNm < 14 && ap.targetAltitudeFt === 7500) { ap.targetAltitudeFt = 4500; ap.vertical = 'VS'; ap.targetFpm = -600; }
    c.throttle = ap.targetAltitudeFt === 4500 ? 0.45 : ap.vertical === 'VS' ? 1 : 0.8;
  });
  console.log(`  ${run.outcome} dalam ${(run.t / 60).toFixed(0)} menit, jarak terendah ke tanah ${run.lowest.toFixed(0)} kaki, langkah ${run.runner.index}`);
  assert.equal(run.outcome, 'sampai');
  assert.ok(run.lowest > 700);
});

test('Dari apron ke udara: start, taxi, run-up, dan lepas landas dalam mode Realistis', async () => {
  const w = await loadWorld(), { runway, end } = w.runwayEnd('WIHH', '24'), L = runway.length;
  const route = [{ along: 0.55 * L, right: -190 }, { along: 0.4 * L, right: -190 }, { along: 0.4 * L, right: -62 }];
  const memory = { leg: 0, runUpAt: 0 };
  const run = await play('apron', 'realistis', 900, (sim, _nav, runner, t) => {
    const c = sim.controls, sw = c.switches, s = sim.state, inst = s.instruments, at = runner.index;
    const here = w.runwayPosition(end, s.position.x, s.position.y);
    const steerTo = (along: number, right: number) => {
      const goal = end.headingDeg + Math.atan2(right - here.right, along - here.along) * 57.3;
      c.stick.yaw = clamp(wrap180(goal - inst.headingDeg) * 0.06, -1, 1);
    };
    const taxi = (knots: number) => {
      const gs = sim.derived.groundSpeedKt;
      c.throttle = clamp((knots - gs) * 0.04 + 0.12, 0, 0.45);
      c.brakeLeft = c.brakeRight = gs > knots + 3 ? 0.6 : 0;
    };
    if (at === 0) Object.assign(sw, { master: true, alternator: true });
    if (at === 1) { c.mixture = 1; sw.fuelPump = s.engine.prime < 3.2; }
    if (at === 2) { sw.magnetos = 3; c.throttle = 0.12; sw.starter = !s.engine.running; }
    if (at === 3) Object.assign(sw, { starter: false, avionics: true, navLights: true });
    if (at === 4) alignHeading(inst);
    if (at >= 5 && at <= 7) {
      sw.parkingBrake = false;
      const point = route[memory.leg];
      if (Math.hypot(point.along - here.along, point.right - here.right) < 14 && memory.leg < route.length - 1) memory.leg++;
      const isLast = memory.leg === route.length - 1, left = Math.hypot(point.along - here.along, point.right - here.right);
      steerTo(point.along, point.right);
      if (isLast && left < 8) { c.throttle = 0; c.brakeLeft = c.brakeRight = 1; if (sim.derived.groundSpeedKt < 0.5) sw.parkingBrake = true; }
      else taxi(isLast ? 6 : 12);
    }
    if (at === 8) {
      c.stick.yaw = 0; c.brakeLeft = c.brakeRight = 0;
      memory.runUpAt ||= t;
      const since = t - memory.runUpAt;
      if (since < 12) c.throttle = clamp(c.throttle + (1800 - s.engine.rpm) * 0.00002, 0, 1);
      sw.magnetos = since < 12 ? 3 : since < 16 ? 1 : since < 20 ? 3 : since < 24 ? 2 : 3;
    }
    if (at === 9) { sw.magnetos = 3; c.throttle = 0; }
    if (at === 10) {
      Object.assign(sw, { landingLight: true, parkingBrake: false });
      const isLined = Math.abs(here.right) < 6;
      steerTo(here.along + (isLined ? 120 : 25), 0);
      taxi(5);
    }
    if (at >= 11) {
      c.brakeLeft = c.brakeRight = 0; c.throttle = 1;
      if (s.onGround) { steerTo(here.along + 150, 0); c.stick.pitch = inst.airspeedKt > 55 ? 0.5 : 0; return; }
      c.stick.yaw = 0; c.stick.roll = bankStick(sim, 0);
      c.stick.pitch = pitchStick(sim, 6);
    }
  });
  const last = w.runwayPosition(end, run.sim.state.position.x, run.sim.state.position.y);
  console.log(`  ${run.outcome}, ${run.t.toFixed(0)} dtk, langkah ${run.runner.index}/${run.runner.scenario.steps.length}, run-up R ${run.sim.state.runUp.dropRight} L ${run.sim.state.runUp.dropLeft}, posisi ${last.along.toFixed(0)}/${last.right.toFixed(0)} arah ${run.sim.state.instruments.headingDeg.toFixed(0)} ${run.sim.state.crashed ?? ''}`);
  assert.equal(run.outcome, 'finished');
});

test('Mulai di apron: tiap bandara menaruh pesawat di aspal dengan mesin mati', async () => {
  const w = await loadWorld(), apron = SCENARIOS.find((item) => item.id === 'apron')!;
  for (const airport of w.airports) {
    const start = resolveStart(w, { ...apron, start: { place: 'apron', airport: airport.code, runway: airport.runways[0].low.id } });
    assert.equal(w.sample(start.position.x, start.position.y).surface, 'asphalt', airport.code);
    assert.equal(start.engineRunning, false);
  }
});

/** Titik rute pilot uji: posisi, ketinggian (kaki), kecepatan, dan laju turun paling besar. */
interface Waypoint { x: number; y: number; altitudeFt: number; knots: number; sinkFpm?: number }

/** Terbang ke tiap titik berurutan. Mengembalikan true selama masih ada titik yang dituju. */
function followRoute(sim: Simulation, route: Waypoint[], memory: Memory) {
  const { controls: c, derived: d, state: s } = sim, point = route[0];
  if (!point) return false;
  const north = point.x - s.position.x, east = point.y - s.position.y;
  if (Math.hypot(north, east) < 900) { route.shift(); return route.length > 0; }
  const climb = clamp((point.altitudeFt - d.altitudeFt) * 4, -(point.sinkFpm ?? 600), 900), speed = s.instruments.airspeedKt;
  c.flapDetent = route.length > 2 ? 0 : 1;
  c.stick.roll = bankStick(sim, clamp(wrap180(Math.atan2(east, north) * 57.3 - d.trackDeg) * 1.2, -25, 25));
  c.throttle = climb > 300 ? 1 : clamp(c.throttle + (point.knots - speed) * 0.0004, 0, 1);
  memory.pitchGoal = clamp((memory.pitchGoal ?? 2) + (climb > 300 ? (speed - 78) * 0.01 : (climb - d.climbFpm) * 0.00015), -9, 9);
  c.stick.pitch = pitchStick(sim, memory.pitchGoal);
  return true;
}

/** Titik `before` NM sebelum ambang landasan dan `right` NM di kanan garis tengahnya. */
async function beforeRunway(code: string, id: string, before: number, right: number) {
  const { end } = (await loadWorld()).runwayEnd(code, id), cos = Math.cos(end.headingDeg / 57.3), sin = Math.sin(end.headingDeg / 57.3);
  return { x: end.x - (cos * before + sin * right) * 1852, y: end.y - (sin * before - cos * right) * 1852 };
}

function assertCompleted(run: Awaited<ReturnType<typeof play>>, airport: string) {
  const result = report(run), { runner } = run;
  assert.equal(runner.index, runner.scenario.steps.length, `berhenti di langkah ${runner.index + 1}`);
  assert.equal(runner.missed, null);
  assert.ok(result?.isOnRunway && result.code === airport && result.total >= 65);
  assert.ok(Math.abs(run.t / 60 - runner.scenario.minutes!) < 3, `${(run.t / 60).toFixed(1)} menit`);
}

test('Batal mendarat di Malang: go-around, sirkuit kiri, lalu mendarat', async () => {
  const at = (before: number, right: number) => beforeRunway('WARA', '35', before, right), level = { altitudeFt: 2800, knots: 85 };
  const route: Waypoint[] = [{ ...await at(-3, 0), ...level }, { ...await at(-3, -1.3), ...level }, { ...await at(3.5, -1.3), ...level }, { ...await at(4, -0.5), ...level, knots: 80 }];
  let memory: Memory = {}, isGoingAround = false;
  assertCompleted(await play('batal-mendarat', 'santai', 1500, (sim, nav, runner) => {
    if (runner.index === 1 && !isGoingAround) { isGoingAround = true; memory = {}; }
    if (!isGoingAround || !followRoute(sim, route, memory)) land(sim, nav, { memory, isLevelUntilCapture: isGoingAround });
  }), 'WARA');
});

test('Mendarat di Malang tanpa membatalkan dulu tidak memenuhi syarat bintang', async () => {
  const memory: Memory = {}, run = await play('batal-mendarat', 'santai', 400, (sim, nav) => land(sim, nav, { memory }));
  assert.equal(run.outcome, 'stopped');
  assert.ok(run.judge.result()?.isOnRunway && run.runner.missed);
});

test('Turun dari Ijen: penurunan yang disarankan sampai di final Banyuwangi', async () => {
  const world = await loadWorld(), memory: Memory = {};
  const route: Waypoint[] = [
    { ...world.landmark('Banyuwangi'), altitudeFt: 4500, knots: 110, sinkFpm: 900 },
    { ...await beforeRunway('WADY', '26', 5, 1), altitudeFt: 1500, knots: 95, sinkFpm: 800 }, { ...await beforeRunway('WADY', '26', 4, 0), altitudeFt: 1300, knots: 80 },
  ];
  let fastest = 0;
  assertCompleted(await play('turun-ijen', 'santai', 1500, (sim, nav) => {
    fastest = Math.max(fastest, sim.state.instruments.airspeedKt);
    if (!followRoute(sim, route, memory)) land(sim, nav, { memory, isLevelUntilCapture: true });
  }), 'WADY');
  assert.ok(fastest < 120, `${fastest.toFixed(0)} knot`);
});

test('Celah Merbabu: jalur lewat Magelang aman dari gunung', async () => {
  const world = await loadWorld(), memory: Memory = {}, cruise = { altitudeFt: 6500, knots: 110 };
  const route: Waypoint[] = [
    { ...world.landmark('Rawa Pening'), ...cruise }, { ...world.landmark('Magelang'), ...cruise },
    { ...await beforeRunway('WAHH', '09', 7, -1), altitudeFt: 2300, knots: 100 }, { ...await beforeRunway('WAHH', '09', 5, 0), altitudeFt: 1700, knots: 80 },
  ];
  let lowest = Infinity;
  assertCompleted(await play('celah-merbabu', 'santai', 2400, (sim, nav) => {
    if (followRoute(sim, route, memory)) lowest = Math.min(lowest, sim.derived.heightFt);
    else land(sim, nav, { memory, isLevelUntilCapture: true });
  }), 'WAHH');
  assert.ok(lowest > 1000, `${lowest.toFixed(0)} kaki dari tanah`);
});
