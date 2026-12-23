/** Menu utama: pilih penerbangan, tingkat realisme, dan kualitas grafis. */
import { REALISM } from '../config/assists.ts';
import { SCENARIOS, START_PLACES } from '../config/scenarios.ts';
import { WEATHER } from '../config/weather.ts';
import { load, save } from '../core/storage.ts';
import { DAILY_ID, dailyChallenge, dateKey } from '../game/daily.ts';
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { QUALITY } from '../render/SceneRenderer.ts';
import { KEY_SENSITIVITY } from '../input/bindings.ts';
import { starIcons } from './badges.js';
import { $, el, segments } from './dom.js';

const isPhone = matchMedia('(pointer: coarse)').matches;
const DEFAULTS = { scenario: 'perdana', realism: isPhone ? 'santai' : 'standar', keys: 'normal', quality: isPhone ? 'low' : 'medium', free: { runway: 'WIHH 24', place: 'runway', weather: 'cerah', hour: 9, fuel: 40, passengers: 0 } };
const PLANE = 'M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z';
/** Ikon tiap misi: isi SVG 24×24 dan dua warna gradasi kotaknya. */
const ICONS = {
  perdana: { colors: ['#ffb341', '#ff6a3d'], svg: `<path d="M3 21h18" class="line"/><path d="${PLANE}" transform="rotate(50 12 12) scale(.82) translate(2.6 1)"/>` },
  mendarat: { colors: ['#5ec8ff', '#2f6bff'], svg: `<path d="M3 21h18" class="line"/><path d="${PLANE}" transform="rotate(130 12 12) scale(.82) translate(2.6 2)"/>` },
  'angin-samping': { colors: ['#7ee3b5', '#14a37f'], svg: '<path class="line" d="M3 8h10.5a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>' },
  'mesin-mati': { colors: ['#ff8a80', '#d6293b'], svg: '<path class="line" d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0"/>' },
  lintas: { colors: ['#c79bff', '#6a3df0'], svg: '<circle cx="5" cy="18" r="2.2"/><circle cx="19" cy="6" r="2.2"/><path class="line dash" d="M6.5 16.5C10 14 8 10 12 10s4-2 5.5-2.5"/>' },
  malam: { colors: ['#4b5a9c', '#141a3d'], svg: '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10z"/><path d="M17 3l.6 1.6L19 5l-1.4.5L17 7l-.6-1.5L15 5l1.4-.4z"/>' },
  bebas: { colors: ['#d8f06a', '#5bb83a'], svg: '<circle class="line" cx="12" cy="12" r="9"/><path d="M15.8 8.2 13.4 13.4 8.2 15.8 10.6 10.6z"/>' },
};
const LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z"/></svg>';
const ARROW = '<svg class="scribble-arrow" viewBox="0 0 60 40" aria-hidden="true"><path d="M4 6c14-4 34 2 42 22"/><path d="M38 24l8 5 2-9"/></svg>';

/** @param {string} id */
function missionIcon(id) {
  const { colors, svg } = ICONS[id] ?? ICONS.bebas;
  const tile = el('span', { className: 'mission-icon', 'aria-hidden': 'true' });
  tile.style.setProperty('--from', colors[0]); tile.style.setProperty('--to', colors[1]);
  tile.innerHTML = `<svg viewBox="0 0 24 24">${svg}</svg>`;
  return tile;
}

