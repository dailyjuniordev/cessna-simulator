/** Klien papan peringkat. Pengenal pemain adalah angka acak di perangkat ini, dan baru dibuat saat pemain mengirim nilai. */
import { LEADERBOARD_URL, LOCAL_LEADERBOARD_URL } from '../config/leaderboard.ts';
import type { Board } from '../config/leaderboard.ts';
import { load, save } from './storage.ts';

const SETTING = 'player', TIMEOUT_MS = 10_000;

/** Pengenal rahasia dan nama terakhir yang dipakai pemain. */
export interface Player { id: string; name: string }

const serverUrl = () => (typeof location !== 'undefined' && location.hostname === 'localhost' ? LOCAL_LEADERBOARD_URL : LEADERBOARD_URL);
export const isLeaderboardAvailable = () => typeof location !== 'undefined' && Boolean(serverUrl());
export const savedPlayer = () => load<Player | null>(SETTING, null);

/** Kegagalan dengan pesan yang bisa langsung dibaca pemain. */
export class BoardError extends Error {}

async function request(path: string, player: Player | null, init: RequestInit = {}): Promise<Board> {
  const headers: Record<string, string> = player ? { Authorization: `Bearer ${player.id}` } : {};
  if (init.body) headers['Content-Type'] = 'application/json';
  let response: Response;
  try {
    response = await fetch(serverUrl() + path, { ...init, headers, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch {
    throw new BoardError('Papan peringkat tidak bisa dihubungi. Periksa koneksi internetmu.');
  }
  const body = await response.json().catch(() => null) as (Board & { error?: string }) | null;
  if (!response.ok || !body) throw new BoardError(body?.error ?? 'Papan peringkat sedang bermasalah. Coba lagi nanti.');
  return body;
}

export const fetchBoard = (date: string) => request(`/scores?date=${date}`, savedPlayer());

/** Kirim nilai dengan nama yang sudah diperiksa `checkName`. */
export function submitScore({ date, name, score }: { date: string; name: string; score: number }) {
  const player: Player = { id: savedPlayer()?.id ?? crypto.randomUUID(), name };
  save(SETTING, player);
  return request('/scores', player, { method: 'POST', body: JSON.stringify({ date, name, score }) });
}
