/** Bandara, landasan, dan VOR. Koordinat ambang landasan dari OurAirports (domain publik). */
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
];
