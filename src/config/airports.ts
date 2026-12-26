/**
 * Bandara, landasan, dan VOR. Koordinat ambang landasan dari OurAirports (domain publik), kecuali Semarang, Malang, Madiun, Sumenep,
 * Banyuwangi, dan Jember: di sana datanya kosong, bergeser, atau masih landasan lama sebelum diperpanjang. Angkanya sama dengan `RUNWAY_FIXES` di tools/build_terrain.py.
 */
export const AIRPORTS = [
  {
    code: 'WIHH', name: 'Halim Perdanakusuma', city: 'Jakarta', apronSide: 1,
    runways: [{ widthM: 45, low: { id: '06', lat: -6.27223, lon: 106.878998 }, high: { id: '24', lat: -6.26098, lon: 106.903 } }],
  },
  {
    code: 'WICC', name: 'Husein Sastranegara', city: 'Bandung', apronSide: 1,
    runways: [{ widthM: 45, low: { id: '11', lat: -6.89733, lon: 107.567001 }, high: { id: '29', lat: -6.90392, lon: 107.585999 } }],
  },
  {
    code: 'WIII', name: 'Soekarno-Hatta', city: 'Tangerang', apronSide: -1,
    runways: [
      { widthM: 60, low: { id: '07R', lat: -6.1426, lon: 106.643997 }, high: { id: '25L', lat: -6.13032, lon: 106.674004 } },
      { widthM: 60, low: { id: '07L', lat: -6.12106, lon: 106.639 }, high: { id: '25R', lat: -6.10899, lon: 106.668999 } },
      { widthM: 60, low: { id: '06', lat: -6.113886, lon: 106.644592 }, high: { id: '24', lat: -6.103842, lon: 106.669769 } },
    ],
  },
  {
    code: 'WIHP', name: 'Pondok Cabe', city: 'Tangerang Selatan', apronSide: 1,
    runways: [{ widthM: 45, low: { id: '18', lat: -6.32802, lon: 106.764999 }, high: { id: '36', lat: -6.34591, lon: 106.764 } }],
  },
  {
    code: 'WICB', name: 'Budiarto', city: 'Curug', apronSide: 1,
    runways: [
      { widthM: 30, low: { id: '12', lat: -6.28804, lon: 106.560997 }, high: { id: '30', lat: -6.29618, lon: 106.574997 } },
      { widthM: 45, low: { id: '04R', lat: -6.2953, lon: 106.568001 }, high: { id: '22L', lat: -6.28484, lon: 106.578003 } },
    ],
  },
  {
    code: 'WICA', name: 'Kertajati', city: 'Majalengka', apronSide: 1,
    runways: [{ widthM: 60, low: { id: '14', lat: -6.636989, lon: 108.15683 }, high: { id: '32', lat: -6.657753, lon: 108.174294 } }],
  },
  {
    code: 'WICD', name: 'Cakrabhuwana', city: 'Cirebon', apronSide: -1,
    runways: [{ widthM: 30, low: { id: '04', lat: -6.76046, lon: 108.536003 }, high: { id: '22', lat: -6.75184, lon: 108.542999 } }],
  },
  {
    code: 'WICM', name: 'Wiriadinata', city: 'Tasikmalaya', apronSide: 1,
    runways: [{ widthM: 20, low: { id: '15', lat: -7.34242, lon: 108.242996 }, high: { id: '33', lat: -7.35078, lon: 108.249001 } }],
  },
  {
    code: 'WICN', name: 'Nusawiru', city: 'Pangandaran', apronSide: 1,
    runways: [{ widthM: 30, low: { id: '07', lat: -7.72185, lon: 108.483002 }, high: { id: '25', lat: -7.71805, lon: 108.495003 } }],
  },
  {
    code: 'WAHL', name: 'Tunggul Wulung', city: 'Cilacap', apronSide: -1,
    runways: [{ widthM: 30, low: { id: '13', lat: -7.64074, lon: 109.028999 }, high: { id: '31', lat: -7.64937, lon: 109.039001 } }],
  },
  {
    code: 'WAHS', name: 'Jenderal Ahmad Yani', city: 'Semarang', apronSide: -1,
    runways: [{ widthM: 45, low: { id: '13', lat: -6.9623, lon: 110.3633 }, high: { id: '31', lat: -6.9773, lon: 110.381 } }],
  },
  {
    code: 'WAHQ', name: 'Adi Soemarmo', city: 'Solo', apronSide: -1,
    runways: [{ widthM: 45, low: { id: '08', lat: -7.51863, lon: 110.745003 }, high: { id: '26', lat: -7.51354, lon: 110.767998 } }],
  },
  {
    code: 'WAHH', name: 'Adisutjipto', city: 'Yogyakarta', apronSide: -1,
    runways: [{ widthM: 45, low: { id: '09', lat: -7.78856, lon: 110.421997 }, high: { id: '27', lat: -7.7878, lon: 110.442001 } }],
  },
  {
    code: 'WAHI', name: 'Yogyakarta International', city: 'Kulon Progo', apronSide: -1,
    runways: [{ widthM: 45, low: { id: '11', lat: -7.900259, lon: 110.043411 }, high: { id: '29', lat: -7.910358, lon: 110.071091 } }],
  },
  {
    code: 'WARR', name: 'Juanda', city: 'Surabaya', apronSide: -1,
    runways: [{ widthM: 45, low: { id: '10', lat: -7.37765, lon: 112.773003 }, high: { id: '28', lat: -7.38201, lon: 112.800003 } }],
  },
  {
    code: 'WARA', name: 'Abdulrachman Saleh', city: 'Malang', apronSide: 1,
    runways: [{ widthM: 40, low: { id: '17', lat: -7.91839, lon: 112.71181 }, high: { id: '35', lat: -7.94036, lon: 112.71716 } }],
  },
  {
    code: 'WARI', name: 'Iswahyudi', city: 'Madiun', apronSide: -1,
    runways: [{ widthM: 57, low: { id: '17R', lat: -7.60366, lon: 111.43252 }, high: { id: '35L', lat: -7.63123, lon: 111.43442 } }],
  },
  {
    code: 'WARD', name: 'Dhoho', city: 'Kediri', apronSide: 1,
    runways: [{ widthM: 45, low: { id: '14', lat: -7.737361, lon: 111.938202 }, high: { id: '32', lat: -7.761772, lon: 111.955421 } }],
  },
  {
    code: 'WART', name: 'Trunojoyo', city: 'Sumenep', apronSide: -1,
    runways: [{ widthM: 30, low: { id: '12', lat: -7.0182, lon: 113.88171 }, high: { id: '30', lat: -7.0265, lon: 113.89353 } }],
  },
  {
    code: 'WARE', name: 'Notohadinegoro', city: 'Jember', apronSide: 1,
    runways: [{ widthM: 30, low: { id: '02', lat: -8.24874, lon: 113.69212 }, high: { id: '20', lat: -8.23429, lon: 113.69566 } }],
  },
  {
    code: 'WADY', name: 'Banyuwangi', city: 'Blimbingsari', apronSide: 1,
    runways: [{ widthM: 45, low: { id: '08', lat: -8.31185, lon: 114.32899 }, high: { id: '26', lat: -8.30856, lon: 114.35092 } }],
  },
];

