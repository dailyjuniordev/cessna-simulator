/** Papan peringkat: urutan, baris pemain sendiri, dan keadaan kosong. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToString } from 'react-dom/server';
import { BoardList } from '../src/app/Leaderboard.tsx';

const entries = Array.from({ length: 10 }, (_, i) => ({ name: `Pilot ${i + 1}`, score: 99 - i, isYou: false }));
const board = { date: '2026-12-25', entries, total: 40, you: null };
const render = (change = {}) => renderToString(<BoardList board={{ ...board, ...change }} />);

test('Pemain di luar sepuluh besar mendapat baris sendiri', () => {
  assert.doesNotMatch(render(), /kamu/);
  const html = render({ you: { name: 'Budi', score: 60, rank: 23 } });
  assert.match(html, /<li class="you apart"><i>23<\/i><span>Budi \(kamu\)<\/span><b>60<\/b>/);
});

test('Pemain di sepuluh besar ditandai tanpa baris ganda', () => {
  const html = render({ entries: entries.map((entry, i) => ({ ...entry, isYou: i === 1 })), you: { name: 'Pilot 2', score: 98, rank: 2 } });
  assert.equal(html.match(/<li/g)?.length, 10);
  assert.equal(html.match(/kamu/g)?.length, 1);
});

test('Papan kosong mengajak pemain menjadi yang pertama', () => assert.match(render({ entries: [], total: 0 }), /Jadilah yang pertama/));
