/** Menggabungkan keyboard, mouse, gamepad, dan layar sentuh menjadi satu keadaan kemudi. */
import { clamp, slew } from '../core/math.ts';
import { BROWSER_KEYS, HELD, KEY_SENSITIVITY, PRESSED } from './bindings.ts';
import type { HeldAction, KeySensitivity } from './bindings.ts';
import type { Controls } from '../sim/controls.ts';
import type { Simulation } from '../sim/Simulation.ts';

const DEAD_ZONE = 0.08;
/** Lama tombol ditahan sampai kemudi mencapai batasnya (detik), per sumbu; Santai sedikit lebih cepat karena sudah meredam sendiri. */
const RAMP = { roll: 0.45, pitch: 0.7 }, RAMP_HOLD = { roll: 0.4, pitch: 0.5 }, RAMP_SHAPE = 1.5;
const curve = (v: number) => { const a = Math.abs(v); return a < DEAD_ZONE ? 0 : Math.sign(v) * ((a - DEAD_ZONE) / (1 - DEAD_ZONE)) ** 1.5; };
/** Laju trim saat tombol ditahan (per detik): sekitar 15 knot per detik pada kecepatan jelajah. */
const TRIM_RATE = 0.12;
/** Di bawah kecepatan ini (knot) stik memakai elevator penuh; di atasnya dikecilkan seperti stik yang makin berat. */
const FEEL_SPEED = 65, FEEL_MIN = 0.25;
/**
 * Pengali naik-turun stik menurut kecepatan. Tanpa gaya pegas, elevator makin kuat sebanding kuadrat kecepatan;
 * pengali ini membuat defleksi yang sama memberi beban g yang mirip di semua kecepatan.
 */
export const pitchFeel = (airspeedKt: number) => Math.max(FEEL_MIN, Math.min(1, (FEEL_SPEED / Math.max(airspeedKt, 1)) ** 2));
const GAMEPAD_ACTIONS: Record<number, string> = { 0: 'flapsDown', 2: 'flapsUp', 3: 'nextView', 9: 'pause', 8: 'map', 5: 'autopilot', 4: 'parkingBrake' };

export class InputManager {
  readonly onAction: (action: string) => void;
  readonly keys = new Set<string>();
  isEnabled = false;
  keyboard = { pitch: 0, roll: 0, yaw: 0 };
  heldTime = { pitch: 0, roll: 0, yaw: 0 };
  sensitivity: KeySensitivity = 'normal';
  /** Diisi oleh kontrol sentuh di dek bawah. */
  readonly touch = { pitch: 0, roll: 0, yaw: 0, brake: 0, isActive: false };
  readonly mouse = { isOn: false, pitch: 0, roll: 0 };
  private readonly padButtons: boolean[] = [];

