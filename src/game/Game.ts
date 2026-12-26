/**
 * Pengatur permainan: menghubungkan simulasi, tampilan, input, suara, dan aturan misi.
 * Tidak ada fisika atau gambar di sini.
 */
import { AudioEngine } from '../audio/AudioEngine.ts';
import { MusicPlayer } from '../audio/MusicPlayer.ts';
import { loadSound, saveSound } from '../audio/soundPrefs.ts';
import type { SoundPrefs } from '../audio/soundPrefs.ts';
import { playTap, tapKindOf } from '../audio/tapSound.ts';
import { WALET_180 } from '../config/aircraft.ts';
import { REALISM } from '../config/assists.ts';
import type { Scenario, ScenarioStep } from '../config/scenarios.ts';
import { WEATHER } from '../config/weather.ts';
import type { Weather } from '../config/weather.ts';
import { isPhone, isTouchDevice } from '../core/device.ts';
import { $ } from '../core/dom.ts';
import { FixedLoop } from '../core/FixedLoop.ts';
import { enterLandscape } from '../core/fullscreen.ts';
import { isMotionOn } from '../core/motion.ts';
import { track } from '../core/stats.ts';
import { load } from '../core/storage.ts';
import { Store } from '../core/Store.ts';
import { InputManager } from '../input/InputManager.ts';
import type { ViewId } from '../render/CameraRig.ts';
import type { MarkerTarget } from '../render/RunwayMarker.ts';
import { SceneRenderer } from '../render/SceneRenderer.ts';
import { alignHeading } from '../sim/instruments.ts';
import { blendPose, copyPose } from '../sim/pose.ts';
import type { Pose } from '../sim/pose.ts';
import { Simulation } from '../sim/Simulation.ts';
import type { SimEvent, SimSnapshot } from '../sim/Simulation.ts';
import { WindField } from '../sim/WindField.ts';
import { InstrumentPanel } from '../ui/InstrumentPanel.ts';
import { MiniMap } from '../ui/MiniMap.ts';
import { PanelDrag } from '../ui/PanelDrag.ts';
import type { World } from '../world/World.ts';
import { AlertBox } from './AlertBox.ts';
import { ChecklistTracker } from './ChecklistTracker.ts';
import { DAILY_ID } from './daily.ts';
import { isDebug } from './DebugOverlay.ts';
import { withDebug } from './debugTools.ts';
import { DialogController } from './DialogController.ts';
import type { DialogButton, DialogContent } from './DialogController.ts';
import { briefingDialog, controlsDialog, invitationDialog, leaderboardDialog, logbookDialog, pauseDialog, settingsDialog, terrainFailedDialog } from './dialogs.ts';
import { crashReport, finishedReport, landingReport } from './flightReports.ts';
import type { FlightReport } from './flightReports.ts';
import { FlightSetup } from './FlightSetup.ts';
import type { Settings } from './FlightSetup.ts';
import { FlightStats } from './FlightStats.ts';
import { createGovernor, GraphicsTuner } from './GraphicsTuner.ts';
import { InstrumentDisplay } from './InstrumentDisplay.ts';
import { LandingCoach } from './LandingCoach.ts';
import { LandingJudge } from './LandingJudge.ts';
import { MenuPreview } from './MenuPreview.ts';
import { Navigation } from './Navigation.ts';
import { Progress } from './Progress.ts';
import { FlightRecorder } from './Replay.ts';
import type { ReplaySpeed } from './Replay.ts';
import { ReplaySession } from './ReplaySession.ts';
import { RudderCoach } from './RudderCoach.ts';
import { ScenarioRunner, resolveStart } from './ScenarioRunner.ts';
import { coveredArea, publishEdges, readPanelArea } from './screenLayout.ts';
import { Soundtrack } from './Soundtrack.ts';
import { toggleAutopilot } from './systems.ts';
import { loadTerrainWithScreen } from './terrainLoading.ts';
import { readUiState } from './uiState.ts';
import type { DrawerName, UiState } from './uiState.ts';
import { bindViewGestures } from './viewGestures.ts';

