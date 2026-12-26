/**
 * Pengatur permainan: menghubungkan simulasi, tampilan, input, suara, dan aturan misi.
 * Tidak ada fisika atau gambar di sini.
 */
import type * as THREE from 'three';
import { deckClass, INSTRUMENT_DEFAULTS, instrumentLayout, isPanelShown } from './instruments.ts';
import type { InstrumentLayout } from './instruments.ts';
import { DebugOverlay, isDebug } from './DebugOverlay.ts';
import type { DebugExperiment } from './DebugOverlay.ts';
import { AudioEngine } from '../audio/AudioEngine.ts';
import { loadSound, saveSound } from '../audio/soundPrefs.ts';
import type { SoundPrefs } from '../audio/soundPrefs.ts';
import { WALET_180 } from '../config/aircraft.ts';
import { REALISM } from '../config/assists.ts';
import { WEATHER } from '../config/weather.ts';
import type { Weather } from '../config/weather.ts';
import type { Scenario } from '../config/scenarios.ts';
import type { ViewId } from '../render/CameraRig.ts';
import type { SimEvent, SimSnapshot } from '../sim/Simulation.ts';
import type { MarkerTarget } from '../render/RunwayMarker.ts';
import { FixedLoop } from '../core/FixedLoop.ts';
import { reducedMotion } from '../core/motion.ts';
import { blendPose, copyPose } from '../sim/pose.ts';
import { Store } from '../core/Store.ts';
import { readUiState } from './uiState.ts';
import { FlightSetup } from './FlightSetup.ts';
import type { Settings } from './FlightSetup.ts';
import type { DrawerName, UiState } from './uiState.ts';
import type { ScenarioStep } from '../config/scenarios.ts';
import { RudderCoach } from './RudderCoach.ts';
import { ChecklistTracker } from './ChecklistTracker.ts';
import { InputManager } from '../input/InputManager.ts';
import { QUALITY, SceneRenderer } from '../render/SceneRenderer.ts';
import type { QualityName } from '../render/SceneRenderer.ts';
import { FrameGovernor } from '../render/FrameGovernor.ts';
import { Simulation } from '../sim/Simulation.ts';
import { alignHeading } from '../sim/instruments.ts';
import { WindField } from '../sim/WindField.ts';
import { track } from '../core/stats.ts';
import { load, save } from '../core/storage.ts';
import { isPhone, isTouchDevice } from '../core/device.ts';
import { enterLandscape } from '../core/fullscreen.ts';
import { DialogController } from './DialogController.ts';
import { toggleAutopilot } from './systems.ts';
import type { DialogButton, DialogContent, DialogPart } from './DialogController.ts';
import { FlightRecorder, ReplayPlayer } from './Replay.ts';
import type { ReplaySpeed } from './Replay.ts';
import type { Pose } from '../sim/pose.ts';
import { InstrumentPanel } from '../ui/InstrumentPanel.ts';
import { PanelDrag } from '../ui/PanelDrag.ts';
import { MiniMap } from '../ui/MiniMap.ts';
import { $ } from '../core/dom.ts';
import { LandingCoach } from './LandingCoach.ts';
import { LandingJudge } from './LandingJudge.ts';
import { crashTip } from './crashTips.ts';
import { Navigation } from './Navigation.ts';
import { DAILY_ID, shortDate } from './daily.ts';
import { isLeaderboardAvailable } from '../core/leaderboard.ts';
import { PATH, Progress, starsFor } from './Progress.ts';
import { FlightStats } from './FlightStats.ts';
import { shareInfo } from './share.ts';
import type { ShareInfo } from './share.ts';
import { SCENARIOS } from '../config/scenarios.ts';
import { ScenarioRunner, resolveStart } from './ScenarioRunner.ts';
import type { World } from '../world/World.ts';

const PHYSICS_HZ = 120, TIME_SCALES = [1, 2, 4];
/** Satu ketukan tombol Trim: sekitar 3 knot pada kecepatan jelajah. */
const TRIM_TAP = 0.03;
/** Lama pengukuran fps sebelum `governor` menilai (detik). */
const GOVERNOR_PERIOD = 1.5, SETTLE_SECONDS = 0.5;
/** Kualitas awal pilihan Otomatis. */
const autoQuality = (): QualityName => (isTouchDevice() ? 'low' : 'medium');
/** Ruang untuk label status dan kotak tugas yang sudah mengecil (px). */
const TASK_ROOM = 70;
/** Di HP kotak tugas biasanya dua baris. */
const PHONE_TASK_ROOM = 56;
/** Penanda bahwa petunjuk menggeser panel instrumen sudah pernah tampil. */
const PANEL_HINT_KEY = 'instruments-phone-hint';

/** Ruang gerak panel instrumen di HP: di bawah baris atas, sampai tepi luar kemudi kiri dan kanan. */
function readPanelArea() {
  const box = (id: string) => document.getElementById(id)?.getBoundingClientRect();
  const stick = box('stick');
  return { left: box('left-controls')?.left ?? 0, top: (box('topbar')?.bottom ?? 0) + 6, right: stick?.right ?? innerWidth, bottom: stick?.bottom ?? innerHeight };
}
/** Jeda sebelum pratinjau terbang bebas dibangun ulang saat isian digeser (ms). */
/** Sudut kamera di menu: dari depan samping, supaya hidung dan baling-baling terlihat. */
const MENU_LOOK = { yaw: 2.45, pitch: -0.05, zoom: 1.25 };
const PREVIEW_DELAY = 250;
/** Jeda antar kiriman keadaan ke antarmuka React (detik). */
const UI_INTERVAL = 0.1;
const createCanvas = (id: string, label: string) => Object.assign(document.createElement('canvas'), { id, ariaLabel: label });

