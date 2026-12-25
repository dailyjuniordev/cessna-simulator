/** Relief pastel seperti peta di kertas: warna menurut ketinggian, bayangan bukit tipis, garis kontur, dan garis pantai. */
import { clamp } from '../core/math.ts';
import type { Grid } from '../world/Grid.ts';

/** Batas lebar gambar (px), supaya waktu menggambar tidak ikut naik saat wilayahnya membesar. */
const MAX_WIDTH = 1400, FINEST_CELL = 400;
/** Bagian air (0–255) yang digambar sebagai air. Di bawah separuh, supaya waduk sempit tidak hilang dari peta ringkas. */
const WATER_FROM = 90;
const WATER = [191, 227, 247], COAST = [90, 169, 214], BUILT = [246, 227, 161], TREES = [176, 214, 160], CONTOUR = [150, 118, 82];
/** Warna menurut ketinggian (m), dari dataran hijau pucat ke gunung cokelat muda. */
const HYPSO: Array<[number, number[]]> = [[0, [234, 243, 223]], [300, [226, 237, 205]], [800, [236, 226, 196]], [1500, [226, 203, 166]], [2500, [212, 182, 142]]];
const HYPSO_STEP = 10, HYPSO_TABLE = Array.from({ length: HYPSO[HYPSO.length - 1][0] / HYPSO_STEP + 1 }, (_, i) => hypsometric(i * HYPSO_STEP));

function hypsometric(height: number) {
  let i = 1;
  while (i < HYPSO.length - 1 && height > HYPSO[i][0]) i++;
  const [h0, c0] = HYPSO[i - 1], [h1, c1] = HYPSO[i], t = clamp((height - h0) / (h1 - h0), 0, 1);
  return c0.map((value, k) => value + (c1[k] - value) * t);
}

/** Ukuran piksel gambar (m) untuk relief seluruh wilayah. */
export const reliefCell = (width: number) => Math.max(FINEST_CELL, width / MAX_WIDTH);

/** Bagian lahan 0–255 di satu titik, interpolasi bilinear. */
function coverShare({ cover, coverWidth, cell }: Grid, east: number, south: number, channel: number) {
  const rows = cover.length / 3 / coverWidth, column = clamp(east / cell - 0.5, 0, coverWidth - 1), row = clamp(south / cell - 0.5, 0, rows - 1);
  const c = Math.floor(column), r = Math.floor(row), fc = column - c, fr = row - r, right = c + 1 < coverWidth ? 3 : 0, below = r + 1 < rows ? coverWidth * 3 : 0;
  const i = (r * coverWidth + c) * 3 + channel;
  return (cover[i] * (1 - fc) + cover[i + right] * fc) * (1 - fr) + (cover[i + below] * (1 - fc) + cover[i + below + right] * fc) * fr;
}

/**
 * @param width lebar daerah yang digambar (m)
 * @param height tinggi daerah yang digambar (m)
 * @param cell ukuran satu piksel gambar (m)
 */
export function drawRelief(grid: Grid, width: number, height: number, cell: number) {
  const w = Math.max(Math.round(width / cell), 1), h = Math.max(Math.round(height / cell), 1), row = w + 1, canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  // Satu baris dan kolom lebih, untuk membandingkan tiap piksel dengan tetangga kanan dan bawahnya.
  const heights = new Float32Array(row * (h + 1)), isWater = new Uint8Array(row * (h + 1));
  for (let y = 0, i = 0; y <= h; y++) for (let x = 0; x <= w; x++, i++) {
    const east = (x + 0.5) * cell, south = (y + 0.5) * cell;
    heights[i] = grid.heightAt(east, south);
    isWater[i] = coverShare(grid, east, south, 2) > WATER_FROM ? 1 : 0;
  }
  const g = canvas.getContext('2d')!, image = g.createImageData(w, h), { data } = image;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const i = y * row + x, here = heights[i], right = heights[i + 1], below = heights[i + row];
    data[o + 3] = 255;
    if (isWater[i]) {
      const isShore = !isWater[i + 1] || !isWater[i + row] || (x > 0 && !isWater[i - 1]) || (y > 0 && !isWater[i - row]), color = isShore ? COAST : WATER;
      data[o] = color[0]; data[o + 1] = color[1]; data[o + 2] = color[2];
      continue;
    }
    const east = (x + 0.5) * cell, south = (y + 0.5) * cell;
    const shade = clamp(1 + (2 * here - right - below) / 420, 0.82, 1.1), built = coverShare(grid, east, south, 0) / 340, trees = coverShare(grid, east, south, 1) / 850;
    const base = HYPSO_TABLE[Math.min(Math.round(here / HYPSO_STEP), HYPSO_TABLE.length - 1)], line = contour(here, right, below);
    for (let k = 0; k < 3; k++) {
      const settled = base[k] + (BUILT[k] - base[k]) * built, color = (settled + (TREES[k] - settled) * trees) * shade;
      data[o + k] = color + (CONTOUR[k] - color) * line;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** Kepekatan garis kontur: tebal tiap 1.000 m, tipis tiap 250 m. */
function contour(here: number, right: number, below: number) {
  const band = Math.floor(here / 250), across = Math.floor(right / 250), down = Math.floor(below / 250);
  if (band === across && band === down) return 0;
  const thousand = Math.floor(band / 4);
  return thousand !== Math.floor(across / 4) || thousand !== Math.floor(down / 4) ? 0.75 : 0.4;
}
