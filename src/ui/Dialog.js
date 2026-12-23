/** Lembar dialog untuk jeda, hasil pendaratan, dan kecelakaan. */
import { CONTROL_GUIDE, ESSENTIALS } from '../input/bindings.js';
import { $, el } from './dom.js';

export class Dialog {
  constructor() { this.root = $('#dialog'); }
  get isOpen() { return !this.root.hidden; }

  /** @param {{title:string, text?:string, body?:Node[], buttons:Array<[string, ()=>void]>, wide?:boolean}} content tombol pertama menjadi tombol utama */
  open({ title, text = '', body = [], buttons, wide = false }) {
    $('#dialog .sheet').classList.toggle('wide', wide);
    $('#dialog-title').textContent = title;
    $('#dialog-text').textContent = text;
    $('#dialog-body').replaceChildren(...body);
    $('#dialog-buttons').replaceChildren(...buttons.map(([label, act], i) => el('button', { type: 'button', textContent: label, className: i === 0 ? 'primary' : '', onclick: () => { this.close(); act(); } })));
    this.root.hidden = false;
    $('#dialog .sheet').scrollTop = 0;
    $('#dialog-buttons button').focus({ preventScroll: true });
  }
  close() { this.root.hidden = true; }
}

export function gradeList(result) {
  return [
    el('div', { className: 'score' }, String(result.total), el('small', { textContent: `dari 100, ${result.place}` })),
    el('ul', { className: 'grades' }, ...result.rows.map((row) => {
      const bar = el('i'); bar.style.setProperty('--part', `${row.max ? (row.points / row.max) * 100 : 0}%`);
      return el('li', {}, el('span', { textContent: row.label }), el('b', { textContent: row.value }), bar);
    })),
  ];
}
export const isTouchDevice = () => document.body.classList.contains('touch');

/** Pecah label seperti "A D / ← →" menjadi tombol terpisah; label kata seperti "Num 2" atau "Seret mouse" tetap utuh. */
const keyCaps = (label) => label.split(' / ').flatMap((choice, index) => {
  const parts = choice.split(' '), caps = parts.every((part) => part.length <= 2) ? parts : [choice];
  return [...(index ? [el('span', { className: 'key-or', textContent: '/' })] : []), ...caps.map((cap) => el('kbd', { textContent: cap }))];
});
const keyRows = (rows, className = 'keys') => el('dl', { className }, ...rows.map(([key, use]) => el('div', {}, el('dt', {}, ...keyCaps(key)), el('dd', { textContent: use }))));
const guideGroups = (groups) => groups.map(({ title, rows }) => el('section', { className: 'key-group' }, el('h3', { textContent: title }), keyRows(rows)));

/** Kontrol terpenting untuk perangkat yang sedang dipakai. */
export const essentialList = () => keyRows(ESSENTIALS[isTouchDevice() ? 'touch' : 'keyboard'], 'keys compact');

/** Semua kontrol: layar sentuh, atau keyboard ditambah gamepad. */
export function controlGuide() {
  if (isTouchDevice()) return [el('div', { className: 'guide' }, ...guideGroups(CONTROL_GUIDE.touch))];
  return [
    el('div', { className: 'guide' }, ...guideGroups(CONTROL_GUIDE.keyboard)),
    el('details', { className: 'guide-more' }, el('summary', { textContent: 'Memakai gamepad?' }), el('div', { className: 'guide' }, ...guideGroups(CONTROL_GUIDE.gamepad))),
  ];
}

/** Tips rudder manual untuk mode Realistis, sesuai perangkat. */
function rudderTips() {
  const tips = isTouchDevice()
    ? ['Saat lepas landas, pesawat menarik ke kiri. Geser bilah Rudder sedikit ke kanan supaya tetap lurus.', 'Saat memiringkan sayap, geser bilah Rudder searah supaya pesawat tidak tergelincir.']
    : ['Saat lepas landas, pesawat menarik ke kiri. Ketuk E (rudder kanan) berulang, jangan ditahan.', 'Saat memiringkan sayap, ketuk rudder searah: Q kiri, E kanan.'];
  return el('div', { className: 'brief-rudder' }, el('h3', { textContent: 'Mode Realistis: rudder manual' }), el('ul', {}, ...tips.map((tip) => el('li', { textContent: tip }))));
}

/**
 * Isi briefing sebelum terbang: urutan tugas, kontrol dasar, dan pilihan menyembunyikan briefing.
 * @param {{steps:Array<{text:string}>, conditions?:string[]}} scenario @param {(isOn:boolean)=>void} onToggle
 * @param {{isManualRudder?:boolean}} [options] `isManualRudder` menambah tips rudder untuk mode Realistis.
 */
export function briefing(scenario, onToggle, { isManualRudder = false } = {}) {
  const toggle = el('input', { type: 'checkbox', onchange: () => onToggle(!toggle.checked) });
  const mission = el('div', { className: 'brief-mission' });
  if (scenario.conditions) mission.append(el('ul', { className: 'conditions' }, ...scenario.conditions.map((item) => el('li', { textContent: item }))));
  if (scenario.steps.length) mission.append(el('h3', { textContent: 'Yang akan kamu lakukan' }), el('ol', { className: 'brief-steps' }, ...scenario.steps.map((step) => el('li', { textContent: step.text }))));
  else mission.append(el('p', { className: 'brief-free', textContent: 'Tidak ada tugas. Terbanglah ke mana saja. Buka Peta untuk memilih bandara tujuan.' }));
  const controls = el('div', { className: 'brief-controls' },
    el('h3', { textContent: 'Kontrol dasar' }), essentialList(),
    el('p', { className: 'brief-tip', textContent: 'Kotak tugas di atas layar selalu menunjukkan langkah berikutnya dan tombol yang dipakai.' }));
  if (isManualRudder) controls.append(rudderTips());
  return [el('div', { className: 'brief-grid' }, mission, controls, el('label', { className: 'brief-toggle' }, toggle, 'Jangan tampilkan briefing lagi'))];
}