const PHYSICS_HZ = 120, TIME_SCALES = [1, 2, 4];
/** Langkah fisika sebelum mulai, supaya suspensi mengendap. */
const SETTLE_STEPS = 40;
/** Satu ketukan tombol Trim: sekitar 3 knot pada kecepatan jelajah. */
const TRIM_TAP = 0.03;
/** Sudut kamera di menu: dari depan samping, supaya hidung dan baling-baling terlihat. Berputar pelan (radian per detik). */
const MENU_LOOK = { yaw: 2.45, pitch: -0.05, zoom: 1.25 }, MENU_SPIN = 0.06;
/** Jeda antar kiriman keadaan ke antarmuka React (detik). */
const UI_INTERVAL = 0.1;
/** Jarak terjauh penanda melayang (NM). */
const RUNWAY_MARKER_NM = 10, SIGHT_MARKER_NM = 20;
const SIGHT_NOTE_SECONDS = 8;

const createCanvas = (id: string, label: string) => Object.assign(document.createElement('canvas'), { id, ariaLabel: label });

/** Data polos untuk melanjutkan penerbangan setelah halaman diperbarui. */
export interface GameSnapshot { settings: Settings; sim: SimSnapshot; step: number; elapsed: number; view: ViewId }

type FlightOutcome = 'step' | 'finished' | 'stopped';

export class Game {
  readonly world: World;
  mode: 'menu' | 'flying' | 'over' | 'replay' = 'menu';
  readonly input: InputManager;
  readonly progress = new Progress();
  readonly setup: FlightSetup;
  readonly view: SceneRenderer;
  sound: SoundPrefs = loadSound();
  readonly audio = new AudioEngine();
  private readonly music = new MusicPlayer();
  private readonly soundtrack = new Soundtrack(this.music);
  readonly navigation: Navigation;
  readonly judge: LandingJudge;
  readonly dialog = new DialogController();
  readonly panel: InstrumentPanel;
  readonly map: MiniMap;
  /** Kanvas yang digambar Game; komponen React menempelkannya ke tempatnya. */
  readonly canvases = { panel: createCanvas('panel', 'Panel instrumen'), map: createCanvas('map-canvas', 'Peta bergerak') };
  readonly loop: FixedLoop;
  readonly ui: Store<UiState>;
  scenario: Scenario;
  weather: Weather;
  sim: Simulation;
  /** Pose sebelum langkah fisika terakhir, untuk menghaluskan gambar. */
  previousPose: Pose | null = null;
  readonly recorder = new FlightRecorder();
  replay: ReplaySession | null = null;
  runner: ScenarioRunner;
  rudderCoach: RudderCoach;
  landingCoach: LandingCoach;
  checklist = new ChecklistTracker();
  /** Laci yang terbuka di samping layar. */
  drawer: DrawerName | null = null;
  /** Langkah misi yang sedang ditampilkan di kotak tugas. */
  task: { step: ScenarioStep; index: number; count: number } | null = null;
  private readonly panelDrag: PanelDrag;
  private readonly graphics: GraphicsTuner;
  private readonly instruments = new InstrumentDisplay();
  private readonly preview: MenuPreview;
  private readonly alerts = new AlertBox();
  private readonly stats = new FlightStats(track);
  private sincePublish = 0;
  /** Pemain sudah diberi tahu dalam penerbangan ini bahwa medan di depan belum tersimpan. */
  private isMissingTerrainTold = false;

