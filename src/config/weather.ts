/** Paket cuaca siap pakai. */
const base = { windFromDeg: 230, windKt: 5, gustKt: 0, turbulence: 0.08, thermals: 0.2, qnhHpa: 1011, tempOffsetC: 13, cloudCover: 0.3, cloudBaseFt: 4200, visibilityKm: 40, rain: 0 };
export const WEATHER = {
  cerah: { ...base, label: 'Cerah' },
  berawan: { ...base, label: 'Berawan', cloudCover: 0.6, cloudBaseFt: 3600, visibilityKm: 28, windKt: 8, turbulence: 0.2, thermals: 0.5 },
  angin: { ...base, label: 'Angin samping', windKt: 13, gustKt: 5, turbulence: 0.3, thermals: 0.2, windFromDeg: 5 },
  kabut: { ...base, label: 'Kabut asap', visibilityKm: 6, cloudCover: 0.15, windKt: 2, turbulence: 0.03, thermals: 0.05 },
  hujan: { ...base, label: 'Hujan', cloudCover: 0.95, cloudBaseFt: 2600, visibilityKm: 9, rain: 0.8, windKt: 11, gustKt: 6, turbulence: 0.35, thermals: 0, qnhHpa: 1006, tempOffsetC: 9 },
  badai: { ...base, label: 'Badai', cloudCover: 1, cloudBaseFt: 1900, visibilityKm: 6, rain: 1, windKt: 19, gustKt: 14, turbulence: 0.85, thermals: 0.6, qnhHpa: 1003, tempOffsetC: 8 },
};
export type Weather = typeof WEATHER.cerah;
export type WeatherKey = keyof typeof WEATHER;
