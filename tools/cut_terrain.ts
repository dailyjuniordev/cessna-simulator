/**
 * Memotong raster medan di tools/terrain/ menjadi petak untuk dimuat game.
 *
 * Pakai:  bun tools/cut_terrain.ts
 * Hasil:  data/terrain.json (skala, ukuran, ketinggian tempat bernama), data/terrain/overview-*.png (seluruh wilayah, 800 m),
 *         dan data/terrain/<baris>-<kolom>-*.png (petak 100 m).
 */
import { mkdir } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';
import { AIRPORTS, LANDMARKS } from '../src/config/airports.ts';
import { decodePng } from '../src/core/png.ts';
import { Grid } from '../src/world/Grid.ts';
import type { TerrainIndex } from '../src/world/TerrainData.ts';

const SOURCE = new URL('./terrain/', import.meta.url), DATA = new URL('../data/', import.meta.url), OUT = new URL('./terrain/', DATA);
const TILE = 256, OVERVIEW_STEP = 8;

interface Raster { width: number; height: number; channels: number; data: Uint8Array | Uint16Array }

/** PNG dengan filter yang hasilnya paling kecil: 16-bit abu-abu untuk ketinggian, RGB 8-bit untuk tutupan lahan. */
function encodePng({ width, height, channels, data }: Raster) {
  const depth = data instanceof Uint16Array ? 16 : 8, pixel = (channels * depth) / 8, stride = width * pixel, raw = new Uint8Array(stride * height);
  if (depth === 8) raw.set(data);
  else data.forEach((value, i) => { raw[2 * i] = value >> 8; raw[2 * i + 1] = value & 255; });
  const candidates = [0, 1, 2, 3, 4].map((filter) => deflateSync(filterRows(raw, stride, pixel, () => filter), { level: 9 }));
  candidates.push(deflateSync(filterRows(raw, stride, pixel, null), { level: 9 }));
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header.set([depth, channels === 1 ? 0 : 2, 0, 0, 0], 8);
  const body = candidates.reduce((best, next) => (next.length < best.length ? next : best));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', body), chunk('IEND', Buffer.alloc(0))]);
}

function chunk(type: string, body: Buffer) {
  const named = Buffer.concat([Buffer.from(type), body]), size = Buffer.alloc(4), check = Buffer.alloc(4);
  size.writeUInt32BE(body.length); check.writeUInt32BE(crc32(named));
  return Buffer.concat([size, named, check]);
}

/** @param choose filter untuk semua baris, atau null untuk memilih yang terkecil di tiap baris */
function filterRows(raw: Uint8Array, stride: number, pixel: number, choose: (() => number) | null) {
  const rows = raw.length / stride, out = new Uint8Array(raw.length + rows);
  const encode = (y: number, filter: number) => {
    const line = new Uint8Array(stride);
    let cost = 0;
    for (let i = 0; i < stride; i++) {
      const at = y * stride + i, left = i >= pixel ? raw[at - pixel] : 0, up = y ? raw[at - stride] : 0, corner = y && i >= pixel ? raw[at - stride - pixel] : 0;
      line[i] = raw[at] - [0, left, up, (left + up) >> 1, paeth(left, up, corner)][filter];
      cost += Math.min(line[i], 256 - line[i]);
    }
    return { filter, line, cost };
  };
  for (let y = 0; y < rows; y++) {
    const { filter, line } = choose ? encode(y, choose()) : [0, 1, 2, 3, 4].map((f) => encode(y, f)).reduce((best, next) => (next.cost < best.cost ? next : best));
    out[y * (stride + 1)] = filter;
    out.set(line, y * (stride + 1) + 1);
  }
  return out;
}

function paeth(left: number, up: number, corner: number) {
  const p = left + up - corner, a = Math.abs(p - left), b = Math.abs(p - up), c = Math.abs(p - corner);
  return a <= b && a <= c ? left : b <= c ? up : corner;
}