/** Data polos untuk melanjutkan penerbangan setelah halaman diperbarui. */
export interface GameSnapshot { settings: Settings; sim: SimSnapshot; step: number; elapsed: number; view: ViewId }

type FlightOutcome = 'step' | 'finished' | 'stopped';

/** Jarak terjauh penanda melayang (NM). */
const RUNWAY_MARKER_NM = 10, SIGHT_MARKER_NM = 20;
const SIGHT_NOTE_SECONDS = 8;

export class Game {
  readonly world: World;
  mode: 'menu' | 'flying' | 'over' | 'replay' = 'menu';
  readonly input: InputManager;
  readonly progress: Progress;
  readonly setup: FlightSetup;
  readonly view: SceneRenderer;
  readonly audio: AudioEngine;
  readonly navigation: Navigation;
  readonly judge: LandingJudge;
  readonly dialog = new DialogController();
  readonly panel: InstrumentPanel;
  private readonly panelDrag: PanelDrag;
  readonly map: MiniMap;
  /** Kanvas yang digambar Game; komponen React menempelkannya ke tempatnya. */
  readonly canvases = { panel: createCanvas('panel', 'Panel instrumen'), map: createCanvas('map-canvas', 'Peta bergerak') };
  readonly loop: FixedLoop;
  scenario: Scenario;
  weather: Weather;
  sim: Simulation;
  /** Pose sebelum langkah fisika terakhir, untuk menghaluskan gambar. */
  previousPose: Pose | null = null;
  readonly recorder = new FlightRecorder();
  /** Siaran ulang yang sedang diputar, keadaan saat penerbangan berakhir, dan dialog untuk kembali. */
  replay: { player: ReplayPlayer; saved: SimSnapshot; returnTo: DialogContent; view: ViewId } | null = null;
  runner: ScenarioRunner;
  rudderCoach: RudderCoach;
  landingCoach: LandingCoach;
  /** Jenis layar untuk aturan instrumen; diperiksa ulang tiap `layout()`. */
  instrumentLayout: InstrumentLayout;
  /** Pilihan Instrumen nyala/mati, terpisah untuk tiap jenis layar. */
  readonly #instruments = Object.fromEntries(Object.entries(INSTRUMENT_DEFAULTS).map(([layout, { isOn, key }]) => [layout, key ? load(key, isOn) : isOn])) as Record<InstrumentLayout, boolean>;
  readonly governor: FrameGovernor;
  /** Percobaan ?debug: resolusi dikunci, pengatur otomatis berhenti menilai. */
  #fixedResolution: number | null = null;
  /** Gambar dan detik yang terkumpul sejak `governor` terakhir menilai. */
  private frames = { count: 0, seconds: 0 };
  readonly ui: Store<UiState>;
  private sincePublish = 0;
  /** Laci yang terbuka di samping layar. */
  drawer: DrawerName | null = null;
  checklist = new ChecklistTracker();
  /** Langkah misi yang sedang ditampilkan di kotak tugas. */
  task: { step: ScenarioStep; index: number; count: number } | null = null;
  alert: { text: string; id: number } | null = null;
  private readonly stats = new FlightStats(track);
  private alertUntil = 0;
  /** Pemain sudah diberi tahu dalam penerbangan ini bahwa medan di depan belum tersimpan. */
  private isMissingTerrainTold = false;
  private previewTimer = 0;
  private isSceneHidden = false;
  /** Misi terpilih sudah berganti, tetapi pemandangannya belum dibangun. */
  private isSceneStale = false;

