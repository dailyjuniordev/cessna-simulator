/** Papan peringkat satu hari di D1. Nilai sama diurutkan menurut siapa yang lebih dulu mendapatkannya. */
import type { Board } from '../../src/config/leaderboard.ts';

const TOP = 10, KEEP_DAYS = 30, DAY_MS = 86_400_000;

/** Simpan nilai. Tiap pemain punya satu baris per hari, dan hanya nilai terbaiknya yang dipakai. */
const SAVE = `INSERT INTO scores (date, player, name, score, scored_at) VALUES (?1, ?2, ?3, ?4, ?5)
  ON CONFLICT (date, player) DO UPDATE SET name = excluded.name,
    scored_at = CASE WHEN excluded.score > score THEN excluded.scored_at ELSE scored_at END, score = MAX(score, excluded.score)`;
const LIST = 'SELECT player, name, score FROM scores WHERE date = ?1 ORDER BY score DESC, scored_at, player LIMIT ?2';
const COUNT = 'SELECT COUNT(*) AS total FROM scores WHERE date = ?1';
const YOU = `SELECT me.name, me.score, 1 + (SELECT COUNT(*) FROM scores other WHERE other.date = me.date AND (other.score > me.score
    OR (other.score = me.score AND (other.scored_at, other.player) < (me.scored_at, me.player)))) AS rank
  FROM scores me WHERE me.date = ?1 AND me.player = ?2`;

export interface Entry { player: string; name: string; score: number }

/** @param entry nilai yang disimpan dulu sebelum papan dibaca */
export async function readBoard(db: D1Database, date: string, player: string, entry?: Entry): Promise<Board> {
  const save = entry ? [db.prepare(SAVE).bind(date, entry.player, entry.name, entry.score, Date.now())] : [];
  const results = await db.batch([...save, db.prepare(LIST).bind(date, TOP), db.prepare(COUNT).bind(date), db.prepare(YOU).bind(date, player)]);
  const [list, count, you] = results.slice(save.length);
  return {
    date,
    entries: (list.results as Entry[]).map(({ player: owner, name, score }) => ({ name, score, isYou: owner === player })),
    total: (count.results as Array<{ total: number }>)[0].total,
    you: (you.results as Array<NonNullable<Board['you']>>)[0] ?? null,
  };
}

/** Hapus nilai yang lebih tua dari 30 hari. */
export async function removeOld(db: D1Database, now: number) {
  const oldest = new Date(now - KEEP_DAYS * DAY_MS).toISOString().slice(0, 10);
  const { meta } = await db.prepare('DELETE FROM scores WHERE date < ?1').bind(oldest).run();
  return meta.changes;
}
