/** Saklar kokpit dan autopilot dalam satu laci. */
import { wrap360 } from '../core/math.ts';
import { engageAutopilot } from '../sim/autopilot.ts';
import { alignHeading } from '../sim/instruments.ts';
import { $, el, segments } from './dom.js';

const MAGNETOS = ['Magneto OFF', 'R', 'L', 'R+L'];
const TANKS = { left: 'Kiri', both: 'Ki+Ka', right: 'Kanan', off: 'BBM OFF' };
const pad = (n) => String(Math.round(n)).padStart(3, '0');

export class SystemsPanel {
  /** @param {()=>import('../sim/Simulation.ts').Simulation} getSim @param {(kind:import('../audio/AudioEngine.ts').SoundKind)=>void} onClick */
  constructor(getSim, onClick) {
    this.getSim = getSim;
    this.onClick = onClick;
    /** @type {Array<()=>void>} */
    this.bindings = [];
    const sw = (key) => [() => getSim().controls.switches[key], () => { const s = getSim().controls.switches; s[key] = !s[key]; }];
    const ap = () => getSim().state.autopilot, inst = () => getSim().state.instruments;
    $('#systems').append(
      this.#section('Autopilot', () => { const a = ap(); return a.engaged ? `${a.lateral} · ${a.vertical === 'ALT' ? `${a.targetAltitudeFt} kaki` : `${a.targetFpm} fpm`}` : 'OFF'; },
        this.#toggle('Autopilot', () => ap().engaged, () => this.toggleAutopilot()),
        this.#choice([['ROL', 'Datar'], ['HDG', 'Arah'], ['NAV', 'Tujuan']], () => ap().lateral, (v) => { ap().lateral = v; }),
        this.#stepper('Arah', () => pad(ap().headingBug || 360), [[-10, '−10'], [10, '+10']], (d) => { ap().headingBug = wrap360(ap().headingBug + d); }),
        this.#choice([['ALT', 'Tahan ketinggian'], ['VS', 'Laju naik']], () => ap().vertical, (v) => { ap().vertical = v; }),
        this.#stepper('Ketinggian', () => String(ap().targetAltitudeFt), [[-500, '−500'], [500, '+500']], (d) => { ap().targetAltitudeFt = Math.min(Math.max(ap().targetAltitudeFt + d, 500), 14000); }),
        this.#stepper('Laju', () => String(ap().targetFpm), [[-100, '−100'], [100, '+100']], (d) => { ap().targetFpm = Math.min(Math.max(ap().targetFpm + d, -1200), 1000); })),
      this.#section('Mesin dan bahan bakar', () => { const w = getSim().controls.switches; return `${MAGNETOS[w.magnetos]} · ${TANKS[w.fuelSelector]}`; },
        this.#choice([[0, 'OFF'], [1, 'R'], [2, 'L'], [3, 'R+L']], () => getSim().controls.switches.magnetos, (v) => { getSim().controls.switches.magnetos = v; }),
        this.#hold('Starter', 'Tahan', (isHeld) => { getSim().controls.switches.starter = isHeld; }),
        this.#slider('Campuran', () => getSim().controls.mixture, (v) => { getSim().controls.mixture = v; }),
        this.#toggle('Pompa bantu', ...sw('fuelPump')),
        this.#choice([['left', 'Kiri'], ['both', 'Ki+Ka'], ['right', 'Kanan'], ['off', 'OFF']], () => getSim().controls.switches.fuelSelector, (v) => { getSim().controls.switches.fuelSelector = v; })),
      this.#section('Listrik', () => { const w = getSim().controls.switches; return w.master ? (w.avionics ? 'Master · Avionik' : 'Master ON') : 'Master OFF'; }, this.#toggle('Master', ...sw('master')), this.#toggle('Alternator', ...sw('alternator')), this.#toggle('Avionik', ...sw('avionics')), this.#toggle('Lampu navigasi', ...sw('navLights'))),
      this.#section('Instrumen', () => `QNH ${inst().altimeterHpa}`,
        this.#stepper('QNH', () => String(inst().altimeterHpa), [[-1, '−1'], [1, '+1']], (d) => { inst().altimeterHpa += d; }),
        this.#toggle('Pemanas pitot', ...sw('pitotHeat')), this.#toggle('Statis cadangan', ...sw('alternateStatic')),
        el('div', { className: 'row' }, 'Indikator arah', el('button', { type: 'button', textContent: 'Cocokkan', onclick: () => { alignHeading(inst()); onClick('click'); } })),
        this.#toggle('Rem parkir', ...sw('parkingBrake'))),
    );
  }

