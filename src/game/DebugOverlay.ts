/** Kotak diagnosa `?debug`: fps, waktu fisika dan gambar, kualitas, layar, dan GPU, untuk mencari penyebab lag di perangkat asli. */
import type * as THREE from 'three';

/** Ukuran yang dicatat sekali per pembaruan kotak. */
export interface DebugSample {
  quality: string;
  resolution: number;
  isPanelShown: boolean;
}

const REFRESH_SECONDS = 0.5;

/** Satu percobaan yang bisa dinyalakan dari kotak; `toggle` mengembalikan apakah percobaan sedang aktif. */
export interface DebugExperiment { label: string; toggle: () => boolean; isOn?: boolean }

export const isDebug = () => new URLSearchParams(location.search).has('debug');

export class DebugOverlay {
  readonly #root: HTMLDivElement;
  readonly #box: HTMLPreElement;
  readonly #gl: THREE.WebGLRenderer;
  readonly #gpu: string;
  #frames = 0;
  #seconds = 0;
  #simMs = 0;
  #renderMs = 0;
  #slowest = 0;
  #steps = 0;

  constructor(gl: THREE.WebGLRenderer, experiments: DebugExperiment[]) {
    this.#gl = gl;
    this.#root = Object.assign(document.createElement('div'), { id: 'debug' });
    this.#box = document.createElement('pre');
    const tools = document.createElement('div');
    for (const { label, toggle, isOn = false } of experiments) {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
      button.setAttribute('aria-pressed', String(isOn));
      button.addEventListener('click', () => button.setAttribute('aria-pressed', String(toggle())));
      tools.append(button);
    }
    this.#root.append(this.#box, tools);
    document.body.append(this.#root);
    const context = gl.getContext(), info = context.getExtension('WEBGL_debug_renderer_info');
    this.#gpu = String(info ? context.getParameter(info.UNMASKED_RENDERER_WEBGL) : context.getParameter(context.RENDERER));
  }

  /** Catat satu langkah fisika (ms). */
  step(ms: number) { this.#simMs += ms; this.#steps++; }

  /** Catat satu gambar: lama gambar (ms) dan jarak waktu dari gambar sebelumnya (detik). */
  frame(renderMs: number, dt: number, sample: () => DebugSample) {
    this.#renderMs += renderMs;
    this.#frames++;
    this.#seconds += dt;
    this.#slowest = Math.max(this.#slowest, dt * 1000);
    if (this.#seconds < REFRESH_SECONDS) return;
    this.#show(sample());
    this.#frames = this.#seconds = this.#simMs = this.#renderMs = this.#slowest = this.#steps = 0;
  }

  #show({ quality, resolution, isPanelShown }: DebugSample) {
    const frames = Math.max(this.#frames, 1), canvas = this.#gl.domElement, { render } = this.#gl.info;
    const classes = ['touch', 'phone'].filter((name) => document.body.classList.contains(name)).join(' ') || '-';
    this.#box.textContent = [
      `fps ${(this.#frames / this.#seconds).toFixed(0)}  terlama ${this.#slowest.toFixed(0)} ms`,
      `fisika ${(this.#simMs / frames).toFixed(1)} ms (${(this.#steps / frames).toFixed(1)}x)  gambar ${(this.#renderMs / frames).toFixed(1)} ms`,
      `kualitas ${quality}  resolusi ${Math.round(resolution * 100)}%  instrumen ${isPanelShown ? 'ya' : 'tidak'}`,
      `kanvas ${canvas.width}x${canvas.height}  piksel ${this.#gl.getPixelRatio().toFixed(2)}/${devicePixelRatio.toFixed(2)}`,
      `draw ${render.calls}  segitiga ${(render.triangles / 1000).toFixed(0)}k`,
      `layar ${screen.width}x${screen.height}  jendela ${innerWidth}x${innerHeight}`,
      `kelas ${classes}`,
      `GPU ${this.#gpu}`,
    ].join('\n');
  }
}
