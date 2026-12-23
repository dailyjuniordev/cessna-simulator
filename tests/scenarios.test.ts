/** Memastikan tiap misi bisa diselesaikan oleh pilot otomatis sederhana di medan yang sebenarnya. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { clamp, wrap180 } from '../src/core/math.ts';
import { engageAutopilot } from '../src/sim/autopilot.ts';
import { dailyChallenge } from '../src/game/daily.ts';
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
    const memory: Memory = {}, result = report(await play(id, 'santai', 400, (sim, nav) => land(sim, nav, { ...options, memory })));
    assert.ok(result && result.total >= 50 && !/luar/.test(result.verdict));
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
