/** Memastikan medan dan datanya cocok untuk mendarat di setiap bandara. */
import { expect, test } from 'bun:test';
import { DEG } from '../src/core/units.ts';
import { loadWorld } from './helpers.ts';

test('setiap landasan rata, beraspal penuh, dan arahnya cocok dengan nomornya', async () => {
  const world = await loadWorld();
  for (const airport of world.airports) for (const { low, high, along, across, length, width } of airport.runways) {
    const name = `${airport.code} ${low.id}`;
    for (let at = 0; at <= length; at += 25) for (const side of [-0.5, 0, 0.5]) {
      const x = low.x + along.x * at + across.x * side * width, y = low.y + along.y * at + across.y * side * width;
      expect(Math.abs(world.terrain.heightAt(x, y) - airport.elevation), name).toBeLessThan(0.5);
      expect(world.sample(x, y).surface, name).toBe('asphalt');
    }
    for (const end of [low, high]) expect(Math.cos((end.headingDeg - parseInt(end.id) * 10) * DEG), `${airport.code} ${end.id}`).toBeGreaterThan(Math.cos(12 * DEG));
  }
});

test('jalur pendaratan 3° sejauh 4 NM ke setiap landasan bebas dari bukit', async () => {
  const world = await loadWorld();
  for (const airport of world.airports) for (const end of airport.runways.flatMap(({ low, high }) => [low, high])) {
    const north = Math.cos(end.headingDeg * DEG), east = Math.sin(end.headingDeg * DEG);
    for (let away = 1500; away <= 7400; away += 50) {
      const altitude = airport.elevation + Math.tan(3 * DEG) * (away + 300);
      expect(altitude - world.terrain.heightAt(end.x - north * away, end.y - east * away), `${airport.code} ${end.id} di ${away} m`).toBeGreaterThan(45);
    }
  }
});
