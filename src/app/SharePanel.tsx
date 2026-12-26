/** Panel "Bagikan hasil": pratinjau kartu dan caption, dengan tombol untuk mengirim atau menyalinnya. */
import { useEffect, useState } from 'react';
import { track } from '../core/stats.ts';
import type { ShareInfo } from '../game/share.ts';
import { shareText } from '../game/share.ts';
import { useGame } from './gameContext.ts';
import { createShareCard } from './shareCard.ts';
import type { ShareCard } from './shareCard.ts';

/** Lama kabar terlihat (ms). */
const NOTICE_MS = 4000;

/** Alamat resmi game dari index.html, supaya tautan tetap benar saat game dibuka dari tempat lain. */
const gameUrl = () => document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content ?? location.href;

/** Kartu dan alamat pratinjaunya, disiapkan sebelum tombol ditekan: browser hanya mengizinkan berbagi dan menyalin segera setelah ketukan. */
function useShareCard(info: ShareInfo) {
  const game = useGame();
  const [card, setCard] = useState<(ShareCard & { preview: string }) | null>(null);
  const [isFailed, setFailed] = useState(false);
  useEffect(() => {
    let isCurrent = true, preview = '';
    createShareCard(info, game.photo(), gameUrl()).then((made) => {
      if (!isCurrent) return;
      preview = URL.createObjectURL(made.file);
      setCard({ ...made, preview });
    }).catch((error) => { console.warn('Kartu hasil tidak tersedia', error); if (isCurrent) setFailed(true); });
    return () => { isCurrent = false; URL.revokeObjectURL(preview); };
  }, [game, info]);
  return { card, isFailed };
}

export function SharePanel({ info }: { info: ShareInfo }) {
  const { card, isFailed } = useShareCard(info);
  const [notice, setNotice] = useState('');
  const caption = shareText(info, gameUrl());
  const canShare = typeof navigator.share === 'function', canCopyImage = typeof ClipboardItem === 'function';

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const run = async (act: () => Promise<void>, done: string) => {
    try {
      await act();
      setNotice(done);
      track('bagikan');
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setNotice('Gagal. Coba lagi, ya.');
    }
  };
  const send = () => {
    const withCard = card && { files: [card.file], text: caption };
    return navigator.share(withCard && navigator.canShare?.(withCard) ? withCard : { text: caption });
  };
  /** Hanya satu bentuk gambar di papan klip, supaya tidak tertempel dua kali. */
  const copyImage = () => navigator.clipboard.write([new ClipboardItem({ 'image/png': card!.png })]);
  const isWaiting = !card && !isFailed;

  return (
    <div className="share-panel">
      <div className="share-preview">{card ? <img src={card.preview} alt={`Kartu hasil: ${info.title}, nilai ${info.score} dari 100`} /> : <p>{isFailed ? 'Gambar tidak tersedia. Captionnya tetap bisa dibagikan.' : 'Menyiapkan gambar…'}</p>}</div>
      <div className="share-message">
        <p className="share-caption">{caption}</p>
        <div className="share-actions">
          {canShare && <button type="button" className="primary" disabled={isWaiting} onClick={() => void run(send, '')}>Kirim ke aplikasi</button>}
          {canCopyImage && <button type="button" disabled={!card} onClick={() => void run(copyImage, 'Gambar disalin. Tempel di chat.')}>Salin gambar</button>}
          <button type="button" onClick={() => void run(() => navigator.clipboard.writeText(caption), 'Caption disalin. Tempel di chat.')}>Salin caption</button>
        </div>
        <p className="share-notice" role="status">{notice || 'Beberapa aplikasi tidak menyertakan caption. Kalau hilang, salin lalu tempel.'}</p>
      </div>
    </div>
  );
}
