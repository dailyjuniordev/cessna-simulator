/**
 * Penerbangan yang bisa dipilih. Semuanya berupa data: menambah misi berarti menambah satu objek.
 * `steps[].done` menerima { sim, inst, derived, nav, elapsed }.
 */
const airborne = ({ sim, derived }) => !sim.state.onGround && derived.heightFt > 60;
const heading = (inst, goal, tolerance) => Math.abs(((inst.headingDeg - goal + 540) % 360) - 180) < tolerance;

export const SCENARIOS = [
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
    id: 'bebas', name: 'Terbang bebas', summary: 'Pilih bandara, jam, cuaca, muatan, dan cara mulai sendiri.', minutes: null,
    start: { place: 'runway', airport: 'WIHH', runway: '24' }, hour: 9, weather: 'cerah', fuel: 40, passengers: 0, steps: [],
  },
];

export const START_PLACES = { runway: 'Di ujung landasan', cold: 'Di landasan, mesin mati', final: '5 NM sebelum mendarat', air: 'Di udara, 3.000 kaki' };
