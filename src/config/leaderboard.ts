/** Alamat server papan peringkat tanpa garis miring di akhir. Kosong berarti papan peringkat tidak ditampilkan. */
export const LEADERBOARD_URL: string = 'https://mengudara-leaderboard.muhammadihsan076.workers.dev';

/** Server lokal dari `npm run dev` di folder leaderboard/, dipakai saat game dibuka dari localhost. */
export const LOCAL_LEADERBOARD_URL = 'http://localhost:8788';

/** Papan satu hari, seperti yang dikirim server. */
export interface Board {
  date: string;
  /** Sepuluh nilai teratas, berurutan. */
  entries: Array<{ name: string; score: number; isYou: boolean }>;
  /** Banyak pemain di papan hari itu. */
  total: number;
  /** Posisi pemain ini, atau null bila belum mengirim nilai. */
  you: { name: string; score: number; rank: number } | null;
}
