/** Tantangan harian: pendaratan acak yang sama untuk semua pemain pada tanggal yang sama. */
import { WEATHER } from '../config/weather.ts';
import { createRandom } from '../core/random.ts';
import { DEG } from '../core/units.ts';
import { clock } from '../core/format.ts';
import type { Scenario } from '../config/scenarios.ts';
import type { Weather, WeatherKey } from '../config/weather.ts';
import type { Airport } from '../world/World.ts';

export const DAILY_ID = 'harian';
/** Paket cuaca yang bisa muncul, dengan bobotnya. Badai sengaja tidak ikut. */
const WEATHER_POOL: Array<[WeatherKey, number]> = [['cerah', 4], ['berawan', 4], ['angin', 2], ['kabut', 1], ['hujan', 2]];

/** Kunci tanggal lokal YYYY-MM-DD. */
export const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** Tanggal sebelumnya dari kunci YYYY-MM-DD. */
export function previousDay(key: string) {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d - 1));
}

/** Tanggal pendek dari kunci YYYY-MM-DD, misalnya "25 Des". */
export const shortDate = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

const LINK_PARAM = 'tantangan';

/** Tautan yang membuka tantangan harian. Tanggalnya ikut supaya penerima tahu bila tantangannya sudah berganti. */
export function dailyLink(url: string, key: string) {
  const link = new URL(url);
  link.searchParams.set(LINK_PARAM, key);
  return link.href;
}

/** Tanggal tantangan dari alamat halaman, atau null bila halaman tidak dibuka lewat tautan tantangan. */
export function invitedDate(search: string) {
  const key = new URLSearchParams(search).get(LINK_PARAM);
  return key && /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

/** Benih bilangan bulat dari teks (FNV-1a). */
function seedOf(text: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

function pickWeighted<T>(random: ReturnType<typeof createRandom>, pool: Array<[T, number]>): T {
  let roll = random.next() * pool.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [item, weight] of pool) if ((roll -= weight) < 0) return item;
  return pool[pool.length - 1][0];
}

/** Ujung landasan dengan angin haluan terbesar di bandara itu. */
function endIntoWind(airport: Pick<Airport, 'runways'>, windFromDeg: number) {
  const ends = airport.runways.flatMap((runway) => [runway.low, runway.high]);
  return ends.reduce((best, end) => (Math.cos((end.headingDeg - windFromDeg) * DEG) > Math.cos((best.headingDeg - windFromDeg) * DEG) ? end : best));
}


/** Misi harian: cuacanya sudah berupa objek, dan selalu punya tanggal, kondisi, serta tujuan. */
export type DailyScenario = Scenario & { weather: Weather; date: string; conditions: string[]; target: { airport: string; runway: string } };

/** Misi hari ini. Bentuknya sama dengan objek di SCENARIOS, ditambah `date` dan `conditions`. */
export function dailyChallenge(date: Date, world: { airports: Airport[] }): DailyScenario {
  const key = dateKey(date), random = createRandom(seedOf(`langit-priangan/${key}`));
  const airport = world.airports[Math.floor(random.next() * world.airports.length)];
  const preset = pickWeighted(random, WEATHER_POOL), base = WEATHER[preset];
  const windFromDeg = Math.round(random.range(0, 36)) * 10 % 360;
  const windKt = Math.round(Math.max(0, base.windKt + random.range(-4, 5)));
  const weather = { ...base, windFromDeg, windKt, gustKt: windKt > 10 ? base.gustKt + 3 : base.gustKt };
  const end = endIntoWind(airport, windFromDeg);
  const hour = Math.round(random.range(6.5, 17.5) * 2) / 2, passengers = Math.floor(random.next() * 3);
  const crosswind = Math.round(Math.abs(Math.sin((windFromDeg - end.headingDeg) * DEG)) * windKt);
  const conditions = [
    `${airport.name}, landasan ${end.id}`, base.label, windKt ? `Angin ${String(windFromDeg || 360).padStart(3, '0')}° ${windKt} knot` : 'Tanpa angin', `Pukul ${clock(hour)}`,
  ];
  return {
    id: DAILY_ID, date: key, name: 'Tantangan harian', minutes: 4, conditions,
    summary: `Mendarat di ${airport.name} (${airport.city}), landasan ${end.id}. ${base.label}, angin samping ${crosswind} knot.`,
    start: { place: 'final', airport: airport.code, runway: end.id, distanceNm: 4, speedKt: 85, throttle: 0.42 },
    target: { airport: airport.code, runway: end.id }, hour, weather, fuel: 30, passengers,
    steps: [
      { text: `Ikuti lampu PAPI ke landasan ${end.id}. Dua merah dua putih berarti sudut pas`, action: 'throttle', done: ({ derived }) => derived.heightFt < 200 },
      { text: 'Gas idle di atas ambang, ratakan, lalu sentuh dengan lembut', action: 'pitch', done: ({ sim }) => sim.state.onGround },
      { text: 'Jaga garis tengah dan rem sampai berhenti', action: 'brakes', done: ({ derived }) => derived.groundSpeedKt < 2 },
    ],
  };
}
