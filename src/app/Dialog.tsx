/** Lembar dialog untuk briefing, jeda, kontrol, buku log, dan hasil penerbangan. */
import { Fragment, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import type { KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import type { DialogPart } from '../game/DialogController.ts';
import { useGame } from './gameContext.ts';
import { ControlGuide, Essentials } from './keys.tsx';
import { Leaderboard } from './Leaderboard.tsx';
import { Briefing, Grades, Logbook, Rewards, Tip } from './results.tsx';
import { Settings } from './Settings.tsx';
import { SharePanel } from './SharePanel.tsx';

function Part({ part }: { part: DialogPart }) {
  switch (part.type) {
    case 'briefing': return <Briefing scenario={part.scenario} isManualRudder={part.isManualRudder} />;
    case 'essentials': return <Essentials />;
    case 'controls': return <ControlGuide />;
    case 'logbook': return <Logbook />;
    case 'settings': return <Settings isFlying />;
    case 'leaderboard': return <Leaderboard date={part.date} />;
    case 'rewards': return <Rewards {...part} />;
    case 'tip': return <Tip text={part.text} />;
    case 'grades': return <Grades result={part.result} />;
    case 'share': return <SharePanel info={part.info} />;
  }
}

export function Dialog() {
  const { dialog } = useGame();
  const { content } = useSyncExternalStore(dialog.store.subscribe, dialog.store.get, dialog.store.get);
  const sheet = useRef<HTMLDivElement>(null), buttons = useRef<HTMLDivElement>(null);

  const isOpen = Boolean(content), share = content?.share;
  // Dipasang sebelum efek yang memindahkan fokus ke tombol dialog, supaya elemen asal fokus masih tercatat.
  // Selama dialog terbuka, bagian lain halaman dibuat inert supaya Tab tidak keluar dari dialog.
  useLayoutEffect(() => {
    if (!isOpen) return;
    const section = document.getElementById('dialog')!, before = document.activeElement as HTMLElement | null;
    const blocked = [...document.body.children].filter((node): node is HTMLElement => node instanceof HTMLElement && node !== section && !node.inert);
    for (const node of blocked) node.inert = true;
    return () => {
      for (const node of blocked) node.inert = false;
      // Hanya di menu: saat terbang, fokus di tombol HUD akan membuat Spasi (rem) ikut menekan tombol itu.
      if (before?.isConnected && before.closest('#menu')) before.focus({ preventScroll: true });
    };
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!content) return;
    sheet.current!.scrollTop = 0;
    sheet.current!.querySelector('#dialog-body')!.scrollTop = 0;
    buttons.current!.querySelector('button')?.focus({ preventScroll: true });
  }, [content]);

  /** Tab di tombol terakhir kembali ke yang pertama, dan sebaliknya. */
  const keepFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') return;
    const items = [...sheet.current!.querySelectorAll<HTMLElement>('button, a[href], input, select, summary, [tabindex]:not([tabindex="-1"])')].filter((node) => !node.closest('[hidden]') && node.offsetParent !== null);
    const first = items[0], last = items.at(-1);
    if (!first || !last) return;
    if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };

  // Dipasang di ujung body supaya lembar ini menutupi HUD dan menu, seperti urutan DOM sebelumnya.
  return createPortal(
    <section id="dialog" className="paper" hidden={!content}>
      {content && (
        <div className={content.wide ? 'sheet wide' : 'sheet'} ref={sheet} role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby={content.text ? 'dialog-text' : undefined} onKeyDown={keepFocus}>
          <h2 id="dialog-title">{content.title}</h2>
          <p id="dialog-text">{content.text ?? ''}</p>
          <div id="dialog-body">{content.body?.map((part, i) => <Part key={`${content.title}-${i}`} part={part} />)}</div>
          <div id="dialog-buttons" className={content.isPlain ? 'plain' : undefined} ref={buttons}>
            {content.buttons.map((button, i) => (
              <Fragment key={button[0]}>
                <button type="button" className={i === 0 && !content.isPlain ? 'primary' : ''} onClick={() => dialog.press(button)}>{button[0]}</button>
                {i === 0 && share && <button type="button" onClick={() => dialog.openShare(share)}>Bagikan</button>}
              </Fragment>
            ))}
          </div>
        </div>
      )}
    </section>,
    document.body,
  );
}
