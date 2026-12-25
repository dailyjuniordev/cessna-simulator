/** Tombol "Bagikan" di dialog hasil: gambar dan teks lewat menu berbagi perangkat, atau teks disalin bila tidak tersedia. */
import { useEffect, useRef, useState } from 'react';
import { track } from '../core/stats.ts';
import type { ShareInfo } from '../game/share.ts';
import { shareText } from '../game/share.ts';
import { useGame } from './gameContext.ts';
import { shareCard } from './shareCard.ts';

/** Lama kabar di tombol sebelum kembali ke "Bagikan" (ms). */
const NOTICE_MS = 2500;

/** Alamat resmi game dari index.html, supaya tautan tetap benar saat game dibuka dari tempat lain. */
const gameUrl = () => document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content ?? location.href;

export function ShareButton({ info }: { info: ShareInfo }) {
  const game = useGame(), card = useRef<File | null>(null);
  const [notice, setNotice] = useState('');

  // Kartu disiapkan lebih dulu: browser hanya mengizinkan berbagi segera setelah tombol ditekan.
  useEffect(() => {
    let isCurrent = true;
    card.current = null;
    shareCard(info, game.photo(), gameUrl()).then((file) => { if (isCurrent) card.current = file; }).catch((error) => console.warn('Kartu hasil tidak tersedia', error));
    return () => { isCurrent = false; };
  }, [game, info]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const share = async () => {
    const text = shareText(info, gameUrl()), files = card.current ? [card.current] : [];
    try {
      if (files.length && navigator.canShare?.({ files, text })) await navigator.share({ files, text });
      else if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setNotice('Teks disalin'); }
      track('bagikan');
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setNotice('Gagal, coba lagi');
    }
  };

  return <button type="button" onClick={() => void share()}><span aria-live="polite">{notice || 'Bagikan'}</span></button>;
}