  constructor(world: World) {
    this.world = world;
    this.input = new InputManager((action) => this.act(action));
    this.progress = new Progress();
    this.setup = new FlightSetup(world, this.progress);
    this.governor = new FrameGovernor(this.setup.settings.quality, autoQuality());
    this.view = new SceneRenderer($('#view'), world, this.governor.level);
    this.audio = new AudioEngine();
    Object.assign(this.audio, loadSound());
    this.navigation = new Navigation(world);
    this.judge = new LandingJudge(world);
    this.panel = new InstrumentPanel(this.canvases.panel, WALET_180);
    this.panelDrag = new PanelDrag(this.canvases.panel, readPanelArea, () => this.layout());
    this.map = new MiniMap(this.canvases.map, world, (code) => { this.navigation.setTarget(code, undefined, this.weather.windFromDeg); this.showAlert(`Tujuan: ${code}`, 1.8); });
    world.terrain.onMissing = () => {
      if (this.mode !== 'flying' || this.isMissingTerrainTold) return;
      this.isMissingTerrainTold = true;
      this.showAlert('Medan di depan belum tersimpan. Sambungkan internet', 6);
    };
    this.prepare(this.setup.scenario);
    const debug = isDebug() ? new DebugOverlay(this.view.gl, this.#debugExperiments()) : null;
    this.loop = new FixedLoop({
      hz: PHYSICS_HZ,
      step: debug ? (dt) => { const start = performance.now(); this.#step(dt); debug.step(performance.now() - start); } : (dt) => this.#step(dt),
      render: debug ? (dt, blend) => {
        const start = performance.now();
        this.#render(dt, blend);
        debug.frame(performance.now() - start, dt, () => ({ quality: this.view.qualityName, resolution: this.governor.resolution, isPanelShown: this.isPanelShown }));
      } : (dt, blend) => this.#render(dt, blend),
    });
    this.loop.isPaused = true;
    this.instrumentLayout = this.#readInstrumentLayout();
    this.ui = new Store(readUiState(this));
    this.#bindView();
    this.layout();
  }

  /** Percobaan kinerja untuk kotak ?debug: matikan satu bagian gambar dan lihat perubahan fps. */
  #debugExperiments(): DebugExperiment[] {
    const { view } = this;
    /** Sembunyikan bagian gambar; keadaannya disimpan sendiri karena sebagian bagian diatur ulang tiap gambar. */
    const hide = (label: string, parts: () => Array<{ visible: boolean }>) => {
      let isHidden = false;
      return { label, toggle: () => { isHidden = !isHidden; for (const part of parts()) part.visible = !isHidden; return isHidden; } };
    };
    const inkMaterials = () => {
      const found = new Set<THREE.Material>();
      for (const scene of [view.scene, view.nearScene]) scene.traverse((node) => { if (node.name === 'ink-outline') found.add((node as THREE.Mesh).material as THREE.Material); });
      return [...found];
    };
    return [
      { label: 'Tanpa 3D', toggle: () => (view.isDrawingOff = !view.isDrawingOff) },
      hide('Tanpa awan', () => [view.clouds.group]),
      hide('Tanpa tinta', inkMaterials),
      hide('Tanpa medan', () => [view.terrain.group]),
      hide('Tanpa gedung', () => [view.scenery.group, view.airports.group]),
      { label: 'Resolusi 50%', toggle: () => {
        this.#fixedResolution = this.#fixedResolution === null ? 0.5 : null;
        this.governor.resolution = this.#fixedResolution ?? 1;
        view.setResolution(this.governor.resolution);
        return this.#fixedResolution !== null;
      } },
      { label: 'Tanpa antialias', isOn: new URLSearchParams(location.search).get('aa') === '0', toggle: () => {
        const url = new URL(location.href);
        url.searchParams.set('aa', url.searchParams.get('aa') === '0' ? '1' : '0');
        location.href = url.href;
        return true;
      } },
    ];
  }

  /** Muat medan di titik awal misi terpilih, lalu susun ulang pemandangannya. */
  async loadStart(onProgress: (fraction: number) => void) {
    const { x, y } = this.sim.state.position;
    await this.world.terrain.loadAround(x, y, { onProgress });
    this.prepare(this.setup.scenario);
  }

  /** Susun simulasi dan pemandangan untuk satu misi; dipakai menu dan awal penerbangan. */
  prepare(scenario: Scenario) {
    this.isSceneStale = false;
    this.scenario = scenario;
    this.weather = typeof scenario.weather === 'string' ? WEATHER[scenario.weather] : scenario.weather;
    this.world.isWet = this.weather.rain > 0.3;
    this.previousPose = null;
    this.replay = null;
    this.recorder.clear();
    this.view.setTrail(null);
    this.sim = new Simulation({ aircraft: WALET_180, terrain: this.world, wind: new WindField(this.weather), assists: this.#assists(), start: resolveStart(this.world, scenario) });
    this.sim.controls.throttle = scenario.start.throttle ?? 0;
    for (let i = 0; i < 40; i++) if (this.sim.state.onGround) this.sim.step(1 / PHYSICS_HZ); // suspensi mengendap
    this.sim.takeEvents();
    this.navigation.setTarget(scenario.target?.airport ?? null, scenario.target?.runway);
    this.navigation.update(this.sim);
    this.runner = new ScenarioRunner(scenario, this.world);
    this.rudderCoach = new RudderCoach(isTouchDevice() ? 'touch' : 'keyboard');
    this.landingCoach = new LandingCoach(this.rudderCoach.device);
    this.judge.reset();
    this.checklist.reset(scenario.start.place === 'runway' ? 'Lepas landas' : undefined);
    this.map.trail = [];
    this.view.setQuality(this.governor.level);
    this.view.setConditions(scenario.hour, this.weather);
    this.view.rig.setView('chase');
    if (this.mode === 'menu') Object.assign(this.view.rig.look, MENU_LOOK);
    this.view.prepare(this.sim);
    this.#restartFrames();
  }

  /** Siapkan medan misi terpilih di belakang layar menu. Pemandangan disusun ulang kalau misinya masih sama. */
  async #refinePreview() {
    const { sim, world: { terrain } } = this, { x, y } = resolveStart(this.world, this.setup.scenario).position;
    if (terrain.isReady(x, y)) return;
    try {
      await terrain.loadAround(x, y);
      if (this.mode === 'menu' && this.sim === sim && !this.isSceneHidden) this.prepare(this.setup.scenario);
    } catch (error) {
      console.warn('Medan misi belum termuat', error);
    }
  }

  /** Tunggu medan di satu titik dengan layar pemuatan. Mengembalikan false setelah memberi tahu pemain bila gagal. */
  async #waitForTerrain(x: number, y: number, retry: () => void) {
    const { terrain } = this.world, screen = $('#loading'), bar = $<HTMLProgressElement>('#loading-bar');
    if (terrain.isReady(x, y)) return true;
    $('#loading-text').textContent = 'Memuat medan di sekitar bandara';
    bar.value = 0; screen.hidden = false;
    try {
      await terrain.loadAround(x, y, { onProgress: (fraction) => { bar.value = fraction; } });
      return true;
    } catch (error) {
      console.warn('Medan gagal dimuat', error);
      this.dialog.open({
        title: 'Medan gagal dimuat', text: 'Daerah ini belum tersimpan di perangkatmu. Sambungkan internet, lalu coba lagi.',
        buttons: [['Coba lagi', retry], this.mode === 'menu' ? ['Tutup', () => {}] : ['Menu utama', () => this.toMenu()]],
      });
      return false;
    } finally {
      screen.hidden = true;
    }
  }

  /** `brief` menampilkan briefing misi bila pemain belum mematikannya. */
  async fly({ brief = true }: { brief?: boolean } = {}) {
    if (isPhone()) void enterLandscape(load('fullscreen', true));
    clearTimeout(this.previewTimer);
    const { x, y } = resolveStart(this.world, this.setup.scenario).position;
    if (!this.world.terrain.isReady(x, y)) {
      this.audio.start(); // suara hanya boleh dinyalakan langsung dari ketukan pemain
      if (!(await this.#waitForTerrain(x, y, () => { void this.fly({ brief }); }))) return;
    }
    this.#leaveFlight();
    this.prepare(this.setup.scenario);
    this.stats.start(this.scenario.id);
    this.progress.startFlight();
    this.audio.start();
    this.alert = null;
    this.isMissingTerrainTold = false;
    this.input.reset();
    this.input.sensitivity = this.setup.settings.keys;
    this.mode = 'flying';
    this.input.isEnabled = true;
    this.loop.timeScale = 1; this.loop.isPaused = false;
    this.#setView(this.#startView());
    this.#setTask(0);
    if (this.scenario.start.place === 'cold' || this.scenario.start.place === 'apron') { this.#toggleDrawer('checklist'); this.showAlert('Mesin mati. Ikuti checklist, saklar ada di Sistem', 6); }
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

  /**
   * Sambut pemain yang datang dari tautan tantangan harian. Yang belum membuka tantangan tetap boleh ikut, atau belajar dulu.
   * @param date tanggal tantangan di tautan; yang dimainkan selalu tantangan hari ini
   */
  invite(date: string) {
    const isNewcomer = !this.progress.isDailyUnlocked;
    this.setup.isInvited = true;
    this.pick(DAILY_ID);
    this.setup.progressChanged();
    const { daily } = this.setup;
    const buttons: DialogButton[] = [['Mulai terbang', () => this.fly({ brief: false })]];
    if (isNewcomer) buttons.push(['Belajar dulu', () => { this.pick(this.progress.next ?? 'perdana'); this.fly(); }]);
    buttons.push(['Lihat menu', () => {}]);
    this.dialog.open({
      title: `Tantangan harian ${shortDate(daily.date)}`, wide: true, buttons,
      text: date === daily.date ? daily.summary : 'Tautanmu untuk tanggal lain. Ini tantangan hari ini, dengan bandara dan cuaca yang berbeda.',
      body: [{ type: 'briefing', scenario: daily, isManualRudder: this.sim.assists.autoRudder === 0 }],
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

  /** Papan peringkat tantangan harian. @param returnTo dialog yang dibuka lagi setelah papan ditutup */
  showLeaderboard(date: string, returnTo?: DialogContent) {
    this.dialog.open({
      title: `Papan peringkat ${shortDate(date)}`, text: 'Semua pemain mendapat bandara dan cuaca yang sama. Nilai terbaik yang dihitung.',
      body: [{ type: 'leaderboard', date }], buttons: [returnTo ? ['Kembali', () => this.dialog.open(returnTo)] : ['Tutup', () => {}]],
    });
  }

  toMenu() {
    this.#leaveFlight();
    this.progress.save();
    this.setup.advance();
    this.setup.progressChanged();
    this.mode = 'menu';
    this.dialog.close();
    this.input.isEnabled = false;
    this.loop.isPaused = true;
    this.#closeDrawers();
    this.prepare(this.setup.scenario);
    void this.#refinePreview();
    this.layout();
  }

  /** Catat penerbangan yang ditinggalkan sebelum ada hasil. */
  #leaveFlight() { this.stats.left(this.runner.step ? this.runner.index + 1 : null); }

  /** Ubah pilihan menu. Grafis langsung dibangun ulang; isian terbang bebas menunggu sampai berhenti digeser. */
  configure(patch: Partial<Settings>) {
    const before = this.setup.settings;
    this.setup.update(patch);
    if (patch.keys) this.input.sensitivity = patch.keys;
    if (patch.quality && patch.quality !== before.quality) {
      this.governor.choose(patch.quality, autoQuality());
      this.#applyGraphics();
      this.#restartFrames();
      if (this.mode === 'menu') this.prepare(this.setup.scenario);
      return;
    }
    if (patch.free) {
      clearTimeout(this.previewTimer);
      this.previewTimer = window.setTimeout(() => this.#preview(), PREVIEW_DELAY);
    }
  }

  /** Pilih misi di menu. Mengembalikan false bila misi masih terkunci. */
  pick(id: string) {
    if (!this.setup.isOpen(id)) return false;
    if (id === this.setup.settings.scenario) return true;
    this.setup.update({ scenario: id });
    this.#preview();
    return true;
  }

  /** Bangun pemandangan misi terpilih, atau tunda selama tertutup peta. */
  #preview() {
    if (this.mode !== 'menu') return;
    if (this.isSceneHidden) this.isSceneStale = true;
    else this.prepare(this.setup.scenario);
    void this.#refinePreview();
  }

  /** Peta pilih misi menutup seluruh pemandangan, jadi selama itu pemandangan tidak perlu digambar. */
  hideScene(isHidden: boolean) {
    if (isHidden === this.isSceneHidden) return;
    this.isSceneHidden = isHidden;
    if (isHidden) return;
    if (this.isSceneStale) this.#preview();
    this.#restartFrames();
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
      case 'trimUp': controls.trim = Math.min(controls.trim + TRIM_TAP, 1); break;
      case 'trimDown': controls.trim = Math.max(controls.trim - TRIM_TAP, -1); break;
      case 'parkingBrake': switches.parkingBrake = !switches.parkingBrake; this.audio.play('click'); break;
      case 'autopilot': toggleAutopilot(this.sim); this.showAlert(state.autopilot.engaged ? 'Autopilot menyala' : 'Autopilot mati', 1.6); break;
      case 'alignHeading': alignHeading(state.instruments); break;
      case 'map': case 'systems': case 'checklist': this.#toggleDrawer(action); break;
      case 'checklistPrevious': this.checklist.step(-1); this.#refreshUi(); break;
      case 'checklistNext': this.checklist.step(1); this.#refreshUi(); break;
      case 'mouseYoke': this.input.mouse.isOn = !this.input.mouse.isOn; this.showAlert(this.input.mouse.isOn ? 'Kemudi mengikuti mouse' : 'Kemudi mouse mati', 1.6); break;
      case 'timeScale': this.loop.timeScale = TIME_SCALES[(TIME_SCALES.indexOf(this.loop.timeScale) + 1) % TIME_SCALES.length]; break;
      case 'pause': this.dialog.isOpen ? this.#resume() : this.#pause(); break;
      case 'help': this.showControls(); break;
      case 'instruments':
        this.#toggleInstruments(); break;
    }
  }

  /** Kokpit memakai panel instrumen; kamera luar memakai angka di atas, dengan panel ringkas bila dinyalakan. */
  #setView(id: ViewId) {
    this.view.rig.setView(id);
    this.#refreshUi();
    this.layout();
  }

  #toggleDrawer(name: DrawerName) {
    const isOpen = this.drawer !== name;
    this.#closeDrawers();
    if (!isOpen) return;
    this.drawer = name;
    this.#refreshUi();
  }

  #closeDrawers() {
    this.drawer = null;
    this.#refreshUi();
  }

  /** Tampilkan langkah misi ke-`index`, atau sembunyikan kotak tugas. Kontrol yang dibutuhkan diberi tanda. */
  #setTask(index: number | null) {
    const step = index === null ? null : this.runner.step;
    this.navigation.setSight(step?.sight ?? null);
    this.task = step && index !== null ? { step, index, count: this.scenario.steps.length } : null;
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
        ['Pengaturan', () => this.showSettings()],
        ['Ulangi', () => this.fly({ brief: false })], ['Menu utama', () => this.toMenu()],
      ],
    });
  }
  #resume() { this.dialog.close(); this.loop.isPaused = false; }

