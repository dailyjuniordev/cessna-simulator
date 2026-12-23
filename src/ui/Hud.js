/** Angka utama, lampu peringatan, tugas berjalan, checklist, dan laci di atas pemandangan. */
import { CHECKLISTS } from '../config/checklists.js';
import { TASK_HINTS } from '../input/bindings.js';
import { VIEWS } from '../render/CameraRig.js';
import { windReport, windText } from '../sim/windReport.js';
import { $, el } from './dom.js';

/** Lama kotak tugas tampil penuh sebelum mengecil di layar sentuh. */
const TASK_FULL_MS = 6000;
/** Tombol toolbar yang disembunyikan di balik ⋯ pada HP tegak. */
const SECONDARY = ['systems', 'checklist', 'help'];
const setText = (node, value) => { if (node.textContent !== value) node.textContent = value; };

export class Hud {
  /** @param {(action:string)=>void} onAction */
  constructor(onAction) {
    this.root = $('#flight');
    this.fields = { speed: $('#r-speed'), altitude: $('#r-altitude'), heading: $('#r-heading'), climb: $('#r-climb'), wind: $('#r-wind'), windArrow: $('#r-wind-arrow'), windLabel: $('#r-wind-label'), windBox: $('#r-wind-box') };
    this.drawers = { map: $('#map'), systems: $('#systems'), checklist: $('#checklist') };
    this.elapsed = 0;
    this.alertUntil = 0;
    this.chipKey = '';
    this.root.addEventListener('click', (event) => {
      const button = /** @type {HTMLElement} */ (event.target).closest('[data-action]');
      if (!button) return;
      const action = /** @type {HTMLElement} */ (button).dataset.action ?? '';
      if (action === 'more') { this.#expandToolbar(!$('#toolbar').classList.contains('expanded')); return; }
      if (button.closest('#toolbar')) this.#expandToolbar(false);
      onAction(action);
    });
    $('#task').addEventListener('click', () => this.#collapseTask(!$('#task').classList.contains('collapsed')));
  }

  show(isVisible) { this.root.hidden = !isVisible; if (!isVisible) this.closeDrawers(); }

  toggleDrawer(name) {
    const isOpen = this.drawers[name].hidden;
    this.closeDrawers();
    this.drawers[name].hidden = !isOpen;
    $(`#toolbar [data-action="${name}"]`).setAttribute('aria-pressed', String(isOpen));
    $('#more-button').classList.toggle('holds-open', isOpen && SECONDARY.includes(name));
    this.checklistKey = '';
  }
  closeDrawers() {
    for (const [name, drawer] of Object.entries(this.drawers)) { drawer.hidden = true; $(`#toolbar [data-action="${name}"]`).setAttribute('aria-pressed', 'false'); }
    $('#more-button').classList.remove('holds-open');
  }

  /** Kokpit memakai panel instrumen; tampilan luar memakai angka di atas. */
  /** @param {string} id @param {boolean} isRealistic @param {boolean} showInstruments panel ringkas di kamera luar */
  setView(id, isRealistic, showInstruments) {
    const isCockpit = id === 'cockpit';
    setText($('#view-button'), VIEWS.find((view) => view.id === id)?.label ?? '');
    $('#deck').classList.toggle('has-panel', isCockpit);
    $('#deck').classList.toggle('compact', !isCockpit && showInstruments);
    $('#instruments-button').hidden = isCockpit;
    $('#instruments-button').setAttribute('aria-pressed', String(showInstruments));
    $('#readout').hidden = id === 'cockpit' && isRealistic;
  }

  /** Toolbar HP tegak: tombol jarang dipakai muncul lewat tombol ⋯. @param {boolean} isOpen */
  #expandToolbar(isOpen) {
    $('#toolbar').classList.toggle('expanded', isOpen);
    $('#more-button').setAttribute('aria-expanded', String(isOpen));
  }

  /** Kotak tugas mengecil jadi satu baris; ketuk untuk membuka lagi. Hanya di layar sentuh. @param {boolean} isCollapsed */
  #collapseTask(isCollapsed) {
    clearTimeout(this.collapseTimer);
    const isTouch = document.body.classList.contains('touch');
    $('#task').classList.toggle('collapsed', isTouch && isCollapsed);
    if (isTouch && !isCollapsed) this.collapseTimer = setTimeout(() => $('#task').classList.add('collapsed'), TASK_FULL_MS);
  }