export const VORS = [
  { code: 'HLM', name: 'Halim', mhz: 113.3, lat: -6.27194, lon: 106.887001 },
  { code: 'BND', name: 'Bandung', mhz: 117.0, lat: -6.88208, lon: 107.512001 },
  { code: 'CKG', name: 'Cengkareng', mhz: 113.6, lat: -6.18789, lon: 106.529999 },
  { code: 'BTO', name: 'Budiarto', mhz: 115.8, lat: -6.29248, lon: 106.583 },
];

/** Tempat bernama di peta. `note` tampil saat pemain melewatinya dalam misi wisata. */
export const LANDMARKS: Array<{ name: string; lat: number; lon: number; note?: string }> = [
  { name: 'Jakarta', lat: -6.19, lon: 106.823 },
  { name: 'Bogor', lat: -6.595, lon: 106.8, note: 'Bogor, kota hujan di kaki Gunung Salak' },
  { name: 'Bandung', lat: -6.917, lon: 107.61, note: 'Bandung, kota di cekungan bekas danau purba' },
  { name: 'Lembang', lat: -6.812, lon: 107.617, note: 'Lembang, tempat Observatorium Bosscha' },
  { name: 'G. Gede–Pangrango', lat: -6.782, lon: 106.97, note: 'Pangrango 3.019 m dan Gede 2.958 m' },
  { name: 'G. Salak', lat: -6.72, lon: 106.735, note: 'Gunung Salak, 2.211 m' },
  { name: 'Tangkuban Perahu', lat: -6.76, lon: 107.6, note: 'Tangkuban Perahu, 2.084 m. Artinya perahu terbalik' },
  { name: 'Waduk Jatiluhur', lat: -6.534, lon: 107.352, note: 'Waduk Jatiluhur, waduk terbesar di Indonesia' },
  { name: 'Waduk Cirata', lat: -6.726, lon: 107.313, note: 'Waduk Cirata, dengan panel surya terapung' },
  { name: 'Waduk Saguling', lat: -6.927, lon: 107.42, note: 'Waduk Saguling, paling hulu dari ketiganya' },
  { name: 'G. Merapi', lat: -7.541, lon: 110.446, note: 'Gunung Merapi, salah satu gunung api paling aktif di Indonesia' },
  { name: 'G. Merbabu', lat: -7.454, lon: 110.44, note: 'Gunung Merbabu, tetangga Merapi di sebelah utara' },
  { name: 'Rawa Pening', lat: -7.285, lon: 110.43, note: 'Rawa Pening, danau di dekat Ambarawa' },
  { name: 'Magelang', lat: -7.47, lon: 110.22, note: 'Magelang, kota di lembah antara Merbabu dan Sumbing' },
  { name: 'Pangandaran', lat: -7.703, lon: 108.656, note: 'Pangandaran, semenanjung kecil dengan pantai di dua sisi' },
  { name: 'Segara Anakan', lat: -7.69, lon: 108.83, note: 'Segara Anakan, laguna dengan hutan bakau di balik Nusakambangan' },
  { name: 'Cilacap', lat: -7.735, lon: 109.01, note: 'Cilacap, kota pelabuhan di pesisir selatan' },
  { name: 'G. Bromo', lat: -7.942, lon: 112.953, note: 'Gunung Bromo, di dalam kaldera Tengger' },
  { name: 'Ranu Kumbolo', lat: -8.05, lon: 112.921, note: 'Ranu Kumbolo, danau di jalur pendakian Semeru' },
  { name: 'G. Semeru', lat: -8.108, lon: 112.922, note: 'Gunung Semeru, gunung tertinggi di Jawa' },
  { name: 'G. Raung', lat: -8.126, lon: 114.046, note: 'Gunung Raung, dengan kaldera besar di puncaknya' },
  { name: 'Kawah Ijen', lat: -8.058, lon: 114.242, note: 'Kawah Ijen, danau kawah yang airnya sangat asam' },
  { name: 'Banyuwangi', lat: -8.212, lon: 114.375, note: 'Banyuwangi, kota di ujung timur Jawa, berseberangan dengan Bali' },
];
