/**
 * Pengatur permainan: menghubungkan simulasi, tampilan, input, suara, dan aturan misi.
 * Tidak ada fisika atau gambar di sini.
 */
import { AudioEngine } from '../audio/AudioEngine.ts';
import { WALET_180 } from '../config/aircraft.ts';
import { REALISM } from '../config/assists.ts';
import { WEATHER } from '../config/weather.ts';
import type { Weather } from '../config/weather.ts';
import type { Scenario } from '../config/scenarios.ts';
import type { ViewId } from '../render/CameraRig.ts';
import type { SimEvent, SimSnapshot } from '../sim/Simulation.ts';
import { FixedLoop } from '../core/FixedLoop.ts';
import { Store } from '../core/Store.ts';
import { readUiState } from './uiState.ts';
import { FlightSetup } from './FlightSetup.ts';
import type { Settings } from './FlightSetup.ts';
import type { DrawerName, UiState } from './uiState.ts';
import type { ScenarioStep } from '../config/scenarios.ts';
import { RudderCoach } from './RudderCoach.ts';
import { InputManager } from '../input/InputManager.ts';
import { TouchControls } from '../input/TouchControls.ts';
import { SceneRenderer } from '../render/SceneRenderer.ts';
import { Simulation } from '../sim/Simulation.ts';
import { alignHeading } from '../sim/instruments.ts';
import { WindField } from '../sim/WindField.ts';
import { load, save } from '../core/storage.ts';
import { isTouchDevice } from '../core/device.ts';
import { DialogController } from './DialogController.ts';
import { toggleAutopilot } from './systems.ts';
import type { DialogPart } from './DialogController.ts';
import { InstrumentPanel } from '../ui/InstrumentPanel.js';
import { MiniMap } from '../ui/MiniMap.js';
import { $ } from '../ui/dom.js';
import { LandingJudge } from './LandingJudge.ts';
import { Navigation } from './Navigation.ts';
import { DAILY_ID } from './daily.ts';
import { PATH, Progress, starsFor } from './Progress.ts';
import { SCENARIOS } from '../config/scenarios.ts';
import { ScenarioRunner, resolveStart } from './ScenarioRunner.ts';
import type { World } from '../world/World.ts';

const PHYSICS_HZ = 120, TIME_SCALES = [1, 2, 4];
/** Ruang untuk label status dan kotak tugas yang sudah mengecil (px). */
const TASK_ROOM = 70;
/** Jeda sebelum pratinjau terbang bebas dibangun ulang saat isian digeser (ms). */
const PREVIEW_DELAY = 250;
/** Jeda antar kiriman keadaan ke antarmuka React (detik). */
const UI_INTERVAL = 0.1;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Data polos untuk melanjutkan penerbangan setelah halaman diperbarui. */
export interface GameSnapshot { settings: Settings; sim: SimSnapshot; step: number; elapsed: number; view: ViewId }

type FlightOutcome = 'step' | 'finished' | 'stopped';

export class Game {
  readonly world: World;
  mode: 'menu' | 'flying' | 'over' = 'menu';
  readonly input: InputManager;
  readonly progress: Progress;
  readonly setup: FlightSetup;
  readonly view: SceneRenderer;
  readonly audio: AudioEngine;
  readonly navigation: Navigation;
  readonly judge: LandingJudge;
  readonly dialog = new DialogController();
  readonly panel: InstrumentPanel;
  readonly map: MiniMap;
  readonly touch: TouchControls;
  readonly loop: FixedLoop;
  scenario: Scenario;
  weather: Weather;
  sim: Simulation;
  runner: ScenarioRunner;
  rudderCoach: RudderCoach;
  showInstruments: boolean;
  /** Di HP mendatar instrumen ringkas menutup pesawat, jadi mati dulu; pilihan ini tidak disimpan. */
  showInstrumentsLandscape = false;
  isLandscapeTouch: boolean;
  fps = 60;
  sinceAdapt = 0;
  readonly ui: Store<UiState>;
  private sincePublish = 0;
  /** Laci yang terbuka di samping layar. */
  drawer: DrawerName | null = null;
  /** Langkah misi yang sedang ditampilkan di kotak tugas. */
  task: { step: ScenarioStep; index: number; count: number } | null = null;
  alert: { text: string; id: number } | null = null;
  private alertUntil = 0;
  private previewTimer = 0;

