import { env, exports } from 'cloudflare:workers';
import { beforeEach, expect, it } from 'vite-plus/test';
import migration from '../migrations/0001_scores.sql?raw';
import type { Board } from '../../src/config/leaderboard.ts';
import { removeOld } from '../src/board.ts';

const SITE = 'https://mengudara.dailyjunior.dev', OLD_SITE = 'https://dailyjuniordev.github.io', URL_BASE = 'https://papan.test/scores';
const dayFrom = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const today = dayFrom(0);
let address = 0;

const call = (init: RequestInit & { headers?: Record<string, string> }, url = URL_BASE) =>
  exports.default.fetch(url, { ...init, headers: { Origin: SITE, 'CF-Connecting-IP': `10.0.0.${address++}`, ...init.headers } });

function submit(id: string, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  const text = JSON.stringify({ date: today, ...body });
  return call({ method: 'POST', body: text, headers: { Authorization: `Bearer ${id}`, 'Content-Length': String(text.length), ...headers } });
}
const read = (id?: string, date = today) => call({ headers: id ? { Authorization: `Bearer ${id}` } : {} }, `${URL_BASE}?date=${date}`);
const board = async (response: Promise<Response>) => { const r = await response; expect(r.status).toBe(200); return r.json<Board>(); };

beforeEach(async () => {
  await env.DB.prepare('DROP TABLE IF EXISTS scores').run();
  for (const statement of migration.split(';').map((part) => part.trim()).filter(Boolean)) await env.DB.prepare(statement).run();
});

it('mengurutkan nilai dan menandai pemain sendiri', async () => {
  const [budi, sari] = [crypto.randomUUID(), crypto.randomUUID()];
  await board(submit(budi, { name: 'Budi', score: 70 }));
  const after = await board(submit(sari, { name: 'Sari', score: 90 }));
  expect(after.entries).toEqual([{ name: 'Sari', score: 90, isYou: true }, { name: 'Budi', score: 70, isYou: false }]);
  expect(after.you).toEqual({ name: 'Sari', score: 90, rank: 1 });
  expect((await board(read(budi))).you?.rank).toBe(2);
  expect((await board(read())).you).toBeNull();
});

it('menyimpan satu baris per pemain dengan nilai terbaiknya, dan nama terbaru', async () => {
  const id = crypto.randomUUID();
  await board(submit(id, { name: 'Budi', score: 80 }));
  const after = await board(submit(id, { name: 'Budi Baru', score: 60 }));
  expect(after.total).toBe(1);
  expect(after.you).toEqual({ name: 'Budi Baru', score: 80, rank: 1 });
});

it('nilai sama: yang lebih dulu ada di atas, juga di luar sepuluh besar', async () => {
  const ids = Array.from({ length: 12 }, () => crypto.randomUUID());
  for (const [i, id] of ids.entries()) {
    await board(submit(id, { name: `Pilot ${i}`, score: 75 }));
    await env.DB.prepare('UPDATE scores SET scored_at = ?1 WHERE name = ?2').bind(i, `Pilot ${i}`).run();
  }
  const last = await board(read(ids[11]));
  expect(last.entries.map(({ name }) => name)).toEqual(ids.slice(0, 10).map((_, i) => `Pilot ${i}`));
  expect(last.total).toBe(12);
  expect(last.you?.rank).toBe(12);
});

it('tidak pernah mengirim atau menyimpan pengenal pemain apa adanya', async () => {
  const id = crypto.randomUUID(), response = await submit(id, { name: 'Budi', score: 80 });
  const { player } = (await env.DB.prepare('SELECT player FROM scores').first<{ player: string }>())!;
  const text = await response.text();
  expect(player).toMatch(/^[\da-f]{64}$/);
  expect(text).not.toContain(id);
  expect(text).not.toContain(player);
});

it('menolak nilai, nama, tanggal, dan pengenal yang salah', async () => {
  const id = crypto.randomUUID();
  for (const score of [-1, 101, 50.5, '90', null]) expect((await submit(id, { name: 'Budi', score })).status).toBe(400);
  for (const name of ['', 'B', 'kont0l', '<b>Budi</b>', 'x'.repeat(17), 7]) expect((await submit(id, { name, score: 80 })).status).toBe(422);
  for (const date of [dayFrom(-3), dayFrom(3), 'kemarin', null]) expect((await submit(id, { date, name: 'Budi', score: 80 })).status).toBe(400);
  expect((await submit('bukan-uuid', { name: 'Budi', score: 80 })).status).toBe(401);
  expect((await submit(id, { name: 'Budi', score: 80, extra: 'x'.repeat(600) })).status).toBe(413);
  expect((await board(read())).total).toBe(0);
});

it('hanya melayani situs resmi', async () => {
  expect((await submit(crypto.randomUUID(), { name: 'Budi', score: 80 }, { Origin: 'https://lain.test' })).status).toBe(403);
  expect((await submit(crypto.randomUUID(), { name: 'Budi', score: 80 }, { Origin: 'http://localhost:5173' })).status).toBe(403);
  for (const site of [SITE, OLD_SITE]) {
    const preflight = await call({ method: 'OPTIONS', headers: { Origin: site } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(site);
  }
});

it('membatasi kiriman beruntun dari satu alamat', async () => {
  const statuses: number[] = [];
  for (let i = 0; i < 8; i++) statuses.push((await submit(crypto.randomUUID(), { name: 'Budi', score: 80 }, { 'CF-Connecting-IP': '10.9.9.9' })).status);
  expect(statuses.filter((status) => status === 200)).toHaveLength(6);
  expect(statuses.at(-1)).toBe(429);
});

it('menghapus nilai yang lebih tua dari 30 hari', async () => {
  const insert = env.DB.prepare("INSERT INTO scores VALUES (?1, 'a', 'Budi', 80, 0)");
  await env.DB.batch([insert.bind(dayFrom(-31)), insert.bind(dayFrom(-29))]);
  expect(await removeOld(env.DB, Date.now())).toBe(1);
  expect((await env.DB.prepare('SELECT date FROM scores').first<{ date: string }>())?.date).toBe(dayFrom(-29));
});
