import { expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { decodePng } from '../src/core/png.ts';
import { Grid } from '../src/world/Grid.ts';
import { TerrainData } from '../src/world/TerrainData.ts';
import { loadWorld } from './helpers.ts';

const source = async (name: string) => decodePng((await readFile(new URL(`../tools/terrain/${name}`, import.meta.url))).buffer as ArrayBuffer);

async function fullGrid({ index }: TerrainData) {
  const [height, cover] = await Promise.all([source('height.png'), source('cover.png')]);
  return new Grid({ cell: index.cell, step: index.heightStep, width: height.width, height: height.height, heights: height.data, cover: cover.data });
}

test('petak menyambung persis seperti raster utuh, termasuk di tepinya', async () => {
  const { terrain } = await loadWorld(), full = await fullGrid(terrain);
  const width = terrain.east - terrain.west, height = terrain.north - terrain.south;
  let worst = 0, coverErrors = 0;
  for (let i = 0; i < 60_000; i++) {
    const isEdge = i % 3 === 0;
    const east = isEdge ? Math.round((i * 0.618) % 7) * terrain.tileSize + ((i * 37) % 400) - 200 : ((i * 0.754877) % 1) * (width + 4000) - 2000;
    const south = ((i * 0.569840) % 1) * (height + 4000) - 2000, x = terrain.north - south, y = terrain.west + east;
    worst = Math.max(worst, Math.abs(terrain.heightAt(x, y) - full.heightAt(east, south)));
    if (Math.abs(terrain.coverAt(x, y).water - full.cover[full.coverIndex(east, south) + 2] / 255) > 1e-9) coverErrors++;
  }
  expect(worst).toBeLessThan(1e-6);
  expect(coverErrors).toBe(0);
});

test('ketinggian bandara di indeks sama dengan medannya', async () => {
  const world = await loadWorld();
  for (const airport of world.airports) expect(airport.elevation).toBeCloseTo(world.terrain.heightAt(airport.x, airport.y), 1);
});

test('hanya petak di sekitar titik yang dimuat, dan petak jauh dilepas', async () => {
  await loadWorld();
  const terrain = await TerrainData.load(), halim = { x: 0, y: 0 };
  expect(terrain.isReady(halim.x, halim.y)).toBe(false);
  await terrain.loadAround(halim.x, halim.y);
  expect(terrain.isReady(halim.x, halim.y)).toBe(true);
  expect(terrain.tiles.size).toBeLessThan(20);
  const far = { x: terrain.south, y: terrain.east }, before = terrain.heightAt(far.x, far.y);
  expect(before).toBeCloseTo(terrain.roughHeightAt(far.x, far.y), 6);
  await terrain.loadAround(far.x, far.y);
  terrain.follow(far.x, far.y);
  expect(terrain.isReady(far.x, far.y)).toBe(true);
  expect(terrain.isReady(halim.x, halim.y)).toBe(false);
});

test('petak yang gagal diambil dilaporkan dan bisa dicoba lagi', async () => {
  await loadWorld();
  const terrain = await TerrainData.load(), online = globalThis.fetch;
  globalThis.fetch = Object.assign(async () => new Response('', { status: 503 }), { preconnect: () => {} });
  try { await expect(terrain.loadAround(0, 0)).rejects.toThrow('503'); } finally { globalThis.fetch = online; }
  expect(terrain.isReady(0, 0)).toBe(false);
  await terrain.loadAround(0, 0);
  expect(terrain.isReady(0, 0)).toBe(true);
});