  /** Pengaturan dari menu Jeda; realisme hanya ditampilkan karena terkunci selama terbang. */
  showSettings() {
    this.loop.isPaused = true;
    this.dialog.open({ title: 'Pengaturan', text: this.scenario.name, body: [{ type: 'settings' }], buttons: [['Kembali', () => this.#pause()]] });
  }

  get sound(): SoundPrefs { return { isMuted: this.audio.isMuted, volume: this.audio.volume }; }

  /** Ubah suara sekarang juga dan simpan untuk sesi berikutnya. */
  setSound(patch: Partial<SoundPrefs>) {
    Object.assign(this.audio, patch);
    saveSound(this.sound);
  }

  #step(dt: number) {
    if (this.mode !== 'flying') return;
    this.previousPose = copyPose(this.sim.state);
    this.sim.step(dt);
    this.recorder.record(this.sim);
    if (!this.sim.state.onGround) this.progress.addAirborne(dt);
    this.judge.track(this.sim);
    this.navigation.update(this.sim);
    for (const event of this.sim.takeEvents()) this.#onEvent(event);
    const tip = this.rudderCoach.update(this.sim, dt);
    if (tip) this.showAlert(tip, 6);
    const landingTip = this.mode === 'flying' ? this.landingCoach.update(this.sim, this.navigation.reading, dt) : null;
    if (landingTip) this.showAlert(landingTip, 4.5);
    const outcome = this.mode === 'flying' ? this.runner.update(this.sim, this.navigation.reading, dt) : null;
    if (outcome) this.#onOutcome(outcome);
  }

  #onEvent(event: SimEvent) {
    if (event.type === 'touchdown') {
      this.judge.touchdown(this.sim, event);
      this.recorder.touchdown(this.sim.state.time, event.fpm);
      this.recorder.record(this.sim, true);
      this.audio.play('chirp', 0.8); this.audio.play('thump', Math.min(event.fpm / 400, 1.5));
      this.showAlert(`Menyentuh pada ${Math.round(event.fpm)} kaki/menit`);
      this.sim.state.autopilot.engaged = false;
    } else if (event.type === 'flapJam') {
      this.audio.play('thump');
      this.showAlert(`Flap macet di ${Math.round(event.degrees)}° karena dipaksa turun terlalu cepat`, 6);
    } else if (event.type === 'autopilotOverride') {
      this.showAlert('Autopilot lepas karena kemudi digerakkan');
    } else if (event.type === 'crash') {
      this.recorder.record(this.sim, true);
      this.audio.play('crash');
      this.progress.crash();
      this.stats.crashed(this.scenario.id, event.cause);
      const outcome = this.#isMission && !this.runner.isFinished ? { stars: 0, gained: 0, unlocked: null as string | null } : null;
      this.#finish({ title: 'Kecelakaan', text: `${event.reason}.`, body: [{ type: 'rewards', outcome }, { type: 'tip', text: crashTip(event.cause, event.isStalled) }] });
    }
  }

  #onOutcome(outcome: FlightOutcome) {
    const passed = this.navigation.sight;
    if (outcome !== 'stopped' && passed?.note) this.showAlert(passed.note, SIGHT_NOTE_SECONDS);
    if (outcome === 'step') { this.#setTask(this.runner.index); return; }
    this.#setTask(null);
    if (outcome === 'finished') {
      this.stats.finished(this.scenario.id);
      this.loop.isPaused = true;
      const done = this.progress.complete(this.scenario.id, { stars: 3 });
      this.setup.progressChanged();
      this.dialog.open({ title: this.scenario.isTour ? 'Wisata selesai' : 'Pelajaran selesai', text: this.scenario.finish, body: [{ type: 'rewards', outcome: PATH.includes(this.scenario.id) ? done : null, unlockedName: this.#name(done.unlocked) }], buttons: [['Terus terbang', () => this.#resume()], ['Menu utama', () => this.toMenu()]] });
      return;
    }
    const result = this.judge.result();
    if (!result) return;
    this.stats.landed(this.scenario.id, result);
    const isNewStamp = this.progress.landed(result);
    const target = this.scenario.target, isOnTarget = Boolean(target && result.isOnRunway && result.code === target.airport);
    const airport = result.code ? this.world.airport(result.code).name : undefined, stampName = isNewStamp ? airport : undefined;
    const { date } = this.scenario;
    if (this.scenario.id === DAILY_ID && date) {
      const daily = isOnTarget ? this.progress.recordDaily(date, result.total) : null;
      this.setup.progressChanged();
      const text = !daily ? 'Mendarat di landasan tujuan untuk mencatat nilai hari ini.' : daily.isBest ? 'Nilai terbaikmu hari ini.' : `Nilai terbaik hari ini tetap ${this.progress.dailyBest(date)}.`;
      this.#finish({ title: result.verdict, text, body: [{ type: 'rewards', outcome: null, stampName, streak: daily?.isNewDay ? daily.streak : 0 }, { type: 'tip', text: result.tip }, { type: 'grades', result }], canContinue: true, boardDate: daily && isLeaderboardAvailable() ? date : null, share: daily && shareInfo(this.scenario, result, { airport, isRated: true, streak: daily.streak }) });
      return;
    }
    const done = this.progress.complete(this.scenario.id, { stars: this.#isMission && isOnTarget ? starsFor(result.total) : 0, score: result.total });
    this.setup.progressChanged();
    const rewards: DialogPart = { type: 'rewards', outcome: this.#isMission && target ? done : null, unlockedName: this.#name(done.unlocked), stampName };
    this.#finish({ title: result.verdict, text: done.isBest ? 'Nilai terbaikmu untuk penerbangan ini.' : '', body: [rewards, { type: 'tip', text: result.tip }, { type: 'grades', result }], canContinue: true, share: shareInfo(this.scenario, result, { airport, isRated: this.#isMission && isOnTarget }) });
  }

  /** Misi jalur belajar (bukan terbang bebas) yang memberi bintang. */
  #assists() {
    const { realism, autoTrim } = this.setup.settings, assists = REALISM[realism];
    return { ...assists, autoTrim: assists.autoTrim && autoTrim };
  }

  get #isMission() { return PATH.includes(this.scenario.id); }
  #name(id: string | null) { return SCENARIOS.find((item) => item.id === id)?.name; }

  #finish({ title, text, body = [], canContinue = false, boardDate = null, share = null }: { title: string; text: string; body?: DialogPart[]; canContinue?: boolean; boardDate?: string | null; share?: ShareInfo | null }) {
    this.loop.isPaused = true;
    this.mode = 'over';
    this.input.isEnabled = false;
    if (!canContinue) this.view.rig.setView('chase');
    const buttons: DialogButton[] = [['Ulangi', () => this.fly({ brief: false })]];
    if (canContinue) buttons.push(['Terus terbang', () => { this.mode = 'flying'; this.input.isEnabled = true; this.loop.isPaused = false; }]);
    const content: DialogContent = { title, text, body, buttons, share };
    if (boardDate) buttons.push(['Papan peringkat', () => this.showLeaderboard(boardDate, content)]);
    if (this.recorder.span()) buttons.push(['Tonton ulang', () => this.#startReplay(content)]);
    buttons.push(['Menu utama', () => this.toMenu()]);
    this.dialog.open(content);
  }

  /** Foto pesawat saat ini untuk kartu hasil. */
  photo() { return this.view.photo(this.sim); }

  /** Putar ulang detik-detik menjelang akhir penerbangan; tombol Selesai kembali ke dialog hasil. */
  #startReplay(returnTo: DialogContent) {
    const span = this.recorder.span();
    if (!span) { this.dialog.open(returnTo); return; }
    this.replay = { player: new ReplayPlayer(span), saved: this.sim.serialize(), returnTo, view: this.view.rig.view };
    this.mode = 'replay';
    this.view.setTrail(this.recorder.path(span));
    this.view.rig.setView(this.recorder.marks.length ? 'tower' : 'chase');
    this.#refreshUi();
    this.layout();
  }

  /** Kembalikan pesawat ke keadaan saat penerbangan berakhir, lalu buka lagi dialog hasil. */
  endReplay() {
    const { replay } = this;
    if (!replay) return;
    this.replay = null;
    this.sim.restore(replay.saved);
    this.view.setTrail(null);
    this.view.rig.setView(replay.view);
    this.mode = 'over';
    this.dialog.open(replay.returnTo);
    this.#refreshUi();
    this.layout();
  }

  /** Tombol siaran ulang dari antarmuka. */
  readonly replayControls = {
    toggle: () => { this.replay?.player.toggle(); },
    seek: (time: number) => { this.replay?.player.seek(time); },
    skip: (seconds: number) => { if (this.replay) this.replay.player.seek(this.replay.player.time + seconds); },
    speed: (speed: ReplaySpeed) => { if (this.replay) this.replay.player.speed = speed; },
    view: (id: ViewId) => { this.view.rig.setView(id); this.#refreshUi(); },
    end: () => this.endReplay(),
  };

  #render(dt: number, blend: number) {
    if (this.mode === 'menu' && this.isSceneHidden) { this.#publish(dt); return; }
    if (this.replay) this.#playReplay(this.replay.player, this.replay.saved, dt);
    else this.#renderFlight(dt, blend);
    this.#publish(dt);
    this.#measureFrames(dt);
  }

  #renderFlight(dt: number, blend: number) {
    this.view.markerTarget = this.mode === 'flying' && !this.sim.state.onGround ? this.#markerTarget() : null;
    const isFlying = this.mode === 'flying' && !this.loop.isPaused;
    if (isFlying) this.input.apply(this.sim, dt);
    if (this.mode === 'menu' && !reducedMotion) this.view.rig.look.yaw += dt * 0.06;
    this.view.render(this.sim, this.loop.isPaused && this.mode !== 'menu' ? 0 : dt, blendPose(this.previousPose, this.sim.state, blend));
    this.audio.update(this.sim, { isInside: this.view.rig.view === 'cockpit', isPaused: !isFlying, rain: this.weather.rain });
    if (this.mode === 'flying') {
      if (this.isPanelShown) this.panel.update(this.sim, this.navigation.reading, dt);
      if (this.drawer === 'map') this.map.update(this.sim, this.navigation.reading);
    }
  }

  /** Tempat wisata selalu ditandai; landasan hanya bila bantuan mendarat menyala. */
  #markerTarget(): MarkerTarget | null {
    const { sight, target } = this.navigation;
    if (sight) return { x: sight.x, y: sight.y, elevation: sight.elevation, label: sight.name, rangeNm: SIGHT_MARKER_NM };
    if (!target || !this.sim.assists.landingHelp) return null;
    return { x: target.end.x, y: target.end.y, elevation: target.airport.elevation, label: target.end.id, rangeNm: RUNWAY_MARKER_NM };
  }

  /** Tampilkan rekaman pada waktu siaran ulang; simulasi hanya dipakai sebagai wadah keadaan, tidak dijalankan. */
  #playReplay(player: ReplayPlayer, saved: SimSnapshot, dt: number) {
    this.view.markerTarget = null;
    const previous = player.advance(dt);
    if (this.recorder.marks.some((mark) => mark.time > previous && mark.time <= player.time)) this.audio.play('chirp', 0.8);
    const { before, after, blend } = this.recorder.at(player.time);
    this.sim.restore({ ...saved, state: before.state, controls: before.controls });
    this.view.render(this.sim, player.isPlaying ? dt * player.speed : 0, blendPose(before.state, after.state, blend));
    this.audio.update(this.sim, { isInside: false, isPaused: !player.isPlaying, rain: this.weather.rain });
  }

  #measureFrames(dt: number) {
    const frames = this.frames;
    frames.seconds += dt;
    if (frames.seconds <= 0) return;
    frames.count++;
    if (frames.seconds < GOVERNOR_PERIOD || this.#fixedResolution !== null) return;
    const isChanged = this.governor.review(frames.count / frames.seconds);
    this.#restartFrames(isChanged);
    if (isChanged) this.#applyGraphics({ canRebuild: this.mode !== 'flying' || this.#isLighter(this.governor.level) });
  }

  /** @param settle abaikan sebentar gambar berikutnya, yang masih memuat atau menyesuaikan ukuran */
  #restartFrames(settle = true) { this.frames = { count: 0, seconds: settle ? -SETTLE_SECONDS : 0 }; }

  /** Kualitas lebih berat dipasang di awal penerbangan berikutnya, supaya pemandangan tidak berganti di tengah terbang. */
  #isLighter(level: QualityName) { return Object.keys(QUALITY).indexOf(level) < Object.keys(QUALITY).indexOf(this.view.qualityName); }

  #applyGraphics({ canRebuild = true } = {}) {
    this.view.setResolution(this.governor.resolution);
    if (canRebuild) this.view.setQuality(this.governor.level);
  }

  /** Kirim keadaan ke React kira-kira 10 kali per detik, atau segera bila mode, jeda, atau kamera berganti. */
  #publish(dt: number) {
    this.sincePublish += dt;
    if (this.mode === 'flying' && !this.replay) this.checklist.update(this.sim);
    if (this.alert && performance.now() > this.alertUntil) { this.alert = null; this.sincePublish = UI_INTERVAL; }
    const shown = this.ui.get();
    if (!this.replay && this.sincePublish < UI_INTERVAL && shown.mode === this.mode && shown.isPaused === this.loop.isPaused && shown.view === this.view.rig.view) return;
    this.sincePublish = 0;
    this.ui.set(readUiState(this));
  }

  /** Seret untuk melihat sekeliling, cubit atau gulir untuk memperbesar. */
  #bindView() {
    const canvas: HTMLCanvasElement = $('#view'), { rig } = this.view, pointers = new Map<number, PointerEvent>();
    canvas.addEventListener('pointerdown', (event) => {
      // HP: mengetuk pemandangan menutup lembar Peta, Sistem, atau Checklist.
      if (isPhone() && this.drawer) this.#toggleDrawer(this.drawer);
      pointers.set(event.pointerId, event); rig.isLooking = true; canvas.setPointerCapture(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      const last = pointers.get(event.pointerId);
      if (!last) return;
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((p) => p.pointerId !== event.pointerId)!;
        rig.zoom(Math.hypot(event.clientX - other.clientX, event.clientY - other.clientY) / Math.max(Math.hypot(last.clientX - other.clientX, last.clientY - other.clientY), 1));
      } else rig.drag(event.clientX - last.clientX, event.clientY - last.clientY);
      pointers.set(event.pointerId, event);
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, (event) => { pointers.delete((event as PointerEvent).pointerId); rig.isLooking = pointers.size > 0; });
    canvas.addEventListener('wheel', (event) => { event.preventDefault(); rig.zoom(Math.exp(-event.deltaY * 0.0012)); }, { passive: false });
    new ResizeObserver(() => this.layout()).observe(document.body);
    addEventListener('pagehide', () => this.#leaveFlight());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'flying' && !this.dialog.isOpen) this.#pause(); });
    // HP diputar tegak saat terbang: jeda, supaya setelah diputar kembali pemain melihat menu Jeda.
    matchMedia('(orientation: portrait)').addEventListener('change', (event) => { if (event.matches && isPhone() && this.mode === 'flying' && !this.dialog.isOpen) this.#pause(); });
  }

  #readInstrumentLayout() { return instrumentLayout({ isPhone: isPhone(), isTouch: isTouchDevice(), isLandscape: innerWidth > innerHeight }); }

  #toggleInstruments() {
    const layout = this.instrumentLayout, isOn = !this.#instruments[layout], { key } = INSTRUMENT_DEFAULTS[layout];
    this.#instruments[layout] = isOn;
    if (key) save(key, isOn);
    this.#setView(this.view.rig.view);
    if (layout === 'phone' && isOn && !load(PANEL_HINT_KEY, false)) {
      save(PANEL_HINT_KEY, true);
      this.showAlert('Seret panel untuk memindahkannya', 4);
    }
  }

  /** Pilihan Instrumen untuk jenis layar saat ini. */
  get instrumentsOn() { return this.#instruments[this.instrumentLayout]; }
  get isPanelShown() { return isPanelShown(this.instrumentLayout, this.instrumentsOn, this.view.rig.view); }
  get deckClass() { return deckClass(this.instrumentLayout, this.instrumentsOn, this.view.rig.view); }

  /** Beri tahu kamera bagian layar mana yang tertutup menu atau panel. */
  layout() {
    const layout = this.#readInstrumentLayout();
    if (layout !== this.instrumentLayout) {
      this.instrumentLayout = layout;
      if (this.mode !== 'menu') this.#setView(this.view.rig.view);
    }
    const { covered } = this.view, isPortrait = innerWidth < innerHeight;
    const isTouch = document.body.classList.contains('touch');
    const topbarBottom = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 0;
    const deck = document.getElementById('deck'), menu = document.querySelector('#menu .menu-cover')?.getBoundingClientRect();
    document.body.style.setProperty('--hud-bottom', `${Math.round(topbarBottom)}px`);
    if (deck) document.body.style.setProperty('--deck-top', `${Math.round(deck.getBoundingClientRect().top)}px`);
    covered.left = 0; covered.bottom = 0; covered.top = 0;
    const isOverlay = Boolean(deck?.classList.contains('compact')) && !isTouch;
    if (this.mode === 'menu') { if (isPortrait) covered.bottom = menu ? innerHeight - menu.top : 0; else covered.left = menu?.right ?? 0; } else if (!isOverlay) covered.bottom = deck?.offsetHeight ?? 0;
    // HP mendatar dengan instrumen: panel tembus pandang, jadi yang menutup hanya strip instrumen sampai ke bawah.
    if (this.mode !== 'menu' && deck && isTouch && !isPortrait && innerHeight <= 600 && /has-panel|compact/.test(deck.className)) covered.bottom = innerHeight - this.canvases.panel.getBoundingClientRect().top;
    // Di layar sentuh, angka dan toolbar di atas ikut dihitung supaya pesawat tidak tersembunyi di baliknya.
    this.panelDrag.layout(this.mode !== 'menu' && isPhone() && this.isPanelShown);
    // HP: kemudi ada di sudut, jadi tengah bawah hanya tertutup tombol instrumen, atau panelnya bila dibuka di tempat asalnya.
    if (this.mode !== 'menu' && isPhone()) {
      const gauges = this.isPanelShown && !this.panelDrag.isMoved ? this.canvases.panel : document.getElementById('phone-instruments');
      covered.bottom = gauges ? innerHeight - gauges.getBoundingClientRect().top : 0;
    }
    if (this.mode !== 'menu' && isTouch) covered.top = topbarBottom + (isPhone() ? PHONE_TASK_ROOM : TASK_ROOM);
    if (this.mode === 'replay') { covered.top = 0; covered.bottom = document.getElementById('replay')?.offsetHeight ?? 0; }
    this.view.resize(innerWidth, innerHeight);
  }

  snapshot(): GameSnapshot | null {
    if (this.mode !== 'flying') return null;
    return { settings: this.setup.settings, sim: this.sim.serialize(), step: this.runner.index, elapsed: this.runner.elapsed, view: this.view.rig.view };
  }
  async restore(saved: GameSnapshot | null) {
    if (!saved?.sim) return;
    await this.fly({ brief: false });
    if (this.mode !== 'flying') return;
    this.sim.restore(saved.sim);
    this.runner.index = saved.step; this.runner.elapsed = saved.elapsed;
    this.#setTask(this.runner.index);
    this.#setView(saved.view);
    this.#pause();
  }

  start() { this.layout(); this.loop.start(); }
}