  setTask(step, index, count) {
    $('#task').hidden = !step;
    this.#collapseTask(false);
    if (step && SECONDARY.includes(step.action)) this.#expandToolbar(true);
    for (const node of document.querySelectorAll('.hint')) node.classList.remove('hint');
    if (!step) return;
    $('#task-text').textContent = step.text;
    $('#task-count').textContent = `${index + 1} dari ${count}`;
    const hint = TASK_HINTS[step.action]?.[document.body.classList.contains('touch') ? 'touch' : 'keyboard'];
    $('#task-keys').hidden = !hint;
    $('#task-keys').textContent = hint ?? '';
    if (step.action) for (const node of document.querySelectorAll(`[data-focus~="${step.action}"], #toolbar [data-action="${step.action}"]`)) node.classList.add('hint');
  }

  alert(message, seconds = 3.5) {
    const node = $('#alert');
    node.textContent = message; node.hidden = false;
    this.alertUntil = performance.now() + seconds * 1000;
  }

  update(sim, nav, timeScale, dt) {
    if (!$('#alert').hidden && performance.now() > this.alertUntil) $('#alert').hidden = true;
    this.elapsed += dt;
    if (this.elapsed < 0.1) return;
    this.elapsed = 0;
    const { instruments: inst } = sim.state;
    setText(this.fields.speed, String(Math.round(inst.airspeedKt)));
    setText(this.fields.altitude, (Math.round(inst.altitudeFt / 10) * 10).toLocaleString('id-ID'));
    setText(this.fields.heading, String(Math.round(inst.headingDeg) % 360).padStart(3, '0'));
    const climb = Math.round(inst.verticalSpeedFpm / 50) * 50;
    setText(this.fields.climb, `${climb > 0 ? '▲' : climb < 0 ? '▼' : ''}${Math.abs(climb)}`);
    this.fields.climb.dataset.trend = climb > 100 ? 'up' : climb < -100 ? 'down' : '';
    this.#updateWind(sim);
    this.#updateChips(sim, nav, timeScale);
    if (!this.drawers.checklist.hidden) this.#updateChecklist(sim, nav);
  }

  /** Layar HP (sempit atau pendek) memakai teks ringkas supaya baris angka di atas tetap muat. */
  #isCompact() { return innerWidth <= 520 || (document.body.classList.contains('touch') && innerHeight <= 600); }