function crop(source: Raster, column: number, row: number, size: number): Raster {
  const width = Math.min(size, source.width - column), height = Math.min(size, source.height - row), { channels } = source;
  const data = new (source.data.constructor as Uint8ArrayConstructor)(width * height * channels);
  for (let y = 0; y < height; y++) {
    const from = ((row + y) * source.width + column) * channels;
    data.set(source.data.subarray(from, from + width * channels), y * width * channels);
  }
  return { width, height, channels, data };
}

/** Peta ringkas. Ketinggian diambil di tengah kotak supaya puncak gunung tidak turun; tutupan lahan dirata-rata. */
function shrink(source: Raster): Raster {
  const { channels } = source, width = Math.ceil(source.width / OVERVIEW_STEP), height = Math.ceil(source.height / OVERVIEW_STEP);
  const data = new (source.data.constructor as Uint8ArrayConstructor)(width * height * channels);
  const [from, to] = channels === 1 ? [OVERVIEW_STEP / 2 - 1, OVERVIEW_STEP / 2] : [0, OVERVIEW_STEP - 1];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) for (let k = 0; k < channels; k++) {
    let sum = 0, count = 0;
    for (let dy = from; dy <= to; dy++) for (let dx = from; dx <= to; dx++) {
      const column = Math.min(x * OVERVIEW_STEP + dx, source.width - 1), row = Math.min(y * OVERVIEW_STEP + dy, source.height - 1);
      sum += source.data[(row * source.width + column) * channels + k]; count++;
    }
    data[(y * width + x) * channels + k] = Math.round(sum / count);
  }
  return { width, height, channels, data };
}

const read = async (name: string): Promise<Raster> => decodePng(await Bun.file(new URL(name, SOURCE)).arrayBuffer());
const [height, cover] = await Promise.all([read('height.png'), read('cover.png')]);
const { airportElevation: _, ...region } = await Bun.file(new URL('region.json', SOURCE)).json();
const full = new Grid({ cell: region.cell, step: region.heightStep, width: height.width, height: height.height, heights: height.data, cover: cover.data });

const places = [
  ...AIRPORTS.map(({ code, runways: [{ low, high }] }) => ({ name: code, lat: (low.lat + high.lat) / 2, lon: (low.lon + high.lon) / 2 })),
  ...LANDMARKS,
];
const elevations = Object.fromEntries(places.map(({ name, lat, lon }) => {
  const east = (lon - region.lonWest) * region.metersPerLon, south = (region.latNorth - lat) * region.metersPerLat;
  return [name, Number(full.heightAt(east, south).toFixed(2))];
}));

const files = new Map<string, Raster>([['overview-height.png', shrink(height)], ['overview-cover.png', shrink(cover)]]);
for (let row = 0; row * TILE < height.height; row++) {
  for (let column = 0; column * TILE < height.width; column++) {
    // Petak ketinggian lebih satu baris dan kolom, supaya interpolasi di tepinya tidak butuh petak sebelah.
    files.set(`${row}-${column}-height.png`, crop(height, column * TILE, row * TILE, TILE + 1));
    files.set(`${row}-${column}-cover.png`, crop(cover, column * TILE, row * TILE, TILE));
  }
}

await mkdir(OUT, { recursive: true });
const hash = new Bun.CryptoHasher('sha256');
let bytes = 0;
for (const [name, raster] of files) {
  const png = encodePng(raster);
  hash.update(name).update(png);
  bytes += png.length;
  await Bun.write(new URL(name, OUT), png);
}
const index: TerrainIndex = { ...region, tile: TILE, overviewStep: OVERVIEW_STEP, version: hash.digest('hex').slice(0, 8), elevations };
await Bun.write(new URL('terrain.json', DATA), `${JSON.stringify(index, null, 2)}\n`);
console.log(`${files.size} file, ${(bytes / 1e6).toFixed(2)} MB`, elevations);
