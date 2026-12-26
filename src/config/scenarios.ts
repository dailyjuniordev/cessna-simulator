/** Penerbangan yang bisa dipilih. Semuanya berupa data: menambah misi berarti menambah satu objek. */
import type { NavReading } from '../game/Navigation.ts';
import type { InstrumentState } from '../sim/instruments.ts';
import type { Derived, Simulation } from '../sim/Simulation.ts';
import { PRIME, isMixtureForPower } from '../sim/powerplant.ts';
import { RUN_UP, runUpResult } from '../sim/runUp.ts';
import { WEATHER } from './weather.ts';
import type { Weather, WeatherKey } from './weather.ts';

export type StartPlace = 'runway' | 'cold' | 'apron' | 'final' | 'air';

export interface ScenarioStart {
  place: StartPlace;
  airport: string;
  runway: string;
  distanceNm?: number;
  speedKt?: number;
  throttle?: number;
  headingDeg?: number;
  altitudeFt?: number;
  /** Posisi di udara relatif terhadap ambang landasan (NM). */
  offsetNm?: { along: number; right: number };
  /** Posisi di udara sebagai koordinat; mengalahkan `offsetNm`. */
  at?: { lat: number; lon: number };
}

/** Yang diterima `done` di tiap langkah. */
export interface StepContext {
  sim: Simulation; inst: InstrumentState; derived: Derived; nav: NavReading; elapsed: number;
  /** Posisi relatif terhadap ambang landasan mulai (m): `along` searah lepas landas, `right` ke kanan garis tengah. */
  ground: { along: number; right: number; length: number } | null;
  /** Jarak ke tempat wisata pada langkah ini (NM); tak hingga bila langkahnya tidak punya tempat. */
  sightNm: number;
}

export interface ScenarioStep {
  text: string;
  /** Kunci TASK_HINTS untuk petunjuk tombol. */
  action?: string;
  /** Lama syarat harus terpenuhi (detik). */
  hold?: number;
  /** Nama di LANDMARKS yang dituju langkah ini; navigasi, peta, dan penanda ikut menunjuk ke sana. */
  sight?: string;
  done: (context: StepContext) => boolean;
}

export interface Scenario {
  id: string;
  name: string;
  summary: string;
  /** Perkiraan lama misi; kosong untuk terbang bebas. */
  minutes: number | null;
  recommended?: boolean;
  start: ScenarioStart;
  target?: { airport: string; runway: string };
  hour: number;
  weather: WeatherKey | Weather;
  fuel: number;
  passengers: number;
  failure?: { system: 'engine' | 'alternator' | 'vacuum' | 'pitot' | 'static' | 'flaps'; afterSeconds: number };
  steps: ScenarioStep[];
  finish?: string;
  /** Misi wisata: terbang santai melewati beberapa tempat, tanpa nilai. */
  isTour?: boolean;
  /** Hanya untuk tantangan harian. */
  date?: string;
  conditions?: string[];
}

const airborne = ({ sim, derived }: StepContext) => !sim.state.onGround && derived.heightFt > 60;
const heading = (inst: InstrumentState, goal: number, tolerance: number) => Math.abs(((inst.headingDeg - goal + 540) % 360) - 180) < tolerance;
/** Awan menutup rapat dari 700 kaki (sekitar 600 kaki di atas Halim) sampai jauh di atas; di bawahnya jarak pandang 3 km. */
/** Penghubung taxiway yang dipakai misi apron di Halim 24: 40% panjang landasan dari ambang. */
const HALIM_LINK = 0.4;
const atHalimLink = (ground: StepContext['ground']) => ground !== null && Math.abs(ground.along - ground.length * HALIM_LINK) < 45;
const LOW_CLOUD: Weather = { ...WEATHER.hujan, label: 'Awan rendah', cloudCover: 1, cloudBaseFt: 700, visibilityKm: 3, rain: 0.2, windFromDeg: 250, windKt: 6, gustKt: 0, turbulence: 0.12, qnhHpa: 1009 };

/** Langit jernih dan tenang untuk misi wisata; awan sedikit dan jauh di atas gunung. */
const TOUR_WEATHER: Weather = { ...WEATHER.cerah, cloudCover: 0.2, cloudBaseFt: 13000, windKt: 3, turbulence: 0.02, thermals: 0 };
/** Tempat wisata dianggap dilewati dalam jarak ini (NM). */
const SIGHT_RADIUS = 1;
const visit = (sight: string, text: string, action = 'roll'): ScenarioStep => ({ text, sight, action, done: ({ sightNm }) => sightNm < SIGHT_RADIUS });