  /** Angin di HUD. Layar HP cukup menampilkan kecepatan; panah selalu relatif terhadap hidung pesawat. */
  #updateWind(sim) {
    const wind = windReport(sim), isNarrow = this.#isCompact();
    setText(this.fields.wind, wind.kt < 0.5 ? (isNarrow ? '0' : 'Tenang') : isNarrow ? String(Math.round(wind.kt)) : windText(wind));
    // Di layar HP teks "G.." tidak muat, jadi hembusan ditandai lewat label dan warna.
    const isGustMark = isNarrow && wind.gustKt > 0;
    this.fields.windBox.classList.toggle('gusty', isGustMark);
    setText(this.fields.windLabel, isGustMark ? 'Hembus' : 'Angin');
    this.fields.windBox.setAttribute('aria-label', wind.kt < 0.5 ? 'Angin tenang' : `Angin ${windText(wind)}${wind.gustKt > 0 ? ', berhembus' : ''}`);
    this.fields.windArrow.hidden = wind.kt < 0.5;
    const toward = Math.round(wind.fromDeg + 180 - sim.state.instruments.headingDeg);
    if (this.windAngle !== toward) { this.windAngle = toward; this.fields.windArrow.style.transform = `rotate(${toward}deg)`; }
  }

  #updateChips(sim, nav, timeScale) {
    const { state, controls } = sim, { engine, electrical, fuel, autopilot, instruments } = state;
    const list = [];
    /** @param {string} label @param {''|'warn'|'caution'|'active'|'nav'} [level] */
    const add = (label, level = '') => list.push([label, level]);
    if (instruments.isStallWarning && !state.onGround) add('STALL', 'warn');
    if (!engine.running) add('Mesin mati', 'warn');
    else if (engine.oilPressure < 20) add('Tekanan oli', 'warn');
    if (electrical.hasPower && electrical.volts < 24.5) add('Volt rendah', 'caution');
    if (Math.min(fuel.left, fuel.right) < 5) add('Bahan bakar tipis', 'caution');
    if (instruments.vacuum < 3 && engine.running && engine.rpm > 900) add('Vakum', 'caution');
    if (instruments.airspeedKt > 163) add('Terlalu cepat', 'warn');
    if (controls.flapDetent > 0 && instruments.airspeedKt > (controls.flapDetent === 1 ? 110 : 85) + 3) add('Flap: kurangi kecepatan', 'caution');
    if (controls.switches.parkingBrake) add('Rem parkir', !state.onGround || controls.throttle > 0.3 ? 'warn' : '');
    if (controls.flapDetent) add(`Flap ${controls.flapDetent * 10}°`);
    if (autopilot.engaged) add(`AP ${autopilot.lateral} ${autopilot.vertical}`, 'active');
    if (nav.name) add(`${nav.name}: ${nav.distanceNm.toFixed(1)} NM${nav.minutes && nav.minutes < 200 ? `, ${Math.ceil(nav.minutes)} mnt` : ''}`, 'nav');
    if (nav.name && nav.distanceNm < 8) {
      const wind = windReport(sim, nav.courseDeg), limit = sim.aircraft.limits.crosswindKt;
      if (wind.kt >= 0.5) {
        const along = wind.headKt >= -0.5 ? `haluan ${Math.round(Math.max(wind.headKt, 0))}` : `buritan ${Math.round(-wind.headKt)}`;
        const across = wind.crossSide ? ` · samping ${wind.crossSide} ${Math.round(wind.crossKt)}` : '';
        add(`${this.#isCompact() ? 'Landasan' : 'Angin landasan'}: ${along}${across} kt${wind.crossKt > limit ? ` (batas ${limit})` : ''}`, wind.crossKt > limit || wind.headKt < -5 ? 'warn' : wind.crossKt > limit * 0.66 || wind.headKt < -0.5 ? 'caution' : '');
      }
    }
    if (timeScale > 1) add(`Waktu ${timeScale}×`, 'active');
    const key = list.join('|');
    if (key === this.chipKey) return;
    this.chipKey = key;
    $('#chips').replaceChildren(...list.map(([label, level]) => el('span', { textContent: label, className: level })));
  }

  #updateChecklist(sim, nav) {
    const list = CHECKLISTS.find((item) => item.phase({ sim, nav })) ?? CHECKLISTS[0];
    const states = list.items.map((item) => item.ok(sim));
    const key = list.name + states.join();
    if (key === this.checklistKey) return;
    this.checklistKey = key;
    const done = states.filter(Boolean).length;
    const rows = list.items.map((item, i) => el('li', { className: states[i] ? 'ok' : '' }, item.label, el('span', { textContent: item.want })));
    this.drawers.checklist.replaceChildren(el('h3', {}, list.name, el('span', { className: 'check-count', textContent: `${done}/${rows.length}` })), el('ul', {}, ...rows));
    // Laci pendek (HP): tampilkan sebanyak mungkin butir yang belum beres, dengan butir pertama tetap terlihat.
    const pending = rows.filter((_, i) => !states[i]);
    pending.at(-1)?.scrollIntoView({ block: 'nearest' });
    pending[0]?.scrollIntoView({ block: 'nearest' });
  }
}
