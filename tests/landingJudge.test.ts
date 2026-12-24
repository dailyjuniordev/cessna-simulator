import assert from 'node:assert/strict';
import test from 'node:test';
import { FT } from '../src/core/units.ts';
import { touchPointScore } from '../src/game/LandingJudge.ts';

const score = (feet: number) => touchPointScore(feet * FT, 20);

test('Titik sentuh: poin penuh dari target sampai 400 kaki setelahnya', () => {
  for (const feet of [0, 200, 400]) assert.equal(score(feet), 20, `${feet} kaki`);
  assert.ok(score(800) < 20);
  assert.equal(score(2000), 0);
});

test('Titik sentuh: mendarat sebelum target lebih rendah daripada setelahnya', () => {
  for (const feet of [100, 200, 400]) assert.ok(score(-feet) < score(feet), `${feet} kaki`);
  assert.equal(score(-600), 0);
});