export const SCENARIOS: Scenario[] = [
  {
    id: 'perdana', recommended: true, name: 'Terbang perdana', summary: 'Lepas landas dari Halim, belok, dan terbang datar dengan panduan.', minutes: 6,
    start: { place: 'runway', airport: 'WIHH', runway: '24' }, hour: 7.3, weather: 'cerah', fuel: 40, passengers: 0,
    steps: [
      { text: 'Lepas rem parkir', action: 'parkingBrake', done: ({ sim }) => !sim.controls.switches.parkingBrake },
      { text: 'Dorong gas sampai penuh dan jaga garis tengah', action: 'throttle', done: ({ sim }) => sim.controls.throttle > 0.95 },
      { text: 'Pada 55 knot, tarik kemudi pelan-pelan', action: 'pitch', done: airborne },
      { text: 'Menanjak pada 75–85 knot sampai 1.500 kaki', action: 'pitch', done: ({ inst }) => inst.altitudeFt > 1450 },
      { text: 'Miringkan ke kiri dan belok ke arah 150', action: 'roll', done: ({ inst }) => heading(inst, 150, 12) },
      { text: 'Datarkan hidung dan turunkan gas ke sekitar 2.300 RPM', action: 'throttle', done: ({ sim, inst }) => sim.state.engine.rpm < 2420 && Math.abs(inst.verticalSpeedFpm) < 250 },
      { text: 'Tahan ketinggian ini selama 15 detik', action: 'trim', hold: 15, done: ({ inst }) => Math.abs(inst.verticalSpeedFpm) < 500 },
    ],
    finish: 'Kamu sudah bisa lepas landas, belok, dan terbang datar. Lanjutkan ke pelajaran mendarat, atau teruskan terbang.',
  },
  {
    id: 'apron', name: 'Dari apron ke udara', summary: 'Mesin mati di apron Halim. Start, taxi, run-up, lalu lepas landas seperti pilot sungguhan.', minutes: 10,
    start: { place: 'apron', airport: 'WIHH', runway: '24' }, hour: 8, weather: 'cerah', fuel: 40, passengers: 0,
    steps: [
      { text: 'Buka Sistem. Nyalakan Master dan Alternator', action: 'systems', done: ({ sim }) => sim.controls.switches.master && sim.controls.switches.alternator },
      {
        text: `Mode Realistis: nyalakan Pompa bantu ${PRIME.seconds} detik, lalu matikan. Mode lain: otomatis`, action: 'systems',
        done: ({ sim }) => sim.assists.autoPrime || (!sim.controls.switches.fuelPump && sim.state.engine.prime >= PRIME.needed),
      },
      { text: 'Magneto ke R+L, buka gas sedikit, lalu tahan Starter sampai mesin hidup', action: 'systems', done: ({ sim }) => sim.state.engine.running },
      { text: 'Nyalakan Avionik dan Lampu navigasi', action: 'systems', done: ({ sim }) => sim.controls.switches.avionics && sim.controls.switches.navLights },
      { text: 'Samakan indikator arah dengan kompas: Cocokkan di Sistem', action: 'systems', done: ({ inst }) => heading(inst, inst.compassDeg, 4) },
      { text: 'Lepas rem parkir, tambah gas sedikit, dan maju ke taxiway', action: 'parkingBrake', done: ({ ground }) => ground !== null && ground.right > -205 },
      { text: 'Belok kanan di taxiway. Taxi pelan, di bawah 15 knot', action: 'rudder', done: ({ ground }) => ground !== null && ground.along < ground.length * HALIM_LINK + 80 },
      {
        text: 'Belok kiri ke penghubung. Berhenti sebelum landasan dan pasang rem parkir', action: 'parkingBrake',
        done: ({ sim, ground, derived }) => atHalimLink(ground) && ground!.right < -40 && derived.groundSpeedKt < 1 && sim.controls.switches.parkingBrake,
      },
      { text: `Run-up: gas ke ${RUN_UP.targetRpm} RPM, lalu uji magneto R dan L di Sistem`, action: 'throttle', done: ({ sim }) => runUpResult(sim.state.runUp).passed },
      { text: 'Magneto kembali R+L dan gas langsam', action: 'systems', done: ({ sim }) => sim.controls.switches.magnetos === 3 && sim.controls.throttle < 0.2 },
      { text: 'Nyalakan Lampu landing, lepas rem parkir, masuk landasan, dan belok kiri ke arah 245', action: 'rudder', done: ({ derived, ground }) => ground !== null && Math.abs(ground.right) < 12 && Math.abs(((derived.euler.yaw * 57.3 - 245 + 540) % 360) - 180) < 10 },
      { text: 'Gas penuh. Pada 55 knot, tarik kemudi pelan-pelan', action: 'throttle', done: airborne },
      { text: 'Menanjak pada 75–85 knot sampai 1.500 kaki', action: 'pitch', done: ({ inst }) => inst.altitudeFt > 1450 },
    ],
    finish: 'Kamu menyiapkan pesawat dari mesin mati sampai di udara, seperti pilot sungguhan. Teruskan terbang, atau coba di mode Realistis.',
  },
  {
    id: 'mendarat', name: 'Mendarat di Halim', summary: 'Mulai 4 NM dari landasan 24. Ikuti lampu PAPI sampai roda menyentuh.', minutes: 4,
    start: { place: 'final', airport: 'WIHH', runway: '24', distanceNm: 4, speedKt: 85, throttle: 0.42 }, target: { airport: 'WIHH', runway: '24' }, hour: 16.4, weather: 'cerah', fuel: 30, passengers: 1,
    steps: [
      { text: 'Turunkan flap ke 10°, di bawah 110 knot', action: 'flaps', done: ({ sim }) => sim.controls.flapDetent >= 1 },
      { text: 'Kurangi ke 70 knot. PAPI dua merah dua putih berarti sudut pas', action: 'throttle', done: ({ inst, derived }) => inst.airspeedKt < 76 || derived.heightFt < 700 },
      { text: 'Flap penuh, tahan 65 knot, arahkan hidung ke zona sentuh', action: 'flaps', done: ({ sim, derived }) => sim.controls.flapDetent === 3 || derived.heightFt < 200 },
      { text: 'Di atas ambang: gas idle, ratakan, lalu tahan hidung sedikit naik', action: 'throttle', done: ({ sim }) => sim.state.onGround },
      { text: 'Jaga garis tengah dan rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  },
  {
    id: 'angin-samping', name: 'Angin samping di Bandung', summary: 'Landasan 29 yang dikelilingi gunung, dengan angin 13 knot dari kanan.', minutes: 4,
    start: { place: 'final', airport: 'WICC', runway: '29', distanceNm: 4, speedKt: 85, throttle: 0.46 }, target: { airport: 'WICC', runway: '29' }, hour: 15.2, weather: 'angin', fuel: 25, passengers: 1,
    steps: [
      { text: 'Arahkan hidung sedikit ke angin supaya lintasan tetap lurus', action: 'roll', done: ({ derived }) => derived.heightFt < 800 },
      { text: 'Flap 20° cukup saat angin samping. Tahan 68 knot', action: 'flaps', done: ({ derived }) => derived.heightFt < 100 },
      { text: 'Luruskan hidung dengan rudder tepat sebelum menyentuh', action: 'rudder', done: ({ sim }) => sim.state.onGround },
      { text: 'Aileron ke arah angin, lalu rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  },
  {
    id: 'mesin-mati', name: 'Mesin mati', summary: 'Mesin berhenti di 3.800 kaki. Melayang kembali ke Halim tanpa tenaga.', minutes: 5,
    start: { place: 'air', airport: 'WIHH', runway: '24', offsetNm: { along: -1.2, right: 2.2 }, altitudeFt: 3800, headingDeg: 65, speedKt: 95, throttle: 0.7 }, target: { airport: 'WIHH', runway: '24' }, hour: 9.5, weather: 'berawan', fuel: 30, passengers: 0,
    failure: { system: 'engine', afterSeconds: 9 },
    steps: [
      { text: 'Terbang lurus. Sesuatu akan terjadi', done: ({ sim }) => sim.failures.engine },
      { text: 'Mesin mati. Jaga 68 knot untuk melayang paling jauh', action: 'pitch', done: ({ inst, elapsed }) => elapsed > 25 && Math.abs(inst.airspeedKt - 68) < 10 },
      { text: 'Tetap dekat landasan. Turunkan flap hanya setelah pasti sampai', action: 'flaps', done: ({ sim }) => sim.state.onGround },
      { text: 'Rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  },
  {
    id: 'lintas', name: 'Halim ke Bandung', summary: '56 NM melewati Jatiluhur ke cekungan Bandung. Waktu bisa dipercepat.', minutes: 32,
    start: { place: 'runway', airport: 'WIHH', runway: '24' }, target: { airport: 'WICC', runway: '29' }, hour: 6.8, weather: 'berawan', fuel: 45, passengers: 1,
    steps: [
      { text: 'Lepas rem parkir dan lepas landas dari landasan 24', action: 'parkingBrake', done: airborne },
      { text: 'Menanjak ke 7.500 kaki sambil belok ke arah Bandung', action: 'pitch', done: ({ inst }) => inst.altitudeFt > 7200 },
      {
        text: 'Mode Realistis: kurangi campuran pelan-pelan sampai RPM tertinggi. Mode lain: otomatis', action: 'mixture',
        done: ({ sim }) => sim.assists.autoMixture || isMixtureForPower(sim.state.engine),
      },
      { text: 'Nyalakan autopilot mode NAV di panel Sistem, lalu ikuti rute', action: 'systems', done: ({ nav }) => nav.distanceNm < 14 },
      { text: 'Turun ke 4.500 kaki. Landasan Bandung ada di 2.434 kaki', action: 'throttle', done: ({ inst, nav }) => inst.altitudeFt < 4900 || nav.distanceNm < 4 },
      { text: 'Masuk ke final landasan 29 dan mendarat', done: ({ sim, nav }) => sim.state.onGround && nav.distanceNm < 2 },
      { text: 'Rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  },
  {
    id: 'malam', name: 'Jakarta malam hari', summary: 'Lepas landas dari Halim setelah matahari terbenam dan lihat lampu kota.', minutes: 10,
    start: { place: 'runway', airport: 'WIHH', runway: '24' }, target: { airport: 'WIHH', runway: '24' }, hour: 18.9, weather: 'cerah', fuel: 35, passengers: 2,
    steps: [
      { text: 'Lepas rem parkir dan lepas landas', action: 'parkingBrake', done: airborne },
      { text: 'Belok kanan ke arah 330 menuju pusat kota', action: 'roll', done: ({ inst }) => heading(inst, 330, 15) },
      { text: 'Lewati gedung-gedung Sudirman pada 1.800 kaki, lalu kembali mendarat di Halim', done: ({ sim, elapsed }) => sim.state.onGround && elapsed > 90 },
      { text: 'Rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  },
  {
    id: 'ils', name: 'ILS dalam awan', summary: 'Awan rendah menutup Halim. Ikuti jarum localizer dan glideslope sampai landasan terlihat.', minutes: 7,
    start: { place: 'air', airport: 'WIHH', runway: '24', offsetNm: { along: -8, right: 0.6 }, altitudeFt: 2200, headingDeg: 215, speedKt: 90, throttle: 0.55 },
    target: { airport: 'WIHH', runway: '24' }, hour: 7.2, weather: LOW_CLOUD, fuel: 30, passengers: 1,
    conditions: ['Awan dari 600 kaki di atas landasan', 'Jarak pandang 3 km di bawah awan'],
    steps: [
      { text: 'Di dalam awan, percayai instrumen. Terbang ke arah 215 pada 2.200 kaki sampai jarum tegak mulai bergerak', action: 'roll', done: ({ nav }) => nav.localizer !== null && Math.abs(nav.localizer) < 0.8 },
      { text: 'Belok ke arah 245 dan jaga jarum tegak di tengah', action: 'roll', hold: 5, done: ({ nav, inst }) => Math.abs(nav.localizer ?? 9) < 0.3 && heading(inst, 245, 15) },
      { text: 'Tahan 2.200 kaki. Saat jarum datar turun ke tengah, mulai turun', action: 'pitch', done: ({ nav }) => nav.glideslope !== null && nav.glideslope < 0.25 },
      { text: 'Flap 10° dan kurangi gas: turun sekitar 500 kaki/menit, jaga kedua jarum di tengah', action: 'throttle', done: ({ derived }) => derived.heightFt < 650 },
      { text: 'Keluar dari awan. Landasan di depan? Flap penuh, gas idle di atas ambang, lalu mendarat', action: 'flaps', done: ({ sim }) => sim.state.onGround },
      { text: 'Rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  },
  {
    id: 'wisata-kawah', isTour: true, name: 'Kawah Tangkuban Perahu', summary: 'Dari atas kota Bandung, lewat Lembang, sampai ke bibir kawah gunung perahu terbalik.', minutes: 8,
    start: { place: 'air', airport: 'WICC', runway: '29', at: { lat: -6.985, lon: 107.665 }, altitudeFt: 7800, headingDeg: 321, speedKt: 100, throttle: 0.8 }, hour: 7.5, weather: TOUR_WEATHER, fuel: 40, passengers: 2,
    steps: [
      visit('Bandung', 'Terbang ke arah 320 menuju pusat kota Bandung. Tahan 7.800 kaki'),
      visit('Lembang', 'Belok kanan ke utara menuju Lembang'),
      visit('Tangkuban Perahu', 'Kawah Tangkuban Perahu di depan. Tetap di atas 7.800 kaki'),
      { text: 'Putari kawah: miring 20° ke kiri sampai kembali ke arah selatan', action: 'roll', done: ({ inst }) => heading(inst, 180, 25) },
    ],
    finish: 'Kamu sudah melewati Bandung, Lembang, dan kawah Tangkuban Perahu. Bandara Husein ada di selatan kalau mau mendarat.',
  },
  {
    id: 'wisata-waduk', isTour: true, name: 'Tiga waduk Citarum', summary: 'Menyusuri Sungai Citarum ke hulu: Jatiluhur, Cirata, lalu Saguling. Waktu bisa dipercepat.', minutes: 14,
    start: { place: 'air', airport: 'WICC', runway: '29', at: { lat: -6.47, lon: 107.325 }, altitudeFt: 4500, headingDeg: 157, speedKt: 100, throttle: 0.7 }, hour: 16.3, weather: TOUR_WEATHER, fuel: 40, passengers: 2,
    steps: [
      visit('Waduk Jatiluhur', 'Terbang ke arah 155 menuju Waduk Jatiluhur. Tahan 4.500 kaki'),
      visit('Waduk Cirata', 'Belok kanan ke arah 190 dan ikuti sungai ke Waduk Cirata'),
      visit('Waduk Saguling', 'Belok kiri ke arah 150 menuju Waduk Saguling'),
    ],
    finish: 'Kamu sudah menyusuri tiga waduk di Sungai Citarum. Bandara Husein ada di timur kalau mau mendarat.',
  },
  {
    id: 'wisata-gunung', isTour: true, name: 'Salak dan Gede saat pagi', summary: 'Pagi hari di atas Bogor, lalu melewati Gunung Salak dan puncak kembar Gede–Pangrango. Waktu bisa dipercepat.', minutes: 13,
    start: { place: 'air', airport: 'WIHH', runway: '24', at: { lat: -6.53, lon: 106.82 }, altitudeFt: 10800, headingDeg: 197, speedKt: 95, throttle: 1 }, hour: 7, weather: TOUR_WEATHER, fuel: 40, passengers: 1,
    steps: [
      visit('Bogor', 'Terbang ke arah 195 menuju Bogor. Tahan 10.800 kaki'),
      visit('G. Salak', 'Belok sedikit ke kanan, ke arah 207, menuju Gunung Salak'),
      visit('G. Gede–Pangrango', 'Belok kiri ke arah 105 menuju Gede–Pangrango. Puncaknya 9.900 kaki, jadi tahan 10.800 kaki'),
    ],
    finish: 'Kamu sudah melewati Bogor, Gunung Salak, dan Gede–Pangrango. Turun pelan-pelan ke utara kalau mau mendarat di Halim.',
  },
  {
    id: 'wisata-merapi', isTour: true, name: 'Merapi dan Merbabu', summary: 'Melintasi puncak Merapi dan Merbabu saat pagi, lalu ke danau Rawa Pening. Waktu bisa dipercepat.', minutes: 10,
    start: { place: 'air', airport: 'WAHH', runway: '09', at: { lat: -7.625, lon: 110.425 }, altitudeFt: 11200, headingDeg: 14, speedKt: 95, throttle: 1 }, hour: 6.8, weather: TOUR_WEATHER, fuel: 40, passengers: 1,
    steps: [
      visit('G. Merapi', 'Terbang ke arah 015 menuju puncak Merapi. Tahan 11.200 kaki'),
      visit('G. Merbabu', 'Belok sedikit ke kiri, ke utara, menuju Merbabu. Puncaknya 10.200 kaki, jadi tahan 11.200 kaki'),
      visit('Rawa Pening', 'Terus ke utara menuju danau Rawa Pening'),
    ],
    finish: 'Kamu sudah melewati Merapi, Merbabu, dan Rawa Pening. Bandara Semarang ada di utara kalau mau mendarat.',
  },
  {
    id: 'wisata-pesisir', isTour: true, name: 'Pangandaran ke Cilacap', summary: 'Menyusuri pantai selatan: semenanjung Pangandaran, laguna Segara Anakan, lalu Cilacap. Waktu bisa dipercepat.', minutes: 13,
    start: { place: 'air', airport: 'WICN', runway: '07', at: { lat: -7.665, lon: 108.56 }, altitudeFt: 2500, headingDeg: 112, speedKt: 100, throttle: 0.7 }, hour: 16.3, weather: TOUR_WEATHER, fuel: 40, passengers: 2,
    steps: [
      visit('Pangandaran', 'Terbang ke arah 110 menuju semenanjung Pangandaran. Tahan 2.500 kaki'),
      visit('Segara Anakan', 'Belok kiri ke arah 085 menuju laguna Segara Anakan'),
      visit('Cilacap', 'Belok kanan ke arah 105. Pulau Nusakambangan ada di kanan sampai Cilacap'),
    ],
    finish: 'Kamu sudah menyusuri Pangandaran, Segara Anakan, dan Cilacap. Bandara Tunggul Wulung ada di utara kalau mau mendarat.',
  },
  {
    id: 'wisata-semeru', isTour: true, name: 'Bromo dan Semeru', summary: 'Pagi di atas kaldera Bromo, lalu lewat danau Ranu Kumbolo ke puncak tertinggi di Jawa. Waktu bisa dipercepat.', minutes: 7,
    start: { place: 'air', airport: 'WARA', runway: '17', at: { lat: -7.872, lon: 112.965 }, altitudeFt: 13000, headingDeg: 190, speedKt: 90, throttle: 1 }, hour: 6.3, weather: TOUR_WEATHER, fuel: 40, passengers: 1,
    steps: [
      visit('G. Bromo', 'Terbang ke arah 190 menuju Gunung Bromo. Tahan 13.000 kaki'),
      visit('Ranu Kumbolo', 'Terus ke selatan, ke arah 195, menuju danau Ranu Kumbolo'),
      visit('G. Semeru', 'Belok sedikit ke kiri, ke selatan, menuju Semeru. Puncaknya 12.000 kaki, jadi tahan 13.000 kaki'),
    ],
    finish: 'Kamu sudah melewati Bromo, Ranu Kumbolo, dan Semeru. Bandara Malang ada di barat laut kalau mau mendarat.',
  },
  {
    id: 'wisata-ijen', isTour: true, name: 'Raung dan Kawah Ijen', summary: 'Dari kaldera Raung ke danau Kawah Ijen, lalu ke Banyuwangi di tepi Selat Bali. Waktu bisa dipercepat.', minutes: 14,
    start: { place: 'air', airport: 'WADY', runway: '08', at: { lat: -8.17, lon: 113.995 }, altitudeFt: 11700, headingDeg: 48, speedKt: 95, throttle: 1 }, hour: 7, weather: TOUR_WEATHER, fuel: 40, passengers: 1,
    steps: [
      visit('G. Raung', 'Terbang ke arah 050 menuju kaldera Raung. Puncaknya 10.600 kaki, jadi tahan 11.700 kaki'),
      visit('Kawah Ijen', 'Belok kanan ke arah 070 menuju danau Kawah Ijen'),
      visit('Banyuwangi', 'Belok kanan ke arah 140 menuju Banyuwangi. Selat Bali ada di depan'),
    ],
    finish: 'Kamu sudah melewati Raung, Kawah Ijen, dan Banyuwangi. Bandaranya ada di selatan. Turun dulu di atas Selat Bali kalau mau mendarat.',
  },
  {
    id: 'bebas', name: 'Terbang bebas', summary: 'Pilih bandara, jam, cuaca, muatan, dan cara mulai sendiri.', minutes: null,
    start: { place: 'runway', airport: 'WIHH', runway: '24' }, hour: 9, weather: 'cerah', fuel: 40, passengers: 0, steps: [],
  },
];

export const START_PLACES: Record<StartPlace, string> = { runway: 'Di ujung landasan', cold: 'Di landasan, mesin mati', apron: 'Di apron, mesin mati', final: '5 NM sebelum mendarat', air: 'Di udara, 3.000 kaki' };
