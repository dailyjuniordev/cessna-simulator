/** Misi belajar: jalur berbintang dan latihan tambahan. Urutan jalurnya ada di `PATH`. */
import { PRIME, isMixtureForPower } from '../sim/powerplant.ts';
import { RUN_UP, runUpResult } from '../sim/runUp.ts';
import { airborne, BRAKE_TO_STOP, heading, LAND_WITH_PAPI, onFinal, visit } from './scenarioSteps.ts';
import type { Scenario, StepContext } from './scenarioTypes.ts';
import { WEATHER } from './weather.ts';
import type { Weather } from './weather.ts';

/** Penghubung taxiway yang dipakai misi apron di Halim 24: 40% panjang landasan dari ambang. */
const HALIM_LINK = 0.4;
const atHalimLink = (ground: StepContext['ground']) => ground !== null && Math.abs(ground.along - ground.length * HALIM_LINK) < 45;
/** Awan menutup rapat dari 700 kaki (sekitar 600 kaki di atas Halim) sampai jauh di atas; di bawahnya jarak pandang 3 km. */
const LOW_CLOUD: Weather = { ...WEATHER.hujan, label: 'Awan rendah', cloudCover: 1, cloudBaseFt: 700, visibilityKm: 3, rain: 0.2, windFromDeg: 250, windKt: 6, gustKt: 0, turbulence: 0.12, qnhHpa: 1009 };
/** Langit di atas gunung tetap terbuka, dengan angin barat ringan. */
const MOUNTAIN_WEATHER: Weather = { ...WEATHER.cerah, cloudCover: 0.2, cloudBaseFt: 13000, windFromDeg: 270, windKt: 6 };

export const LESSONS: Scenario[] = [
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
      BRAKE_TO_STOP,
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
      BRAKE_TO_STOP,
    ],
  },
  {
    id: 'malam', name: 'Jakarta malam hari', summary: 'Lepas landas dari Halim setelah matahari terbenam dan lihat lampu kota.', minutes: 10,
    start: { place: 'runway', airport: 'WIHH', runway: '24' }, target: { airport: 'WIHH', runway: '24' }, hour: 18.9, weather: 'cerah', fuel: 35, passengers: 2,
    steps: [
      { text: 'Lepas rem parkir dan lepas landas', action: 'parkingBrake', done: airborne },
      { text: 'Belok kanan ke arah 330 menuju pusat kota', action: 'roll', done: ({ inst }) => heading(inst, 330, 15) },
      { text: 'Lewati gedung-gedung Sudirman pada 1.800 kaki, lalu kembali mendarat di Halim', done: ({ sim, elapsed }) => sim.state.onGround && elapsed > 90 },
      BRAKE_TO_STOP,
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
      BRAKE_TO_STOP,
    ],
  },
  {
    id: 'batal-mendarat', name: 'Batal mendarat di Malang', summary: 'Landasan 35 belum kosong. Batalkan pendaratan, putari landasan, lalu coba lagi.', minutes: 14,
    start: { place: 'final', airport: 'WARA', runway: '35', distanceNm: 3, speedKt: 80, throttle: 0.45 }, target: { airport: 'WARA', runway: '35' }, hour: 13, weather: { ...WEATHER.cerah, windFromDeg: 350, windKt: 6, thermals: 0.4 }, fuel: 30, passengers: 2,
    steps: [
      { text: 'Ikuti lampu PAPI ke landasan 35', action: 'throttle', done: ({ derived }) => derived.heightFt < 300 },
      { text: 'Landasan belum kosong. Batalkan: gas penuh dan angkat hidung', action: 'throttle', done: ({ sim, derived }) => !sim.state.onGround && sim.controls.throttle > 0.9 && derived.climbFpm > 200 },
      { text: 'Naikkan flap bertahap. Menanjak lurus pada 75 knot sampai 2.800 kaki', action: 'flaps', required: 'Untuk mendapat bintang, batalkan pendaratan pertama dan menanjak sampai 2.800 kaki.', done: ({ inst }) => inst.altitudeFt > 2700 },
      { text: 'Belok kiri sampai arah 165. Tahan 2.800 kaki, landasan ada di kiri', action: 'roll', done: ({ inst }) => heading(inst, 166, 20) },
      { text: 'Terus sampai 3 NM melewati ambang, lalu belok kiri dua kali ke final 35', action: 'roll', done: ({ inst, ground }) => ground !== null && ground.along < -1500 && Math.abs(ground.right) < 600 && heading(inst, 346, 30) },
      { text: 'Landasan sudah kosong. Flap penuh, tahan 65 knot, lalu mendarat', action: 'flaps', done: ({ sim }) => sim.state.onGround },
      BRAKE_TO_STOP,
    ],
  },
  {
    id: 'turun-ijen', name: 'Turun dari Ijen', summary: 'Dari 10.500 kaki di dekat kawah ke landasan di tepi Selat Bali. Atur penurunan sejak jauh.', minutes: 14,
    start: { place: 'air', airport: 'WADY', runway: '26', at: { lat: -8.045, lon: 114.23 }, altitudeFt: 10500, headingDeg: 139, speedKt: 100, throttle: 0.5 }, target: { airport: 'WADY', runway: '26' }, hour: 16.8, weather: MOUNTAIN_WEATHER, fuel: 30, passengers: 2,
    steps: [
      visit('Banyuwangi', 'Kurangi gas dan turun 900 kaki/menit ke arah 140, menuju kota Banyuwangi. Jaga di bawah 120 knot', 'throttle'),
      { text: 'Tetap ke arah 140 di atas Selat Bali. Turun sampai 1.500 kaki', action: 'throttle', done: ({ inst }) => inst.altitudeFt < 1800 },
      { text: 'Belok kanan ke final 26, arah 262. Kurangi ke 80 knot dan turunkan flap 10°', action: 'flaps', done: onFinal(262) },
      LAND_WITH_PAPI,
      BRAKE_TO_STOP,
    ],
  },
  {
    id: 'celah-merbabu', name: 'Celah Merbabu', summary: 'Dari selatan Semarang ke Yogyakarta lewat lembah Magelang, karena gunung menutup jalur lurus. Waktu bisa dipercepat.', minutes: 28,
    start: { place: 'air', airport: 'WAHS', runway: '13', at: { lat: -7.2, lon: 110.415 }, altitudeFt: 6500, headingDeg: 170, speedKt: 105, throttle: 0.75 }, target: { airport: 'WAHH', runway: '09' }, hour: 7, weather: { ...MOUNTAIN_WEATHER, cloudCover: 0.35, cloudBaseFt: 9500 }, fuel: 40, passengers: 1,
    steps: [
      visit('Rawa Pening', 'Terbang ke arah 170 menuju danau Rawa Pening. Tahan 6.500 kaki'),
      visit('Magelang', 'Merbabu menutup jalur lurus. Belok kanan ke arah 230 menuju Magelang'),
      { text: 'Belok kiri ke arah 160 dan turun ke 2.300 kaki. Merapi ada di kiri', action: 'throttle', done: ({ inst }) => inst.altitudeFt < 2700 },
      { text: 'Belok kiri ke final 09, arah 088. Kurangi ke 80 knot dan turunkan flap 10°', action: 'flaps', done: onFinal(88) },
      LAND_WITH_PAPI,
      BRAKE_TO_STOP,
    ],
  },
];
