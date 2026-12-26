/** Misi wisata: terbang santai melewati beberapa tempat, tanpa nilai. */
import { heading, visit } from './scenarioSteps.ts';
import type { Scenario } from './scenarioTypes.ts';
import { WEATHER } from './weather.ts';
import type { Weather } from './weather.ts';

/** Langit jernih dan tenang untuk misi wisata; awan sedikit dan jauh di atas gunung. */
const TOUR_WEATHER: Weather = { ...WEATHER.cerah, cloudCover: 0.2, cloudBaseFt: 13000, windKt: 3, turbulence: 0.02, thermals: 0 };

export const TOURS: Scenario[] = [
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
];