  toggleAutopilot() {
    const { autopilot, instruments, surfaces, electrical } = this.getSim().state;
    if (autopilot.engaged) { autopilot.engaged = false; return; }
    if (!electrical.hasAvionics) return;
    if (!autopilot.headingBug) autopilot.headingBug = Math.round(instruments.headingDeg);
    if (Math.abs(autopilot.targetAltitudeFt - instruments.altitudeFt) > 6000 || autopilot.targetAltitudeFt === 2000) autopilot.targetAltitudeFt = Math.max(Math.round(instruments.altitudeFt / 100) * 100, 500);
    engageAutopilot(autopilot, instruments, -surfaces.elevator / 0.49);
  }

  /**
   * Bagian yang bisa dibuka-tutup dengan ringkasan status di judulnya.
   * Di layar sentuh hanya Autopilot yang terbuka di awal, dan membuka satu bagian menutup yang lain.
   * @param {string} title @param {()=>string} summarize @param {...HTMLElement} rows
   */
  #section(title, summarize, ...rows) {
    const status = el('span', { className: 'section-status' });
    this.bindings.push(() => { const text = summarize(); if (status.textContent !== text) status.textContent = text; });
    const isTouch = document.body.classList.contains('touch');
    const section = el('details', { open: !isTouch || title === 'Autopilot', ontoggle: () => {
      if (!section.open || !document.body.classList.contains('touch')) return;
      for (const other of $('#systems').querySelectorAll('details')) if (other !== section) other.open = false;
      section.scrollIntoView({ block: 'nearest' });
    } }, el('summary', {}, el('h3', { textContent: title }), status), ...rows);
    return section;
  }

  #toggle(name, read, flip) {
    const button = el('button', { type: 'button', className: 'switch', 'aria-label': name, onclick: () => { flip(); this.onClick('click'); this.refresh(); } });
    this.bindings.push(() => { const isOn = Boolean(read()); button.textContent = isOn ? 'ON' : 'OFF'; button.setAttribute('aria-pressed', String(isOn)); });
    return el('div', { className: 'row' }, name, button);
  }

  #choice(options, read, write) {
    const group = segments(options, (value) => { write(value); this.onClick('click'); this.refresh(); });
    this.bindings.push(() => group.set(read()));
    return group.node;
  }

  #stepper(name, read, steps, change) {
    const output = el('output');
    const buttons = steps.map(([delta, label]) => el('button', { type: 'button', textContent: label, 'aria-label': `${name} ${label}`, onclick: () => { change(delta); this.refresh(); } }));
    this.bindings.push(() => { output.textContent = read(); });
    return el('div', { className: 'row' }, name, el('div', { className: 'stepper' }, buttons[0], output, buttons[1]));
  }

  #slider(name, read, write) {
    const input = el('input', { type: 'range', min: '0', max: '1', step: '0.01', 'aria-label': name, id: 'mixture', oninput: () => write(Number(input.value)) });
    this.bindings.push(() => { if (document.activeElement !== input) input.value = String(read()); });
    return el('div', { className: 'row' }, name, input);
  }

  #hold(name, label, set) {
    const button = el('button', { type: 'button', textContent: label, className: 'switch', 'aria-label': name });
    button.addEventListener('pointerdown', () => { set(true); button.setAttribute('aria-pressed', 'true'); });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, () => { set(false); button.setAttribute('aria-pressed', 'false'); });
    return el('div', { className: 'row' }, name, button);
  }

  refresh() { for (const update of this.bindings) update(); }
}