  constructor(world: World) {
    this.world = world;
    this.input = new InputManager((action) => this.act(action));
    this.progress = new Progress();
    this.setup = new FlightSetup(world, this.progress);
    this.view = new SceneRenderer($('#view'), world, this.setup.settings.quality);
    this.audio = new AudioEngine();
    this.navigation = new Navigation(world);
    this.judge = new LandingJudge(world);
    this.panel = new InstrumentPanel($('#panel'), WALET_180);
    this.map = new MiniMap($('#map-canvas'), world, (code) => { this.navigation.setTarget(code, undefined, this.weather.windFromDeg); this.showAlert(`Tujuan: ${code}`, 1.8); });
    this.touch = new TouchControls($('#deck'), this.input, () => (this.mode === 'flying' ? this.sim : null));
    this.prepare(this.setup.scenario);
    this.loop = new FixedLoop({ hz: PHYSICS_HZ, step: (dt) => this.#step(dt), render: (dt) => this.#render(dt) });
    this.loop.isPaused = true;
    this.showInstruments = load('instruments', true);
    this.isLandscapeTouch = this.#isLandscapeTouch();
    this.ui = new Store(readUiState(this));
    this.#bindView();
    this.layout();
  }

  /** Susun simulasi dan pemandangan untuk satu misi; dipakai menu dan awal penerbangan. */
  prepare(scenario: Scenario) {
    this.scenario = scenario;
    this.weather = typeof scenario.weather === 'string' ? WEATHER[scenario.weather] : scenario.weather;
    this.world.isWet = this.weather.rain > 0.3;
    this.sim = new Simulation({ aircraft: WALET_180, terrain: this.world, wind: new WindField(this.weather), assists: REALISM[this.setup.settings.realism], start: resolveStart(this.world, scenario) });
    this.sim.controls.throttle = scenario.start.throttle ?? 0;
    for (let i = 0; i < 40; i++) if (this.sim.state.onGround) this.sim.step(1 / PHYSICS_HZ); // suspensi mengendap
    this.sim.takeEvents();
    this.navigation.setTarget(scenario.target?.airport ?? null, scenario.target?.runway);
    this.navigation.update(this.sim);
    this.runner = new ScenarioRunner(scenario);
    this.rudderCoach = new RudderCoach(isTouchDevice() ? 'touch' : 'keyboard');
    this.judge.reset();
    this.map.trail = [];
    this.view.setConditions(scenario.hour, this.weather);
    this.view.rig.setView('chase');
    this.view.prepare(this.sim);
  }

  /** `brief` menampilkan briefing misi bila pemain belum mematikannya. */
  fly({ brief = true }: { brief?: boolean } = {}) {
    clearTimeout(this.previewTimer);
    this.prepare(this.setup.scenario);
    save('flown', true);
    this.progress.startFlight();
    this.audio.start();
    this.input.reset();
    this.input.sensitivity = this.setup.settings.keys;
    this.mode = 'flying';
    this.input.isEnabled = true;
    $('#flight').hidden = false;
    this.loop.timeScale = 1; this.loop.isPaused = false;
    this.#setView(this.#startView());
    this.#setTask(0);
    if (this.scenario.start.place === 'cold') { this.#toggleDrawer('checklist'); this.showAlert('Mesin mati. Ikuti checklist, saklar ada di Sistem', 6); }
    if (brief && load('briefing', true)) this.#brief();
  }

  /** Di HP tegak, misi yang mulai di udara memakai kamera belakang: kokpit terlalu sempit untuk melihat landasan. */
  #startView() {
    const isPhonePortrait = document.body.classList.contains('touch') && innerWidth < innerHeight && innerWidth <= 760;
    return isPhonePortrait && this.scenario.target && this.scenario.start.place !== 'runway' ? 'chase' : 'cockpit';
  }

  #brief() {
    this.loop.isPaused = true;
    this.dialog.open({
      title: this.scenario.name, text: this.scenario.summary, wide: true,
      body: [{ type: 'briefing', scenario: this.scenario, isManualRudder: this.sim.assists.autoRudder === 0 }],
      buttons: [['Mulai terbang', () => this.#resume()], ['Kembali ke menu', () => this.toMenu()]],
    });
  }

  /** Panduan semua kontrol. Dari menu cukup ditutup; saat terbang, waktu berhenti selama dibuka. */
  showControls(back?: () => void) {
    const isFlying = this.mode === 'flying';
    if (isFlying) this.loop.isPaused = true;
    const label = back ? 'Kembali' : isFlying ? 'Lanjut terbang' : 'Tutup';
    this.dialog.open({
      title: 'Kontrol', wide: true,
      text: isTouchDevice() ? 'Kontrol ada di bagian bawah layar.' : 'Keyboard, dengan pilihan gamepad di bawah. Tombol yang sedang dibutuhkan juga tertulis di kotak tugas.',
      body: [{ type: 'controls' }],
      buttons: [[label, () => { if (back) back(); else if (isFlying) this.#resume(); }]],
    });
  }

  /** Buku log pilot dari menu. */
  showLogbook() {
    this.dialog.open({
      title: 'Buku log pilot', wide: true, text: 'Catatan semua penerbanganmu di perangkat ini.',
      body: [{ type: 'logbook' }], buttons: [['Tutup', () => {}]],
    });
  }

  toMenu() {
    this.progress.save();
    this.setup.progressChanged();
    this.mode = 'menu';
    this.dialog.close();
    this.input.isEnabled = false;
    this.loop.isPaused = true;
    $('#flight').hidden = true;
    this.#closeDrawers();
    this.prepare(this.setup.scenario);
    this.layout();
  }

  /** Ubah pilihan menu. Grafis langsung dibangun ulang; isian terbang bebas menunggu sampai berhenti digeser. */
  configure(patch: Partial<Settings>) {
    const before = this.setup.settings;
    this.setup.update(patch);
    if (patch.quality && patch.quality !== before.quality) { this.view.setQuality(patch.quality); this.prepare(this.setup.scenario); return; }
    if (patch.free) {
      clearTimeout(this.previewTimer);
      this.previewTimer = window.setTimeout(() => { if (this.mode === 'menu') this.prepare(this.setup.scenario); }, PREVIEW_DELAY);
    }
  }

  /** Pilih misi di menu. Mengembalikan false bila misi masih terkunci. */
  pick(id: string) {
    if (!this.setup.isOpen(id)) return false;
    this.setup.update({ scenario: id });
    this.prepare(this.setup.scenario);
    return true;
  }

  unlockAll() { this.progress.unlockAll(); this.setup.progressChanged(); }

  /** Perintah dari tombol, keyboard, atau gamepad. */
  act(action: string) {
    if (this.mode === 'menu' && action === 'pause' && this.dialog.isOpen) { this.dialog.close(); return; }
    if (this.mode !== 'flying' || (this.dialog.isOpen && action !== 'pause')) return;
    const { controls, state } = this.sim, { switches } = controls;
    if (action.startsWith('view:')) { this.#setView(action.slice(5) as ViewId); return; }
    switch (action) {
      case 'nextView': this.view.rig.next(); this.#setView(this.view.rig.view); break;
      case 'flapsDown': controls.flapDetent = Math.min(controls.flapDetent + 1, 3); this.audio.play('click'); break;
      case 'flapsUp': controls.flapDetent = Math.max(controls.flapDetent - 1, 0); this.audio.play('click'); break;
      case 'trimUp': controls.trim = Math.min(controls.trim + 0.05, 1); break;
      case 'trimDown': controls.trim = Math.max(controls.trim - 0.05, -1); break;
      case 'parkingBrake': switches.parkingBrake = !switches.parkingBrake; this.audio.play('click'); break;
      case 'autopilot': toggleAutopilot(this.sim); this.showAlert(state.autopilot.engaged ? 'Autopilot menyala' : 'Autopilot mati', 1.6); break;
      case 'alignHeading': alignHeading(state.instruments); break;
      case 'map': case 'systems': case 'checklist': this.#toggleDrawer(action); break;
      case 'mouseYoke': this.input.mouse.isOn = !this.input.mouse.isOn; this.showAlert(this.input.mouse.isOn ? 'Kemudi mengikuti mouse' : 'Kemudi mouse mati', 1.6); break;
      case 'timeScale': this.loop.timeScale = TIME_SCALES[(TIME_SCALES.indexOf(this.loop.timeScale) + 1) % TIME_SCALES.length]; break;
      case 'pause': this.dialog.isOpen ? this.#resume() : this.#pause(); break;
      case 'help': this.showControls(); break;
      case 'instruments':
        if (this.isLandscapeTouch) this.showInstrumentsLandscape = !this.showInstrumentsLandscape;
        else { this.showInstruments = !this.showInstruments; save('instruments', this.showInstruments); }
        this.#setView(this.view.rig.view); break;
    }
  }

  /** Kokpit memakai panel instrumen; kamera luar memakai angka di atas, dengan panel ringkas bila dinyalakan. */
  #setView(id: ViewId) {
    this.view.rig.setView(id);
    const deck = $('#deck'), isCockpit = id === 'cockpit';
    deck.classList.toggle('has-panel', isCockpit);
    deck.classList.toggle('compact', !isCockpit && this.instrumentsOn);
    this.#refreshUi();
    this.layout();
  }

  #toggleDrawer(name: DrawerName) {
    const isOpen = this.drawer !== name;
    this.#closeDrawers();
    if (!isOpen) return;
    this.drawer = name;
    if (name === 'map') $('#map').hidden = false;
    this.#refreshUi();
  }

  #closeDrawers() {
    this.drawer = null;
    $('#map').hidden = true;
    this.#refreshUi();
  }

  /** Tampilkan langkah misi ke-`index`, atau sembunyikan kotak tugas. Kontrol yang dibutuhkan diberi tanda. */
  #setTask(index: number | null) {
    const step = index === null ? null : this.runner.step;
    this.task = step ? { step, index, count: this.scenario.steps.length } : null;
    for (const node of document.querySelectorAll('#deck .hint')) node.classList.remove('hint');
    if (step?.action) for (const node of document.querySelectorAll(`#deck [data-focus~="${step.action}"]`)) node.classList.add('hint');
    this.#refreshUi();
  }

  /** Ubah saklar atau autopilot dari panel Sistem, lalu perbarui antarmuka saat itu juga. */
  readonly operate = (change: (sim: Simulation) => void, { sound = true } = {}) => {
    change(this.sim);
    if (sound) this.audio.play('click');
    this.ui.set(readUiState(this));
  };

  /** Pesan singkat di tengah atas layar. */
  showAlert(text: string, seconds = 3.5) {
    this.alert = { text, id: (this.alert?.id ?? 0) + 1 };
    this.alertUntil = performance.now() + seconds * 1000;
    this.#refreshUi();
  }

  /** Kirim keadaan ke React pada gambar berikutnya, tanpa menunggu jadwal 10 kali per detik. */
  #refreshUi() { this.sincePublish = UI_INTERVAL; }

  #pause() {
    this.loop.isPaused = true;
    this.progress.save();
    const speed = this.loop.timeScale;
    this.dialog.open({
      title: 'Jeda', text: this.scenario.name, body: [{ type: 'essentials' }],
      buttons: [
        ['Lanjut terbang', () => this.#resume()],
        ['Semua kontrol', () => this.showControls(() => this.#pause())],
        [`Percepat waktu: ${speed}×`, () => { this.act('timeScale'); this.#pause(); }],
        [this.audio.isMuted ? 'Suara: mati' : 'Suara: hidup', () => { this.audio.isMuted = !this.audio.isMuted; this.#pause(); }],
        ['Ulangi', () => this.fly({ brief: false })], ['Menu utama', () => this.toMenu()],
      ],
    });
  }
  #resume() { this.dialog.close(); this.loop.isPaused = false; }

  #step(dt: number) {
    if (this.mode !== 'flying') return;
    this.sim.step(dt);
    if (!this.sim.state.onGround) this.progress.addAirborne(dt);
    this.judge.track(this.sim);
    this.navigation.update(this.sim);
    for (const event of this.sim.takeEvents()) this.#onEvent(event);
    const tip = this.rudderCoach.update(this.sim, dt);
    if (tip) this.showAlert(tip, 6);
    const outcome = this.mode === 'flying' ? this.runner.update(this.sim, this.navigation.reading, dt) : null;
    if (outcome) this.#onOutcome(outcome);
  }

  #onEvent(event: SimEvent) {
    if (event.type === 'touchdown') {
      this.judge.touchdown(this.sim, event);
      this.audio.play('chirp', 0.8); this.audio.play('thump', Math.min(event.fpm / 400, 1.5));
      this.showAlert(`Menyentuh pada ${Math.round(event.fpm)} kaki/menit`);
      this.sim.state.autopilot.engaged = false;
    } else if (event.type === 'crash') {
      this.audio.play('crash');
      this.progress.crash();
      const outcome = this.#isMission && !this.runner.isFinished ? { stars: 0, gained: 0, unlocked: null as string | null } : null;
      this.#finish({ title: 'Kecelakaan', text: `${event.reason}.`, body: [{ type: 'rewards', outcome }] });
    }
  }

  #onOutcome(outcome: FlightOutcome) {
    const { steps } = this.scenario;
    if (outcome === 'step') { this.#setTask(this.runner.index); return; }
    this.#setTask(null);
    if (outcome === 'finished') {
      this.loop.isPaused = true;
      const done = this.progress.complete(this.scenario.id, { stars: 3 });
      this.setup.progressChanged();
      this.dialog.open({ title: 'Pelajaran selesai', text: this.scenario.finish, body: [{ type: 'rewards', outcome: done, unlockedName: this.#name(done.unlocked) }], buttons: [['Terus terbang', () => this.#resume()], ['Menu utama', () => this.toMenu()]] });
      return;
    }
    const result = this.judge.result();
    if (!result) return;
    const isNewStamp = this.progress.landed(result);
    const target = this.scenario.target, isOnTarget = Boolean(target && result.isOnRunway && result.code === target.airport);
    const stampName = isNewStamp ? this.world.airport(result.code)?.name : undefined;
    if (this.scenario.id === DAILY_ID) {
      const daily = isOnTarget ? this.progress.recordDaily(this.scenario.date, result.total) : null;
      this.setup.progressChanged();
      const text = !daily ? 'Mendarat di landasan tujuan untuk mencatat nilai hari ini.' : daily.isBest ? 'Nilai terbaikmu hari ini.' : `Nilai terbaik hari ini tetap ${this.progress.dailyBest(this.scenario.date)}.`;
      this.#finish({ title: result.verdict, text, body: [{ type: 'rewards', outcome: null, stampName, streak: daily?.isNewDay ? daily.streak : 0 }, { type: 'grades', result }], canContinue: true });
      return;
    }
    const done = this.progress.complete(this.scenario.id, { stars: this.#isMission && isOnTarget ? starsFor(result.total) : 0, score: result.total });
    this.setup.progressChanged();
    const rewards: DialogPart = { type: 'rewards', outcome: this.#isMission && target ? done : null, unlockedName: this.#name(done.unlocked), stampName };
    this.#finish({ title: result.verdict, text: done.isBest ? 'Nilai terbaikmu untuk penerbangan ini.' : '', body: [rewards, { type: 'grades', result }], canContinue: true });
  }

  /** Misi jalur belajar (bukan terbang bebas) yang memberi bintang. */
  get #isMission() { return PATH.includes(this.scenario.id); }
  #name(id: string | null) { return SCENARIOS.find((item) => item.id === id)?.name; }

  #finish({ title, text, body = [], canContinue = false }: { title: string; text: string; body?: DialogPart[]; canContinue?: boolean }) {
    this.loop.isPaused = true;
    this.mode = 'over';
    this.input.isEnabled = false;
    if (!canContinue) this.view.rig.setView('chase');
    const buttons: Array<[string, () => void]> = [['Ulangi', () => this.fly({ brief: false })], ['Menu utama', () => this.toMenu()]];
    if (canContinue) buttons.splice(1, 0, ['Terus terbang', () => { this.mode = 'flying'; this.input.isEnabled = true; this.loop.isPaused = false; }]);
    this.dialog.open({ title, text, body, buttons });
  }

  #render(dt: number) {
    const isFlying = this.mode === 'flying' && !this.loop.isPaused;
    if (isFlying) this.input.apply(this.sim, dt);
    if (this.mode === 'menu' && !reducedMotion) this.view.rig.look.yaw += dt * 0.06;
    this.view.render(this.sim, this.loop.isPaused && this.mode !== 'menu' ? 0 : dt);
    this.audio.update(this.sim, { isInside: this.view.rig.view === 'cockpit', isPaused: !isFlying, rain: this.weather.rain });
    if (this.mode === 'flying') {
      this.touch.update();
      if (this.view.rig.view === 'cockpit' || this.instrumentsOn) this.panel.update(this.sim, this.navigation.reading, dt);
      if (this.drawer === 'map') this.map.update(this.sim, this.navigation.reading);
    }
    this.fps += (1 / Math.max(dt, 0.004) - this.fps) * 0.03;
    this.sinceAdapt += dt;
    this.#publish(dt);
    if (this.sinceAdapt > 1.5) { this.sinceAdapt = 0; this.view.adaptResolution(this.fps); }
  }

  /** Kirim keadaan ke React kira-kira 10 kali per detik, atau segera bila mode, jeda, atau kamera berganti. */
  #publish(dt: number) {
    this.sincePublish += dt;
    if (this.alert && performance.now() > this.alertUntil) { this.alert = null; this.sincePublish = UI_INTERVAL; }
    const shown = this.ui.get();
    if (this.sincePublish < UI_INTERVAL && shown.mode === this.mode && shown.isPaused === this.loop.isPaused && shown.view === this.view.rig.view) return;
    this.sincePublish = 0;
    this.ui.set(readUiState(this));
  }

  /** Seret untuk melihat sekeliling, cubit atau gulir untuk memperbesar. */
  #bindView() {
    const canvas: HTMLCanvasElement = $('#view'), { rig } = this.view, pointers = new Map<number, PointerEvent>();
    canvas.addEventListener('pointerdown', (event) => { pointers.set(event.pointerId, event); rig.isLooking = true; canvas.setPointerCapture(event.pointerId); });
    canvas.addEventListener('pointermove', (event) => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((p) => p.pointerId !== event.pointerId);
        rig.zoom(Math.hypot(event.clientX - other.clientX, event.clientY - other.clientY) / Math.max(Math.hypot(last.clientX - other.clientX, last.clientY - other.clientY), 1));
      } else rig.drag(event.clientX - last.clientX, event.clientY - last.clientY);
      pointers.set(event.pointerId, event);
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (event) => { pointers.delete((event as PointerEvent).pointerId); rig.isLooking = pointers.size > 0; });
    canvas.addEventListener('wheel', (event) => { event.preventDefault(); rig.zoom(Math.exp(-event.deltaY * 0.0012)); }, { passive: false });
    for (const button of document.querySelectorAll('[data-zoom]')) button.addEventListener('click', () => this.map.zoom(Number((button as HTMLElement).dataset.zoom)));
    // Tombol lama di dek (flap, trim, parkir) masih memakai atribut data-action.
    $('#flight').addEventListener('click', (event: MouseEvent) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('#deck [data-action]');
      if (button) this.act(button.dataset.action ?? '');
    });
    new ResizeObserver(() => this.layout()).observe(document.body);
    new ResizeObserver(() => this.layout()).observe($('#deck'));
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'flying' && !this.dialog.isOpen) this.#pause(); });
  }

  #isLandscapeTouch() { return document.body.classList.contains('touch') && innerWidth > innerHeight; }

  get instrumentsOn() { return this.isLandscapeTouch ? this.showInstrumentsLandscape : this.showInstruments; }

  /** Beri tahu kamera bagian layar mana yang tertutup menu atau panel. */
  layout() {
    const isLandscapeTouch = this.#isLandscapeTouch();
    if (isLandscapeTouch !== this.isLandscapeTouch) {
      this.isLandscapeTouch = isLandscapeTouch;
      if (this.mode !== 'menu') this.#setView(this.view.rig.view);
    }
    const { covered } = this.view, isPortrait = innerWidth < innerHeight;
    const isTouch = document.body.classList.contains('touch');
    const topbarBottom = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 0;
    document.body.style.setProperty('--hud-bottom', `${Math.round(topbarBottom)}px`);
    document.body.style.setProperty('--deck-top', `${Math.round($('#deck').getBoundingClientRect().top)}px`);
    covered.left = 0; covered.bottom = 0; covered.top = 0;
    const isOverlay = $('#deck').classList.contains('compact') && !isTouch;
    const menu = document.getElementById('menu');
    if (this.mode === 'menu') { if (isPortrait) covered.bottom = menu?.offsetHeight ?? 0; else covered.left = menu?.offsetWidth ?? 0; } else if (!isOverlay) covered.bottom = $('#deck').offsetHeight;
    // HP mendatar dengan instrumen: panel tembus pandang, jadi yang menutup hanya strip instrumen sampai ke bawah.
    if (this.mode !== 'menu' && isTouch && !isPortrait && innerHeight <= 600 && /has-panel|compact/.test($('#deck').className)) covered.bottom = innerHeight - $('#panel').getBoundingClientRect().top;
    // Di layar sentuh, angka dan toolbar di atas ikut dihitung supaya pesawat tidak tersembunyi di baliknya.
    if (this.mode !== 'menu' && isTouch) covered.top = topbarBottom + TASK_ROOM;
    this.view.resize(innerWidth, innerHeight);
  }

  snapshot(): GameSnapshot | null {
    if (this.mode !== 'flying') return null;
    return { settings: this.setup.settings, sim: this.sim.serialize(), step: this.runner.index, elapsed: this.runner.elapsed, view: this.view.rig.view };
  }
  restore(saved: GameSnapshot | null) {
    if (!saved?.sim) return;
    this.fly({ brief: false });
    this.sim.restore(saved.sim);
    this.runner.index = saved.step; this.runner.elapsed = saved.elapsed;
    this.#setTask(this.runner.index);
    this.#setView(saved.view);
    this.#pause();
  }

  start() { this.layout(); this.loop.start(); }
}
