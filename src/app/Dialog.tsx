/** Lembar dialog untuk briefing, jeda, kontrol, buku log, dan hasil penerbangan. */
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { DialogPart } from '../game/DialogController.ts';
import { useGame } from './gameContext.ts';
import { ControlGuide, Essentials } from './keys.tsx';
import { Briefing, Grades, Logbook, Rewards } from './results.tsx';
import { Settings } from './Settings.tsx';

function Part({ part }: { part: DialogPart }) {
  switch (part.type) {
    case 'briefing': return <Briefing scenario={part.scenario} isManualRudder={part.isManualRudder} />;
    case 'essentials': return <Essentials />;
    case 'controls': return <ControlGuide />;
    case 'logbook': return <Logbook />;
    case 'settings': return <Settings isFlying />;
    case 'rewards': return <Rewards {...part} />;
    case 'grades': return <Grades result={part.result} />;
  }
}

export function Dialog() {
  const { dialog } = useGame();
  const { content } = useSyncExternalStore(dialog.store.subscribe, dialog.store.get, dialog.store.get);
  const sheet = useRef<HTMLDivElement>(null), buttons = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!content) return;
    sheet.current!.scrollTop = 0;
    sheet.current!.querySelector('#dialog-body')!.scrollTop = 0;
    buttons.current!.querySelector('button')?.focus({ preventScroll: true });
  }, [content]);

  // Dipasang di ujung body supaya lembar ini menutupi HUD dan menu, seperti urutan DOM sebelumnya.
  return createPortal(
    <section id="dialog" className="paper" hidden={!content}>
      {content && (
        <div className={content.wide ? 'sheet wide' : 'sheet'} ref={sheet}>
          <h2 id="dialog-title">{content.title}</h2>
          <p id="dialog-text">{content.text ?? ''}</p>
          <div id="dialog-body">{content.body?.map((part, i) => <Part key={`${content.title}-${i}`} part={part} />)}</div>
          <div id="dialog-buttons" ref={buttons}>
            {content.buttons.map((button, i) => (
              <button key={button[0]} type="button" className={i === 0 ? 'primary' : ''} onClick={() => dialog.press(button)}>{button[0]}</button>
            ))}
          </div>
        </div>
      )}
    </section>,
    document.body,
  );
}
