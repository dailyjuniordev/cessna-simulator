import { expect, test } from 'bun:test';
import { loadWorld } from './helpers.ts';

test('jarak lewati bandara mencakup seluruh daerah bersih di sekitar landasannya', async () => {
  const REACH = 8000, ALONG = 700, ACROSS = 580;
  for (const airport of (await loadWorld()).airports) for (const { low, high } of airport.runways) for (const end of [low, high]) {
    const farthest = Math.max(Math.abs(end.x - airport.x), Math.abs(end.y - airport.y)) + Math.hypot(ALONG, ACROSS);
    expect(farthest).toBeLessThan(REACH);
  }
});