  constructor(onAction: (action: string) => void) {
    this.onAction = onAction;
    window.addEventListener('keydown', (event) => this.#onKey(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('pointermove', (event) => {
      if (!this.mouse.isOn || event.pointerType !== 'mouse') return;
      this.mouse.roll = curve(clamp((event.clientX / innerWidth - 0.5) * 2.6, -1, 1));
      this.mouse.pitch = curve(clamp((event.clientY / innerHeight - 0.42) * 2.6, -1, 1));
    });
  }

  #onKey(event: KeyboardEvent) {
    if (event.target instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName) && event.code !== 'Escape') return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!this.isEnabled && event.code !== 'Escape') return;
    if (BROWSER_KEYS.test(event.code)) event.preventDefault();
    if (!event.repeat && PRESSED[event.code]) this.onAction(PRESSED[event.code]);
    this.keys.add(event.code);
  }

  #held(name: HeldAction) { return HELD[name].some((code) => this.keys.has(code)) ? 1 : 0; }

  /** Terapkan input ke kemudi. Dipanggil sekali per gambar. */
  apply(sim: Simulation, dt: number) {
    const { controls } = sim, { stick } = controls;
    // Tombol tidak langsung mentok, dan defleksinya mengecil saat pesawat cepat.
    const speed = sim.state.instruments.airspeedKt, isHold = sim.assists.attitudeHold;
    const feel = KEY_SENSITIVITY[this.sensitivity] ?? KEY_SENSITIVITY.normal, scaled = (limit: number) => Math.min(limit * feel.limit, 1);
    const ramp = isHold ? RAMP_HOLD : RAMP;
    // Batas naik-turun (bersama `pitchFeel`) menjaga beban sekitar 2,5 g saat jelajah; batas miring memberi laju guling sekitar 35°/detik seperti pesawat latih.
    this.#rampAxis('pitch', this.#held('pitchUp') - this.#held('pitchDown'), scaled(isHold ? 1 : 0.75), ramp.pitch * feel.ramp, dt);
    this.#rampAxis('roll', this.#held('rollRight') - this.#held('rollLeft'), scaled(isHold ? 1 : clamp(1.3 - speed / 200, 0.6, 1) * 0.85), ramp.roll * feel.ramp, dt);
    const yawDirection = this.#held('yawRight') - this.#held('yawLeft');
    // Di darat rudder juga roda depan, jadi tetap cepat; di udara bertahap dan lebih kecil saat cepat.
    if (sim.state.onGround) { this.heldTime.yaw = 0; this.keyboard.yaw = slew(this.keyboard.yaw, yawDirection, yawDirection === 0 ? 3.6 : 1.9, dt); }
    else this.#rampAxis('yaw', yawDirection, scaled(clamp(1.5 - speed / 70, 0.35, 1)), ramp.roll * feel.ramp, dt);

    const pad = this.#readGamepad(controls, dt);
    // Kursor juga dipakai menekan panel, jadi mouse tidak melawan autopilot.
    const mouse = this.mouse.isOn && !sim.state.autopilot.engaged ? { ...this.mouse, yaw: 0 } : { pitch: 0, roll: 0, yaw: 0 };
    const merge = (name: 'pitch' | 'roll' | 'yaw') => clamp(this.keyboard[name] + this.touch[name] + pad[name] + mouse[name], -1, 1);
    // Santai sudah membatasi sendiri lewat penahan sikap.
    stick.pitch = merge('pitch') * (isHold ? 1 : pitchFeel(speed)); stick.roll = merge('roll'); stick.yaw = merge('yaw');

    controls.throttle = clamp(controls.throttle + (this.#held('throttleUp') - this.#held('throttleDown')) * 0.55 * dt, 0, 1);
    controls.mixture = clamp(controls.mixture + (this.#held('mixtureUp') - this.#held('mixtureDown')) * 0.4 * dt, 0, 1);
    controls.trim = clamp(controls.trim + (this.#held('trimUp') - this.#held('trimDown')) * TRIM_RATE * dt, -1, 1);
    const both = Math.max(this.#held('brake'), this.touch.brake, pad.brake);
    controls.brakeLeft = slew(controls.brakeLeft, Math.max(both, this.#held('brakeLeft')), 2.5, dt);
    controls.brakeRight = slew(controls.brakeRight, Math.max(both, this.#held('brakeRight')), 2.5, dt);
  }

  /**
   * Kemudi keyboard bertambah menurut lama tombol ditahan (pelan di awal), lalu kembali cepat ke tengah saat dilepas.
   * @param direction -1, 0, atau 1
   * @param limit defleksi maksimum
   * @param seconds lama sampai batas
   */
  #rampAxis(name: 'pitch' | 'roll' | 'yaw', direction: number, limit: number, seconds: number, dt: number) {
    const value = this.keyboard[name];
    if (!direction) { this.heldTime[name] = 0; this.keyboard[name] = slew(value, 0, 3.6, dt); return; }
    // Menekan lagi saat kemudi belum kembali ke tengah: lanjutkan dari posisinya sekarang.
    if (this.heldTime[name] === 0 && Math.sign(value) === direction) this.heldTime[name] = seconds * Math.min(Math.abs(value) / limit, 1) ** (1 / RAMP_SHAPE);
    this.heldTime[name] += dt;
    const goal = direction * limit * Math.min(this.heldTime[name] / seconds, 1) ** RAMP_SHAPE;
    this.keyboard[name] = slew(value, goal, 3.6, dt);
  }

  #readGamepad(controls: Controls, dt: number) {
    const result = { pitch: 0, roll: 0, yaw: 0, brake: 0 };
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.axes.length >= 2);
    if (!pad) return result;
    result.roll = curve(pad.axes[0]); result.pitch = curve(pad.axes[1]); result.yaw = curve(pad.axes[2] ?? 0);
    const value = (i: number) => pad.buttons[i]?.value ?? 0;
    result.brake = value(1);
    controls.throttle = clamp(controls.throttle + (value(7) - value(6)) * 0.6 * dt, 0, 1);
    controls.trim = clamp(controls.trim + (value(13) - value(12)) * TRIM_RATE * dt, -1, 1);
    pad.buttons.forEach((button, i) => {
      if (button.pressed && !this.padButtons[i] && GAMEPAD_ACTIONS[i]) this.onAction(GAMEPAD_ACTIONS[i]);
      this.padButtons[i] = button.pressed;
    });
    return result;
  }

  reset() {
    this.keys.clear();
    this.keyboard = { pitch: 0, roll: 0, yaw: 0 };
    this.heldTime = { pitch: 0, roll: 0, yaw: 0 };
    Object.assign(this.touch, { pitch: 0, roll: 0, yaw: 0, brake: 0 });
  }
}
