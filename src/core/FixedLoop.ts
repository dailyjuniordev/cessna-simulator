/** Loop dengan langkah fisika tetap, terpisah dari laju gambar. */
export class FixedLoop {
  readonly dt: number;
  timeScale = 1;
  isPaused = false;
  private accumulator = 0;
  private last = 0;
  private readonly step: (dt: number) => void;
  /** @param blend bagian langkah fisika berikutnya yang sudah lewat (0–1), untuk menghaluskan gambar */
  private readonly render: (frameSeconds: number, blend: number) => void;

  constructor({ hz, step, render }: { hz: number; step: (dt: number) => void; render: (frameSeconds: number, blend: number) => void }) {
    this.dt = 1 / hz;
    this.step = step;
    this.render = render;
  }

  start() { requestAnimationFrame((now) => { this.last = now; this.#frame(now); }); }

  #frame(now: number) {
    // Tab yang lama tidak aktif tidak boleh mengejar ketertinggalan sekaligus.
    const elapsed = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.isPaused) {
      this.accumulator += elapsed * this.timeScale;
      while (this.accumulator >= this.dt) { this.step(this.dt); this.accumulator -= this.dt; }
    }
    this.render(elapsed, this.accumulator / this.dt);
    requestAnimationFrame((next) => this.#frame(next));
  }
}
