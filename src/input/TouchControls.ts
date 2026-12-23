/** Stik, gas, rudder, dan rem di layar sentuh. */
import { clamp } from '../core/math.ts';
import type { Simulation } from '../sim/Simulation.ts';
import type { InputManager } from './InputManager.ts';

/** Seret pada elemen; memanggil `onMove` dengan posisi 0–1 di dalam elemen. */
function track(element: HTMLElement, onMove: (x: number, y: number) => void, onEnd?: () => void) {
  let pointer: number | null = null;
  const report = (event: PointerEvent) => {
    const box = element.getBoundingClientRect();
    onMove((event.clientX - box.left) / box.width, (event.clientY - box.top) / box.height);
  };
  element.addEventListener('pointerdown', (event) => {
    if (pointer !== null) return;
    pointer = event.pointerId;
    try { element.setPointerCapture(pointer); } catch { /* pointer sintetis */ }
    event.preventDefault();
    report(event);
  });
  element.addEventListener('pointermove', (event) => { if (event.pointerId === pointer) report(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, (event) => { if ((event as PointerEvent).pointerId === pointer) { pointer = null; onEnd?.(); } });
}

export class TouchControls {
  private readonly getSim: () => Simulation | null;
  private readonly throttle: HTMLElement;
  private readonly lever: HTMLElement;

  constructor(root: HTMLElement, input: InputManager, getSim: () => Simulation | null) {
    const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
    this.getSim = getSim;
    this.throttle = find('#throttle');
    this.lever = find('#throttle i');
    const stick = find('#stick'), knob = find('#stick i'), rudder = find('#rudder'), pedal = find('#rudder i'), brake = find('#brake');
    const { touch } = input;
    const shape = (v: number) => Math.sign(v) * Math.abs(v) ** 1.4;
    const setStick = (x: number, y: number) => {
      const reach = Math.max(Math.hypot(x, y), 1), nx = x / reach, ny = y / reach;
      touch.roll = shape(nx); touch.pitch = shape(ny);
      knob.style.transform = `translate(${nx * 62}%, ${ny * 62}%)`;
    };
    track(stick, (x, y) => setStick((x - 0.5) * 2.6, (y - 0.5) * 2.6), () => setStick(0, 0));
    const setRudder = (x: number) => { touch.yaw = clamp(x, -1, 1); pedal.style.left = `${50 + touch.yaw * 36}%`; };
    track(rudder, (x) => setRudder((x - 0.5) * 2.5), () => setRudder(0));
    track(this.throttle, (_, y) => { const sim = getSim(); if (sim) sim.controls.throttle = clamp((0.92 - y) / 0.84, 0, 1); });
    track(brake, () => { touch.brake = 1; brake.classList.add('on'); }, () => { touch.brake = 0; brake.classList.remove('on'); });
  }

  /** Samakan tuas gas dengan keadaan pesawat (keyboard juga bisa mengubahnya). */
  update() {
    const sim = this.getSim();
    if (!sim) return;
    this.lever.style.bottom = `${8 + sim.controls.throttle * 84}%`;
    this.throttle.setAttribute('aria-valuenow', String(Math.round(sim.controls.throttle * 100)));
  }
}
