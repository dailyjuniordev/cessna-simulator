/** Satu raster ketinggian dan tutupan lahan. Koordinatnya meter ke timur dan ke selatan dari sudut barat lautnya. */
import { clamp } from '../core/math.ts';

type Samples = Uint8Array | Uint16Array;
interface GridOptions { cell: number; step: number; width: number; height: number; heights: Samples; cover: Samples; coverWidth?: number }

export class Grid {
  /** Meter per piksel. */
  readonly cell: number;
  /** Meter per satuan ketinggian. */
  readonly step: number;
  readonly width: number;
  readonly height: number;
  readonly heights: Samples;
  /** RGB per piksel: terbangun, pepohonan, air. */
  readonly cover: Samples;
  readonly coverWidth: number;

  constructor({ cell, step, width, height, heights, cover, coverWidth = width }: GridOptions) {
    this.cell = cell; this.step = step; this.width = width; this.height = height;
    this.heights = heights; this.cover = cover; this.coverWidth = coverWidth;
  }

  /** Ketinggian (m), interpolasi bilinear. Titik di luar raster memakai tepinya. */
  heightAt(east: number, south: number) {
    const column = clamp(east / this.cell - 0.5, 0, this.width - 1.001), row = clamp(south / this.cell - 0.5, 0, this.height - 1.001);
    const c = Math.floor(column), r = Math.floor(row), fc = column - c, fr = row - r;
    const i = r * this.width + c, h = this.heights;
    const top = h[i] * (1 - fc) + h[i + 1] * fc, bottom = h[i + this.width] * (1 - fc) + h[i + this.width + 1] * fc;
    return (top * (1 - fr) + bottom * fr) * this.step;
  }

  /** Indeks piksel tutupan lahan di satu titik. */
  coverIndex(east: number, south: number) {
    const rows = this.cover.length / 3 / this.coverWidth;
    const column = clamp(Math.floor(east / this.cell), 0, this.coverWidth - 1), row = clamp(Math.floor(south / this.cell), 0, rows - 1);
    return (row * this.coverWidth + column) * 3;
  }
}