  constructor(world: World) {
    this.world = world;
    this.input = new InputManager((action) => this.act(action));
    this.setup = new FlightSetup(world, this.progress);
    const governor = createGovernor(this.setup.settings.quality);
    this.view = new SceneRenderer($('#view'), world, governor.level);
    this.graphics = new GraphicsTuner(this.view, governor);
    this.navigation = new Navigation(world);
    this.judge = new LandingJudge(world);
    this.panel = new InstrumentPanel(this.canvases.panel, WALET_180);
    this.panelDrag = new PanelDrag(this.canvases.panel, readPanelArea, () => this.layout());
    this.map = new MiniMap(this.canvases.map, world, (code) => { this.navigation.setTarget(code, undefined, this.weather.windFromDeg); this.showAlert(`Tujuan: ${code}`, 1.8); });
    this.preview = new MenuPreview(world.terrain, { isInMenu: () => this.mode === 'menu', startPosition: () => this.#startPosition(), build: () => this.prepare(this.setup.scenario) });
    world.terrain.onMissing = () => this.#warnMissingTerrain();
    this.prepare(this.setup.scenario);
    const handlers = { step: (dt: number) => this.#step(dt), render: (dt: number, blend: number) => this.#render(dt, blend) };
    this.loop = new FixedLoop({ hz: PHYSICS_HZ, ...(isDebug() ? withDebug(handlers, { view: this.view, graphics: this.graphics, isPanelShown: () => this.isPanelShown }) : handlers) });
    this.loop.isPaused = true;
    this.ui = new Store(readUiState(this));
    this.setSound({});
    this.#bindScreen();
    this.layout();
  }

  get governor() { return this.graphics.governor; }
  get alert() { return this.alerts.current; }
  /** Pilihan Instrumen untuk jenis layar saat ini. */
  get instrumentsOn() { return this.instruments.isOn; }
  get isPanelShown() { return this.instruments.isPanelShown(this.view.rig.view); }
  get deckClass() { return this.instruments.deckClass(this.view.rig.view); }
  get #isManualRudder() { return this.sim.assists.autoRudder === 0; }

  start() { this.layout(); this.loop.start(); }

  /** Muat medan di titik awal misi terpilih, lalu susun ulang pemandangannya. */
  async loadStart(onProgress: (fraction: number) => void) {
    const { x, y } = this.sim.state.position;
    await this.world.terrain.loadAround(x, y, { onProgress });
    this.prepare(this.setup.scenario);
  }

  /** Susun simulasi dan pemandangan untuk satu misi; dipakai menu dan awal penerbangan. */
  prepare(scenario: Scenario) {
    this.scenario = scenario;
    this.weather = typeof scenario.weather === 'string' ? WEATHER[scenario.weather] : scenario.weather;
    this.world.isWet = this.weather.rain > 0.3;
    this.previousPose = null;
    this.replay = null;
    this.recorder.clear();
    this.sim = this.#createSimulation(scenario);
    this.navigation.setTarget(scenario.target?.airport ?? null, scenario.target?.runway);
    this.navigation.update(this.sim);
    this.runner = new ScenarioRunner(scenario, this.world);
    this.rudderCoach = new RudderCoach(isTouchDevice() ? 'touch' : 'keyboard');
    this.landingCoach = new LandingCoach(this.rudderCoach.device);
    this.judge.reset();
    this.checklist.reset(scenario.start.place === 'runway' ? 'Lepas landas' : undefined);
    this.map.trail = [];
    this.#prepareView(scenario);
    this.preview.built();
  }

  #createSimulation(scenario: Scenario) {
    const sim = new Simulation({ aircraft: WALET_180, terrain: this.world, wind: new WindField(this.weather), assists: this.#assists(), start: resolveStart(this.world, scenario) });
    sim.controls.throttle = scenario.start.throttle ?? 0;
    for (let i = 0; i < SETTLE_STEPS; i++) if (sim.state.onGround) sim.step(1 / PHYSICS_HZ);
    sim.takeEvents();
    return sim;
  }

  #assists() {
    const { realism, autoTrim } = this.setup.settings, assists = REALISM[realism];
    return { ...assists, autoTrim: assists.autoTrim && autoTrim };
  }

  #prepareView(scenario: Scenario) {
    this.view.setTrail(null);
    this.view.setQuality(this.governor.level);
    this.view.setConditions(scenario.hour, this.weather);
    this.view.rig.setView('chase');
    if (this.mode === 'menu') Object.assign(this.view.rig.look, MENU_LOOK);
    this.view.prepare(this.sim);
    this.graphics.restart();
  }

  #startPosition() { return resolveStart(this.world, this.setup.scenario).position; }

  /** `brief` menampilkan briefing misi bila pemain belum mematikannya. */
  async fly({ brief = true }: { brief?: boolean } = {}) {
    if (isPhone()) void enterLandscape(load('fullscreen', true));
    this.preview.cancel();
    if (!(await this.#ensureTerrain(() => { void this.fly({ brief }); }))) return;
    this.#leaveFlight();
    this.prepare(this.setup.scenario);
    this.stats.start(this.scenario.id);
    this.progress.startFlight();
    this.#wakeSound();
    this.soundtrack.startFlight();
    this.alerts.clear();
    this.isMissingTerrainTold = false;
    this.input.reset();
    this.input.sensitivity = this.setup.settings.keys;
    this.loop.timeScale = 1;
    this.#takeControl();
    this.#setView(this.#startView());
    this.#setTask(0);
    if (!this.sim.state.engine.running) { this.#toggleDrawer('checklist'); this.showAlert('Mesin mati. Ikuti checklist, saklar ada di Sistem', 6); }
    if (brief && load('briefing', true)) this.#brief();
  }

  /** Tunggu medan di titik mulai. Mengembalikan false setelah memberi tahu pemain bila gagal. */
  async #ensureTerrain(retry: () => void) {
    const { terrain } = this.world, { x, y } = this.#startPosition();
    if (terrain.isReady(x, y)) return true;
    this.#wakeSound(); // suara hanya boleh dinyalakan langsung dari ketukan pemain
    if (await loadTerrainWithScreen(terrain, x, y)) return true;
    this.dialog.open(terrainFailedDialog(retry, this.mode === 'menu' ? undefined : () => this.toMenu()));
    return false;
  }

  #takeControl() {
    this.mode = 'flying';
    this.input.isEnabled = true;
    this.loop.isPaused = false;
  }

  /** Di HP tegak, misi yang mulai di udara memakai kamera belakang: kokpit terlalu sempit untuk melihat landasan. */
  #startView() {
    const isPhonePortrait = document.body.classList.contains('touch') && innerWidth < innerHeight && innerWidth <= 760;
    return isPhonePortrait && this.scenario.target && this.scenario.start.place !== 'runway' ? 'chase' : 'cockpit';
  }

  #brief() {
    this.loop.isPaused = true;
    this.dialog.open(briefingDialog(this.scenario, this.#isManualRudder, { start: () => this.#resume(), leave: () => this.toMenu() }));
  }

  /**
   * Sambut pemain yang datang dari tautan tantangan harian. Yang belum membuka tantangan tetap boleh ikut, atau belajar dulu.
   * @param date tanggal tantangan di tautan
   */
  invite(date: string) {
    const isNewcomer = !this.progress.isDailyUnlocked;
    this.setup.isInvited = true;
    this.pick(DAILY_ID);
    this.setup.progressChanged();
    this.dialog.open(invitationDialog(this.setup.daily, date, this.#isManualRudder, {
      start: () => this.fly({ brief: false }),
      learn: isNewcomer ? () => { this.pick(this.progress.next ?? 'perdana'); this.fly(); } : undefined,
    }));
  }

  /** Panduan semua kontrol. Dari menu cukup ditutup; saat terbang, waktu berhenti selama dibuka. */
  showControls(back?: () => void) {
    const isFlying = this.mode === 'flying';
    if (isFlying) this.loop.isPaused = true;
    this.dialog.open(controlsDialog(back ? ['Kembali', back] : isFlying ? ['Lanjut terbang', () => this.#resume()] : ['Tutup', () => {}]));
  }

  /** Buku log pilot dari menu. */
  showLogbook() { this.dialog.open(logbookDialog()); }

  /** Papan peringkat tantangan harian. @param returnTo dialog yang dibuka lagi setelah papan ditutup */
  showLeaderboard(date: string, returnTo?: DialogContent) {
    this.dialog.open(leaderboardDialog(date, returnTo && (() => this.dialog.open(returnTo))));
  }

  /** Pengaturan dari menu Jeda; realisme hanya ditampilkan karena terkunci selama terbang. */
  showSettings() {
    this.loop.isPaused = true;
    this.dialog.open(settingsDialog(this.scenario.name, () => this.#pause()));
  }

  #pause() {
    this.loop.isPaused = true;
    this.progress.save();
    this.dialog.open(pauseDialog(this.scenario.name, this.loop.timeScale, {
      resume: () => this.#resume(),
      controls: () => this.showControls(() => this.#pause()),
      speedUp: () => { this.act('timeScale'); this.#pause(); },
      settings: () => this.showSettings(),
      retry: () => this.fly({ brief: false }),
      leave: () => this.toMenu(),
    }));
  }

  #resume() { this.dialog.close(); this.loop.isPaused = false; }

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
    void this.preview.refine();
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
      this.graphics.choose(patch.quality);
      if (this.mode === 'menu') this.prepare(this.setup.scenario);
      return;
    }
    if (patch.free) this.preview.showLater();
  }

  /** Pilih misi di menu. Mengembalikan false bila misi masih terkunci. */
  pick(id: string) {
    if (!this.setup.isOpen(id)) return false;
    if (id === this.setup.settings.scenario) return true;
    this.setup.update({ scenario: id });
    this.preview.show();
    return true;
  }

  /** Dipanggil saat peta pilih misi menutup atau membuka pemandangan. */
  hideScene(isHidden: boolean) { if (this.preview.hide(isHidden)) this.graphics.restart(); }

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
      case 'instruments': this.#toggleInstruments(); break;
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

  #toggleInstruments() {
    this.instruments.toggle();
    this.#setView(this.view.rig.view);
    if (this.instruments.takeDragHint()) this.showAlert('Seret panel untuk memindahkannya', 4);
  }

  /** Ubah saklar atau autopilot dari panel Sistem, lalu perbarui antarmuka saat itu juga. */
  readonly operate = (change: (sim: Simulation) => void, { sound = true } = {}) => {
    change(this.sim);
    if (sound) this.audio.play('click');
    this.ui.set(readUiState(this));
  };

  /** Pesan singkat di tengah atas layar. */
  showAlert(text: string, seconds = 3.5) {
    this.alerts.show(text, seconds);
    this.#refreshUi();
  }

  #warnMissingTerrain() {
    if (this.mode !== 'flying' || this.isMissingTerrainTold) return;
    this.isMissingTerrainTold = true;
    this.showAlert('Medan di depan belum tersimpan. Sambungkan internet', 6);
  }

  /** Kirim keadaan ke React pada gambar berikutnya, tanpa menunggu jadwal 10 kali per detik. */
  #refreshUi() { this.sincePublish = UI_INTERVAL; }

  /** Ubah suara sekarang juga dan simpan untuk sesi berikutnya. */
  setSound(patch: Partial<SoundPrefs>) {
    this.sound = { ...this.sound, ...patch };
    const { isMuted, isMusicOn, volume } = this.sound;
    Object.assign(this.audio, { isMuted, volume });
    this.soundtrack.setVolume(isMusicOn ? volume : 0);
    saveSound(this.sound);
  }

  /** Browser hanya mengizinkan suara setelah ketukan atau tombol dari pemain. */
  #wakeSound() {
    const context = this.audio.start();
    this.music.connect(context);
    return context;
  }

  #tap(event: Event) {
    const context = this.#wakeSound(), kind = event.isTrusted && event.target instanceof Element ? tapKindOf(event.target) : null;
    if (context && kind && this.sound.isTapOn && this.sound.volume > 0) playTap(context, kind, this.sound.volume);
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
    const rudderTip = this.rudderCoach.update(this.sim, dt);
    if (rudderTip) this.showAlert(rudderTip, 6);
    if (this.sim.state.crashed) return;
    const landingTip = this.landingCoach.update(this.sim, this.navigation.reading, dt);
    if (landingTip) this.showAlert(landingTip, 4.5);
    const outcome = this.runner.update(this.sim, this.navigation.reading, dt);
    if (outcome) this.#onOutcome(outcome);
  }

  #onEvent(event: SimEvent) {
    switch (event.type) {
      case 'touchdown':
        this.judge.touchdown(this.sim, event);
        this.recorder.touchdown(this.sim.state.time, event.fpm);
        this.recorder.record(this.sim, true);
        this.audio.play('chirp', 0.8); this.audio.play('thump', Math.min(event.fpm / 400, 1.5));
        this.showAlert(`Menyentuh pada ${Math.round(event.fpm)} kaki/menit`);
        this.sim.state.autopilot.engaged = false;
        break;
      case 'flapJam':
        this.audio.play('thump');
        this.showAlert(`Flap macet di ${Math.round(event.degrees)}° karena dipaksa turun terlalu cepat`, 6);
        break;
      case 'autopilotOverride': this.showAlert('Autopilot lepas karena kemudi digerakkan'); break;
      case 'crash':
        this.recorder.record(this.sim, true);
        this.audio.play('crash');
        this.progress.crash();
        this.stats.crashed(this.scenario.id, event.cause);
        this.#finish(crashReport(this.scenario, event, this.runner.isFinished));
        break;
    }
  }

  #onOutcome(outcome: FlightOutcome) {
    const passed = this.navigation.sight;
    if (outcome !== 'stopped' && passed?.note) this.showAlert(passed.note, SIGHT_NOTE_SECONDS);
    if (outcome === 'step') { this.#setTask(this.runner.index); return; }
    this.#setTask(null);
    if (outcome === 'finished') this.#onFinished(); else this.#onStopped();
  }

  /** Semua langkah selesai di udara: pemain boleh terus terbang. */
  #onFinished() {
    this.stats.finished(this.scenario.id);
    this.loop.isPaused = true;
    const { isTriumph, ...report } = finishedReport(this.scenario, this.progress);
    if (isTriumph) this.soundtrack.celebrate();
    this.setup.progressChanged();
    this.dialog.open({ ...report, buttons: [['Terus terbang', () => this.#resume()], ['Menu utama', () => this.toMenu()]] });
  }

  /** Pesawat berhenti setelah mendarat. */
  #onStopped() {
    const result = this.judge.result();
    if (!result) return;
    this.stats.landed(this.scenario.id, result);
    const report = landingReport({ scenario: this.scenario, result, missed: this.runner.missed }, this.progress, this.world);
    this.setup.progressChanged();
    this.#finish(report);
  }

  #finish({ title, text, body, canContinue = false, boardDate = null, share = null, isTriumph = false }: FlightReport) {
    if (isTriumph) this.soundtrack.celebrate();
    this.loop.isPaused = true;
    this.mode = 'over';
    this.input.isEnabled = false;
    if (!canContinue) this.view.rig.setView('chase');
    const buttons: DialogButton[] = [['Ulangi', () => this.fly({ brief: false })]];
    const content: DialogContent = { title, text, body, buttons, share };
    if (canContinue) buttons.push(['Terus terbang', () => this.#takeControl()]);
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
    this.replay = new ReplaySession({ sim: this.sim, view: this.view, recorder: this.recorder }, span, returnTo);
    this.mode = 'replay';
    this.#refreshUi();
    this.layout();
  }

  endReplay() {
    const { replay } = this;
    if (!replay) return;
    this.replay = null;
    replay.close();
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
    const isSceneVisible = this.mode !== 'menu' || !this.preview.isHidden;
    if (this.replay) this.replay.render(dt, this.audio, this.weather.rain);
    else if (isSceneVisible) this.#renderFlight(dt, blend);
    this.#publish(dt);
    this.soundtrack.update(dt, { mode: this.mode, isPaused: this.loop.isPaused, isAlerting: this.alert !== null || this.sim.state.instruments.isStallWarning });
    if (isSceneVisible) this.graphics.measure(dt, this.mode === 'flying');
  }

  #renderFlight(dt: number, blend: number) {
    const { mode, sim, view } = this, isFlying = mode === 'flying' && !this.loop.isPaused;
    view.markerTarget = mode === 'flying' && !sim.state.onGround ? this.#markerTarget() : null;
    if (isFlying) this.input.apply(sim, dt);
    if (mode === 'menu' && isMotionOn()) view.rig.look.yaw += dt * MENU_SPIN;
    view.render(sim, this.loop.isPaused && mode !== 'menu' ? 0 : dt, blendPose(this.previousPose, sim.state, blend));
    this.audio.update(sim, { isInside: view.rig.view === 'cockpit', isPaused: !isFlying, rain: this.weather.rain });
    if (mode !== 'flying') return;
    if (this.isPanelShown) this.panel.update(sim, this.navigation.reading, dt);
    if (this.drawer === 'map') this.map.update(sim, this.navigation.reading);
  }

  /** Tempat wisata selalu ditandai; landasan hanya bila bantuan mendarat menyala. */
  #markerTarget(): MarkerTarget | null {
    const { sight, target } = this.navigation;
    if (sight) return { x: sight.x, y: sight.y, elevation: sight.elevation, label: sight.name, rangeNm: SIGHT_MARKER_NM };
    if (!target || !this.sim.assists.landingHelp) return null;
    return { x: target.end.x, y: target.end.y, elevation: target.airport.elevation, label: target.end.id, rangeNm: RUNWAY_MARKER_NM };
  }

  /** Kirim keadaan ke React kira-kira 10 kali per detik, atau segera bila mode, jeda, atau kamera berganti. */
  #publish(dt: number) {
    this.sincePublish += dt;
    if (this.mode === 'flying') this.checklist.update(this.sim);
    if (this.alerts.expire()) this.#refreshUi();
    const shown = this.ui.get(), isCurrent = shown.mode === this.mode && shown.isPaused === this.loop.isPaused && shown.view === this.view.rig.view;
    if (!this.replay && this.sincePublish < UI_INTERVAL && isCurrent) return;
    this.sincePublish = 0;
    this.ui.set(readUiState(this));
  }

  #bindScreen() {
    // HP: mengetuk pemandangan menutup lembar Peta, Sistem, atau Checklist.
    bindViewGestures($('#view'), this.view.rig, () => { if (isPhone() && this.drawer) this.#closeDrawers(); });
    new ResizeObserver(() => this.layout()).observe(document.body);
    addEventListener('pagehide', () => this.#leaveFlight());
    const pauseFlight = () => { if (this.mode === 'flying' && !this.dialog.isOpen) this.#pause(); };
    document.addEventListener('visibilitychange', () => { this.audio.sleep(document.hidden); if (document.hidden) pauseFlight(); });
    addEventListener('click', (event) => this.#tap(event), { capture: true });
    addEventListener('keydown', () => this.#wakeSound(), { capture: true });
    // HP diputar tegak saat terbang: jeda, supaya setelah diputar kembali pemain melihat menu Jeda.
    matchMedia('(orientation: portrait)').addEventListener('change', (event) => { if (event.matches && isPhone()) pauseFlight(); });
  }

  /** Beri tahu kamera bagian layar mana yang tertutup menu atau panel. */
  layout() {
    if (this.instruments.refreshLayout() && this.mode !== 'menu') this.#setView(this.view.rig.view);
    const { isPanelShown, panelDrag, canvases: { panel } } = this;
    publishEdges();
    panelDrag.layout(this.mode !== 'menu' && isPhone() && isPanelShown);
    Object.assign(this.view.covered, coveredArea(this.mode, { canvas: panel, isShown: isPanelShown, isMoved: panelDrag.isMoved }));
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
}