export const clock = (hour) => `${String(Math.floor(hour)).padStart(2, '0')}.${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;

export class Menu {
  /** @type {{scenario:string, realism:import('../config/assists.ts').RealismLevel, keys:import('../input/bindings.ts').KeySensitivity, quality:'low'|'medium'|'high', free:any}} */
  settings;

  /**
   * @param {import('../world/World.ts').World} world @param {import('../game/Progress.ts').Progress} progress
   * @param {{onPreview:(scenario:any)=>void, onQuality:(name:'low'|'medium'|'high')=>void, onFly:()=>void, onHelp:()=>void, onLogbook:()=>void}} events
   */
  constructor(world, progress, events) {
    this.root = $('#menu');
    this.events = events;
    this.progress = progress;
    this.world = world;
    const saved = load('settings', /** @type {any} */ ({}));
    this.settings = { ...DEFAULTS, ...saved, free: { ...DEFAULTS.free, ...saved.free } };
    if (!this.#isOpen(this.settings.scenario)) this.settings.scenario = progress.next ?? 'perdana';
    $('#daily').addEventListener('click', () => this.#pick(DAILY_ID, $('#daily')));
    this.#buildScenarios();
    this.#buildFree(world);

    const realism = segments(Object.entries(REALISM).map(([id, level]) => [id, level.label]), (id) => { this.settings.realism = id; this.#changed(); });
    const quality = segments(Object.entries(QUALITY).map(([id, level]) => [id, level.label]), (id) => { this.settings.quality = id; this.#changed(); events.onQuality(id); });
    const keys = segments(Object.entries(KEY_SENSITIVITY).map(([id, level]) => [id, level.label]), (id) => { this.settings.keys = id; this.#changed(); });
    $('#realism .segments').replaceWith(realism.node); $('#quality .segments').replaceWith(quality.node); $('#keys .segments').replaceWith(keys.node);
    this.realism = realism; this.quality = quality; this.keys = keys;
    $('#fly').addEventListener('click', () => events.onFly());
    $('#show-controls').addEventListener('click', () => events.onHelp());
    $('#logbook-button').addEventListener('click', () => events.onLogbook());
    $('#unlock-all').addEventListener('click', () => { progress.unlockAll(); this.refresh(); });
    $('#brief-toggle').addEventListener('change', (event) => save('briefing', event.target.checked));
    this.#changed();
  }

  #buildScenarios() {
    const order = (scenario) => (PATH.includes(scenario.id) ? PATH.indexOf(scenario.id) : PATH.length);
    this.scenarioButtons = [...SCENARIOS].sort((a, b) => order(a) - order(b)).map((scenario) => {
      const meta = el('small'), title = el('b', { textContent: scenario.name }), summary = el('span', { className: 'summary' });
      const note = el('em', { className: 'scribble' }, el('span'));
      note.insertAdjacentHTML('beforeend', ARROW);
      const lock = el('span', { className: 'lock-badge' }); lock.innerHTML = LOCK;
      const icon = missionIcon(scenario.id); icon.append(lock);
      const button = el('button', { type: 'button', role: 'radio', onclick: () => {
        this.#pick(scenario.id, button);
      } }, icon, title, meta, summary, note);
      $('#scenarios').append(button);
      return { scenario, button, meta, title, summary, note };
    });
  }

  /** @param {string} id */
  #isOpen(id) { return id === DAILY_ID ? this.progress.isDailyUnlocked : this.progress.isUnlocked(id); }

  /** Pilih misi; misi terkunci hanya bergoyang. @param {string} id @param {HTMLElement} button */
  #pick(id, button) {
    if (!this.#isOpen(id)) { button.classList.remove('nudge'); void button.offsetWidth; button.classList.add('nudge'); return; }
    this.settings.scenario = id; this.#changed(); this.events.onPreview(this.scenario);
  }

  /** Tantangan hari ini, dihitung ulang bila tanggal berganti. */
  get daily() {
    const key = dateKey(new Date());
    if (this.dailyCache?.date !== key) this.dailyCache = dailyChallenge(new Date(), this.world);
    return this.dailyCache;
  }

  #describeDaily() {
    const { progress } = this, daily = this.daily, card = $('#daily'), isLocked = !progress.isDailyUnlocked;
    const best = progress.dailyBest(daily.date), streak = progress.streak(daily.date);
    const day = new Date().toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
    card.setAttribute('aria-checked', String(this.settings.scenario === DAILY_ID));
    card.setAttribute('aria-disabled', String(isLocked));
    card.classList.toggle('locked', isLocked);
    card.replaceChildren(
      el('span', { className: 'daily-top' }, el('b', { textContent: 'Tantangan hari ini' }), el('span', { className: 'daily-streak', textContent: streak ? `🔥 ${streak} hari` : day })),
      isLocked
        ? el('span', { className: 'daily-text', textContent: 'Terbuka setelah dapat 1 bintang di Mendarat di Halim. Tiap hari ada bandara, cuaca, dan angin baru.' })
        : el('span', { className: 'daily-text', textContent: daily.summary }),
      isLocked ? '' : el('span', { className: 'daily-chips' }, ...daily.conditions.slice(1).map((item) => el('i', { textContent: item }))),
      isLocked ? '' : el('span', { className: 'daily-best', textContent: best === null ? 'Belum dimainkan hari ini' : `Nilai terbaik hari ini: ${best}` }),
    );
  }

  #buildFree(world) {
    const { free } = this.settings;
    const option = (value, label) => el('option', { value, textContent: label });
    for (const airport of world.airports) {
      const group = el('optgroup', { label: `${airport.name}, ${airport.city}` });
      for (const { low, high } of airport.runways) for (const end of [low, high]) group.append(option(`${airport.code} ${end.id}`, `${airport.code} landasan ${end.id}`));
      $('#free-runway').append(group);
    }
    $('#free-place').append(...Object.entries(START_PLACES).map(([id, label]) => option(id, label)));
    $('#free-weather').append(...Object.entries(WEATHER).map(([id, weather]) => option(id, weather.label)));
    for (const key of Object.keys(free)) {
      const field = $(`#free-${key}`);
      field.value = String(free[key]);
      if (field.type === 'range') field.addEventListener('input', () => { free[key] = Number(field.value); this.#describeFree(); });
      field.addEventListener('change', () => { free[key] = field.type === 'range' ? Number(field.value) : field.value; this.#changed(); this.events.onPreview(this.scenario); });
    }
  }

  #describeFree() {
    const { free } = this.settings;
    $('#free-hour-text').textContent = clock(free.hour);
    $('#free-fuel-text').textContent = `${free.fuel} gal`;
    $('#free-passengers-text').textContent = String(free.passengers);
  }

  #changed() {
    const { settings } = this;
    const { progress } = this, next = progress.next;
    for (const { scenario, button, meta, title, summary, note } of this.scenarioButtons) {
      const isLocked = !progress.isUnlocked(scenario.id), isPath = PATH.includes(scenario.id), best = progress.best(scenario.id);
      button.setAttribute('aria-checked', String(scenario.id === settings.scenario));
      button.setAttribute('aria-disabled', String(isLocked));
      button.classList.toggle('locked', isLocked);
      title.textContent = scenario.name;
      meta.replaceChildren(scenario.minutes ? `${scenario.minutes} menit` : '', isPath && !isLocked ? starIcons(progress.stars(scenario.id)) : '');
      const before = SCENARIOS.find((item) => item.id === progress.previous(scenario.id));
      summary.textContent = isLocked ? `Terkunci. Dapatkan 1 bintang di ${before?.name ?? 'misi sebelumnya'} dulu.` : best ? `${scenario.summary} Nilai terbaik ${best}.` : scenario.summary;
      note.hidden = scenario.id !== next;
      note.firstChild.textContent = progress.pathDone ? 'lanjut di sini!' : 'mulai di sini!';
    }
    $('#path-count').textContent = `${progress.pathDone}/${PATH.length} misi`;
    $('#path-stars').replaceChildren(starIcons(1, 1, 'stars solo'), ` ${progress.starTotal}/${PATH.length * MAX_STARS}`);
    $('#path-bar').style.setProperty('--done', `${(progress.starTotal / (PATH.length * MAX_STARS)) * 100}%`);
    $('#unlock-all').hidden = progress.isAllUnlocked;
    $('#free').hidden = settings.scenario !== 'bebas';
    this.#describeDaily();
    const picked = settings.scenario === DAILY_ID ? this.daily : this.scenarioButtons.find((item) => item.scenario.id === settings.scenario)?.scenario;
    $('#fly-sub').textContent = picked ? `${picked.name}${picked.minutes ? ` · ${picked.minutes} menit` : ''}` : '';
    this.#describeFree();
    this.realism?.set(settings.realism); this.quality?.set(settings.quality); this.keys?.set(settings.keys);
    $('#realism .note').textContent = REALISM[settings.realism].note;
    $('#keys .note').textContent = (KEY_SENSITIVITY[settings.keys] ?? KEY_SENSITIVITY.normal).note;
    save('settings', settings);
  }

  /** Misi terpilih, dengan pilihan terbang bebas sudah diterapkan. */
  get scenario() {
    if (this.settings.scenario === DAILY_ID) return this.daily;
    const scenario = SCENARIOS.find((item) => item.id === this.settings.scenario) ?? SCENARIOS[0];
    if (scenario.id !== 'bebas') return scenario;
    const { runway, place, weather, hour, fuel, passengers } = this.settings.free, [airport, id] = runway.split(' ');
    return { ...scenario, start: { place, airport, runway: id, throttle: place === 'final' ? 0.42 : place === 'air' ? 0.65 : 0 }, target: place === 'final' ? { airport, runway: id } : undefined, weather, hour, fuel, passengers };
  }

  /** Gambar ulang setelah kemajuan berubah. */
  refresh() { this.#changed(); }

  show(isVisible) {
    this.root.hidden = !isVisible;
    if (!isVisible) return;
    $('#brief-toggle').checked = load('briefing', true);
    $('#intro').open = !load('flown', false);
  }
}
