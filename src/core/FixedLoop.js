/** Loop dengan langkah fisika tetap, terpisah dari laju gambar. */
export class FixedLoop {
  /** @param {{hz:number, step:(dt:number)=>void, render:(frameSeconds:number)=>void}} options */
  constructor({ hz, step, render }) {
    this.dt = 1 / hz;
    this.step = step;
    this.render = render;
    this.timeScale = 1;
    this.isPaused = false;
    this.accumulator = 0;
    this.last = 0;
  }

  start() { requestAnimationFrame((now) => { this.last = now; this.#frame(now); }); }

  #frame(now) {
    // Tab yang lama tidak aktif tidak boleh mengejar ketertinggalan sekaligus.
    const elapsed = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    if (!this.isPaused) {
      this.accumulator += elapsed * this.timeScale;
      while (this.accumulator >= this.dt) { this.step(this.dt); this.accumulator -= this.dt; }
    }
    this.render(elapsed);
    requestAnimationFrame((next) => this.#frame(next));
  }
}
