/**
 * Server papan peringkat tantangan harian.
 * GET /scores?date=YYYY-MM-DD membaca papan; POST /scores menyimpan nilai lalu mengembalikan papan yang baru.
 * Pengenal acak pemain dikirim lewat Authorization. Yang disimpan hanya hash-nya, dan tidak pernah dikirim balik.
 */
import { env } from 'cloudflare:workers';
import { checkName } from '../../src/core/playerName.ts';
import { readBoard, removeOld } from './board.ts';

/** Alamat resmi dan alamat lama, yang tetap diterima selama perpindahan domain. */
const SITES = ['https://mengudara.dailyjunior.dev', 'https://dailyjuniordev.github.io'];
const DAY_MS = 86_400_000, MAX_BODY = 512;

const isLocal = (url: string) => URL.canParse(url) && new URL(url).hostname === 'localhost';
/** Situs resmi, atau game di localhost selama server ini juga berjalan di localhost. */
const isAllowed = (origin: string | null, url: string) => origin !== null && (SITES.includes(origin) || (isLocal(origin) && isLocal(url)));

/** Tanggal lokal pemain bisa berbeda satu hari dari UTC. */
function isCurrent(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  return [-1, 0, 1].some((days) => new Date(Date.now() + days * DAY_MS).toISOString().slice(0, 10) === date);
}

/** Hash pengenal pemain, atau null bila tidak ada atau bentuknya salah. */
async function playerOf(request: Request) {
  const id = /^Bearer ([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!id) return null;
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(id))).toHex();
}

class Rejection extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function readBody(request: Request) {
  const length = Number(request.headers.get('Content-Length'));
  if (!length || length > MAX_BODY) throw new Rejection(413, 'Isi permintaan terlalu besar.');
  const body: unknown = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') throw new Rejection(400, 'Permintaan tidak dikenali.');
  return body as Record<string, unknown>;
}

async function handle(request: Request) {
  const { pathname, searchParams } = new URL(request.url), isWrite = request.method === 'POST';
  if (pathname !== '/scores') throw new Rejection(404, 'Tidak ditemukan.');
  if (!isWrite && request.method !== 'GET') throw new Rejection(405, 'Metode tidak didukung.');
  const { success } = await (isWrite ? env.WRITES : env.READS).limit({ key: request.headers.get('CF-Connecting-IP') ?? 'lokal' });
  if (!success) throw new Rejection(429, 'Terlalu sering. Coba lagi sebentar.');

  const player = await playerOf(request);
  if (!isWrite) {
    const date = searchParams.get('date');
    if (!isCurrent(date)) throw new Rejection(400, 'Tanggal tantangan sudah lewat.');
    return readBoard(env.DB, date, player ?? '');
  }
  if (!player) throw new Rejection(401, 'Pengenal pemain tidak dikenali.');
  const { date, name, score } = await readBody(request);
  if (!isCurrent(date)) throw new Rejection(400, 'Tanggal tantangan sudah lewat.');
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > 100) throw new Rejection(400, 'Nilai tidak dikenali.');
  const checked = checkName(typeof name === 'string' ? name : '');
  if (checked.problem !== null) throw new Rejection(422, checked.problem);
  return readBoard(env.DB, date, player, { player, name: checked.name, score });
}

export default {
  async fetch(request): Promise<Response> {
    const origin = request.headers.get('Origin');
    if (!isAllowed(origin, request.url)) return new Response('Tidak diizinkan', { status: 403 });
    const headers = { 'Access-Control-Allow-Origin': origin!, Vary: 'Origin', 'Cache-Control': 'no-store' };
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '86400' } });
    }
    try {
      return Response.json(await handle(request), { headers });
    } catch (error) {
      if (error instanceof Rejection) return Response.json({ error: error.message }, { status: error.status, headers });
      console.error(JSON.stringify({ message: 'permintaan gagal', method: request.method, error: String(error) }));
      return Response.json({ error: 'Papan peringkat sedang bermasalah. Coba lagi nanti.' }, { status: 500, headers });
    }
  },

  async scheduled(controller) {
    const removed = await removeOld(env.DB, controller.scheduledTime);
    console.log(JSON.stringify({ message: 'nilai lama dihapus', removed }));
  },
} satisfies ExportedHandler;
