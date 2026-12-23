/** Tantangan harian: sama untuk tanggal yang sama, selalu bisa didaratkan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyChallenge, dateKey, previousDay } from '../src/game/daily.js';
import { DEG } from '../src/core/units.js';
import { loadWorld } from './helpers.mjs';

test('Kunci tanggal dan hari sebelumnya', () => {
  assert.equal(dateKey(new Date(2026, 11, 22, 23, 59)), '2026-12-22');
  assert.equal(previousDay('2027-01-01'), '2026-12-31');
  assert.equal(previousDay('2028-03-01'), '2028-02-29');
});

test('Tanggal yang sama menghasilkan tantangan yang sama', async () => {
  const world = await loadWorld();
  const a = dailyChallenge(new Date(2026, 11, 22, 8), world), b = dailyChallenge(new Date(2026, 11, 22, 21), world);
  assert.deepEqual({ ...a, steps: null }, { ...b, steps: null });
  assert.equal(a.date, '2026-12-22');
});

test('Selama 60 hari: landasan menghadap angin dan tantangan bervariasi', async () => {
  const world = await loadWorld(), seen = new Set();
  for (let day = 0; day < 60; day++) {
    const challenge = dailyChallenge(new Date(2026, 0, 1 + day), world);
    const { end } = world.runwayEnd(challenge.start.airport, challenge.start.runway);
    const headwind = Math.cos((challenge.weather.windFromDeg - end.headingDeg) * DEG) * challenge.weather.windKt;
    assert.ok(headwind >= -0.5, `${challenge.date}: angin buritan ${headwind.toFixed(1)} knot`);
    assert.ok(challenge.weather.windKt <= 20 && challenge.hour >= 6.5 && challenge.hour <= 17.5);
    seen.add(`${challenge.start.airport} ${challenge.start.runway}`);
  }
  assert.ok(seen.size >= 5, `hanya ${seen.size} landasan berbeda`);
});
