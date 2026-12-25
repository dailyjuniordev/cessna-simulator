/** Tantangan harian: sama untuk tanggal yang sama, selalu bisa didaratkan. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FlightSetup } from '../src/game/FlightSetup.ts';
import { Progress } from '../src/game/Progress.ts';
import { DAILY_ID, dailyChallenge, dailyLink, dateKey, invitedDate, previousDay } from '../src/game/daily.ts';
import { DEG } from '../src/core/units.ts';
import { loadWorld } from './helpers.ts';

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

test('Tautan tantangan membawa tanggalnya, dan alamat lain diabaikan', () => {
  const link = dailyLink('https://contoh.test/game/', '2026-12-25');
  assert.equal(link, 'https://contoh.test/game/?tantangan=2026-12-25');
  assert.equal(invitedDate(new URL(link).search), '2026-12-25');
  for (const search of ['', '?touch', '?tantangan', '?tantangan=besok', '?tantangan=2026-12-25x']) assert.equal(invitedDate(search), null, search);
});

test('Undangan membuka tantangan harian tanpa mengubah kemajuan pemain', async () => {
  const progress = new Progress(), setup = new FlightSetup(await loadWorld(), progress);
  assert.equal(setup.isOpen(DAILY_ID), false);
  setup.isInvited = true;
  assert.equal(setup.isOpen(DAILY_ID), true);
  assert.equal(setup.isOpen('angin-samping'), false);
  assert.equal(progress.isDailyUnlocked, false);
});

test('Menu maju ke misi berikutnya setelah misi terpilih selesai', async () => {
  const progress = new Progress(), setup = new FlightSetup(await loadWorld(), progress);
  setup.advance();
  assert.equal(setup.settings.scenario, 'perdana');
  progress.complete('perdana', { stars: 1 });
  setup.advance();
  assert.equal(setup.settings.scenario, 'mendarat');
  setup.update({ scenario: 'wisata-kawah' });
  setup.advance();
  assert.equal(setup.settings.scenario, 'wisata-kawah');
  progress.recordDaily(dateKey(new Date()), 70);
  setup.update({ scenario: DAILY_ID });
  setup.advance();
  assert.equal(setup.settings.scenario, 'mendarat');
});
