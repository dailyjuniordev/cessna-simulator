/** Papan peringkat tantangan harian: sepuluh teratas, posisi pemain, dan formulir untuk mengirim nilai. */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { Board } from '../config/leaderboard.ts';
import { fetchBoard, savedPlayer, submitScore } from '../core/leaderboard.ts';
import { NAME_MAX, checkName } from '../core/playerName.ts';
import { useGame } from './gameContext.ts';

export function BoardList({ board: { entries, you } }: { board: Board }) {
  if (!entries.length) return <p className="board-status">Belum ada nilai hari ini. Jadilah yang pertama!</p>;
  const rows = entries.map((entry, i) => ({ ...entry, rank: i + 1 }));
  const isApart = you !== null && you.rank > rows.length;
  if (isApart) rows.push({ ...you, isYou: true });
  return (
    <ol className="board-list">
      {rows.map(({ rank, name, score, isYou }) => (
        <li key={rank} className={isYou ? (isApart ? 'you apart' : 'you') : undefined}><i>{rank}</i><span>{isYou ? `${name} (kamu)` : name}</span><b>{score}</b></li>
      ))}
    </ol>
  );
}

export function Leaderboard({ date }: { date: string }) {
  const best = useGame().progress.dailyBest(date), nameId = useId(), problemId = useId();
  const [board, setBoard] = useState<Board | null>(null);
  const [failure, setFailure] = useState('');
  const [name, setName] = useState(() => savedPlayer()?.name ?? '');
  const [problem, setProblem] = useState('');
  const [isSending, setSending] = useState(false);
  const [isRenaming, setRenaming] = useState(false);
  /** Papan dari kiriman nilai lebih baru daripada pembacaan yang masih berjalan. */
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    setFailure('');
    try {
      const next = await fetchBoard(date);
      if (turn === latest.current) setBoard(next);
    } catch (error) {
      if (turn === latest.current) setFailure((error as Error).message);
    }
  }, [date]);
  useEffect(() => { void refresh(); return () => { latest.current++; }; }, [refresh]);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (best === null || isSending) return;
    const checked = checkName(name);
    if (checked.problem !== null) { setProblem(checked.problem); return; }
    const turn = ++latest.current;
    setProblem(''); setSending(true);
    try {
      const next = await submitScore({ date, name: checked.name, score: best });
      if (turn !== latest.current) return;
      setBoard(next); setName(checked.name); setRenaming(false);
    } catch (error) {
      if (turn === latest.current) setProblem((error as Error).message);
    } finally {
      setSending(false);
    }
  };

  if (failure) return <div className="board"><p className="board-status" role="alert">{failure}<button type="button" onClick={() => void refresh()}>Coba lagi</button></p></div>;
  if (!board) return <div className="board"><p className="board-status" role="status">Memuat papan peringkat…</p></div>;
  const { you, total } = board, hasNews = best !== null && (you === null || best > you.score);
  return (
    <div className="board">
      {best === null && !you && <p className="board-status">Selesaikan tantangan hari ini di landasan tujuan untuk ikut.</p>}
      {you && !isRenaming && (
        <p className="board-status" role="status">
          <span>Kamu peringkat <b>{you.rank}</b> dari {total} pemain.</span>
          {!hasNews && best !== null && <button type="button" onClick={() => setRenaming(true)}>Ganti nama</button>}
        </p>
      )}
      {(hasNews || isRenaming) && (
        <form className="board-form" onSubmit={(event) => void send(event)} noValidate>
          <label htmlFor={nameId}>Nama di papan peringkat
            <input id={nameId} type="text" value={name} maxLength={NAME_MAX} autoComplete="off" autoCapitalize="words" spellCheck={false} aria-invalid={Boolean(problem)} aria-describedby={problemId} onChange={(event) => { setName(event.target.value); setProblem(''); }} />
          </label>
          <button type="submit" className="primary" disabled={isSending}>{isSending ? 'Mengirim…' : isRenaming ? 'Simpan nama' : `Kirim nilai ${best}`}</button>
          <p id={problemId} className={problem ? 'problem' : undefined} role={problem ? 'alert' : undefined}>{problem || 'Semua pemain bisa melihat nama dan nilaimu, jadi jangan pakai nama lengkap. Datanya dihapus setelah 30 hari.'}</p>
        </form>
      )}
      <BoardList board={board} />
    </div>
  );
}
