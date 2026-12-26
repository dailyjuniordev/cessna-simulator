/** Misi wisata: tiap rute bisa diterbangkan sampai selesai, jauh dari tanah, dan navigasinya menunjuk ke tempat yang benar. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { clamp } from '../src/core/math.ts';
import { SCENARIOS } from '../src/config/scenarios.ts';
import { Navigation } from '../src/game/Navigation.ts';
import { PATH } from '../src/game/Progress.ts';
import { bankStick, loadWorld, pitchStick, play } from './helpers.ts';

const TOURS = SCENARIOS.filter((scenario) => scenario.isTour);

for (const tour of TOURS) {
  test(`Wisata ${tour.id} selesai di ketinggian yang disarankan`, async () => {
    const goal = tour.start.altitudeFt!, seen: string[] = [];
    let lowest = Infinity, lowestAltitude = Infinity;
    const run = await play(tour, 'santai', 2400, (sim, nav, runner) => {
      const { controls: c, derived: d } = sim;
      if (nav.isSight && seen.at(-1) !== nav.name) seen.push(nav.name);
      lowest = Math.min(lowest, d.heightFt); lowestAltitude = Math.min(lowestAltitude, d.altitudeFt);
      const turn = runner.step?.sight ? ((nav.bearingDeg - d.trackDeg + 540) % 360) - 180 : -20;
      c.stick.roll = bankStick(sim, clamp(turn * 1.2, -20, 20));
      c.throttle = 1;
      c.stick.pitch = pitchStick(sim, clamp((goal - d.altitudeFt) * 0.01 + 1.5, -4, 6));
    });
    console.log(`  ${run.outcome}, ${(run.t / 60).toFixed(1)} menit (tertulis ${tour.minutes}), terendah ${lowest.toFixed(0)} kaki dari tanah, ${lowestAltitude.toFixed(0)} dari laut`);
    assert.equal(run.outcome, 'finished');
    assert.deepEqual(seen, tour.steps.flatMap((step) => step.sight ?? []));
    assert.ok(lowest > 500, `hanya ${lowest.toFixed(0)} kaki di atas tanah`);
    assert.ok(Math.abs(run.t / 60 - tour.minutes!) < 3);
  });
}

test('Tempat wisata punya catatan, dan misinya di luar jalur belajar', async () => {
  const world = await loadWorld();
  assert.equal(TOURS.length, 7);
  for (const tour of TOURS) {
    assert.ok(!PATH.includes(tour.id) && tour.finish);
    for (const { sight } of tour.steps) if (sight) assert.ok(world.landmark(sight).note, sight);
  }
});

test('Memilih bandara di peta mengganti tujuan wisata', async () => {
  const navigation = new Navigation(await loadWorld());
  navigation.setSight('Lembang');
  assert.equal(navigation.sight?.name, 'Lembang');
  navigation.setTarget('WICC');
  assert.equal(navigation.sight, null);
  assert.equal(navigation.target?.airport.code, 'WICC');
});
