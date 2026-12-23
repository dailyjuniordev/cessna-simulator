/** Papan instrumen di bagian bawah layar. Susunannya menyesuaikan ukuran wadah. */
import { windReport } from '../sim/windReport.ts';
import type { AircraftConfig } from '../config/aircraft.ts';
import type { NavReading } from '../game/Navigation.ts';
import type { Simulation } from '../sim/Simulation.ts';
import { GAUGES } from './gauges.ts';
import type { GaugeData, GaugeName } from './gauges.ts';

const SIX: GaugeName[] = ['airspeed', 'attitude', 'altimeter', 'turn', 'heading', 'vertical'];
/** Satu baris panjang untuk tampilan luar: mesin di kiri, enam utama di tengah, tuas di kanan. */
const STRIP: GaugeName[] = ['tachometer', ...SIX, 'engine', 'levers'];
const REFRESH = 1 / 30;

interface Slot { name: GaugeName; x: number; y: number; r: number }

export class InstrumentPanel {
  private readonly canvas: HTMLCanvasElement;
  private readonly aircraft: AircraftConfig;
  private readonly g: CanvasRenderingContext2D;
  private elapsed = 0;
  private ratio = 1;
  private slots: Slot[] = [];
  /** Muka instrumen yang sudah digambar, per nama. */
  private readonly faces = new Map<GaugeName, HTMLCanvasElement>();

  constructor(canvas: HTMLCanvasElement, aircraft: AircraftConfig) {
    this.canvas = canvas;
    this.aircraft = aircraft;
    this.g = canvas.getContext('2d')!;
    const observer = new ResizeObserver(() => this.#layout());
    observer.observe(canvas);
    document.fonts?.ready.then(() => { this.faces.clear(); });
  }

  #layout() {
    const { clientWidth: width, clientHeight: height } = this.canvas;
    if (!width || !height) return;
    this.ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = width * this.ratio; this.canvas.height = height * this.ratio;
    this.faces.clear();
    const aspect = width / height, isStrip = aspect > 7;
    const rows = aspect > 3.2 ? 1 : 2;
    const columns = isStrip ? STRIP.length : rows === 1 ? 6 : aspect > 1.95 ? 5 : 3;
    const size = Math.min(width / columns, height / rows), left = (width - size * columns) / 2, top = (height - size * rows) / 2;
    const at = (name: GaugeName, column: number, row: number): Slot => ({ name, x: left + (column + 0.5) * size, y: top + (row + 0.5) * size, r: size * 0.485 });
    if (isStrip) this.slots = STRIP.map((name, i) => at(name, i, 0));
    else if (rows === 1) this.slots = SIX.map((name, i) => at(name, i, 0));
    else {
      const shift = columns === 5 ? 1 : 0;
      this.slots = SIX.map((name, i) => at(name, (i % 3) + shift, Math.floor(i / 3)));
      if (shift) this.slots.push(at('tachometer', 0, 0), at('engine', 0, 1), at('navigation', 4, 0), at('levers', 4, 1));
    }
    this.elapsed = REFRESH;
  }

  update(sim: Simulation, nav: NavReading, dt: number) {
    this.elapsed += dt;
    if (this.elapsed < REFRESH || !this.canvas.clientWidth) return;
    this.elapsed = 0;
    const { g, ratio } = this, { state } = sim;
    const data: GaugeData = { inst: state.instruments, engine: state.engine, fuel: state.fuel, electrical: state.electrical, autopilot: state.autopilot, nav: { ...nav, headingDeg: state.instruments.headingDeg }, speeds: this.aircraft.speeds, controls: sim.controls, flaps: state.surfaces.flaps, wind: windReport(sim), isSmall: (this.slots[0]?.r ?? 0) < 60 };
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const { name, x, y, r } of this.slots) {
      const px = Math.ceil(r * 2 * ratio) + 2;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(this.#face(name, px, r, data), Math.round(x * ratio - px / 2), Math.round(y * ratio - px / 2));
      const k = (r * ratio) / 100;
      g.setTransform(k, 0, 0, k, x * ratio, y * ratio);
      GAUGES[name].draw(g, data);
    }
  }

  /** Muka instrumen yang diam digambar sekali lalu dipakai ulang. */
  #face(name: GaugeName, px: number, r: number, data: GaugeData) {
    let image = this.faces.get(name);
    if (!image) {
      image = document.createElement('canvas');
      image.width = image.height = px;
      const g = image.getContext('2d')!, k = (r * this.ratio) / 100;
      g.setTransform(k, 0, 0, k, px / 2, px / 2);
      GAUGES[name].face(g, data);
      this.faces.set(name, image);
    }
    return image;
  }
}
