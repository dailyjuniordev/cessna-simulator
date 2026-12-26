/** Isi lembar dialog sebagai data polos; komponen React Dialog yang menggambarnya. */
import type { Scenario } from '../config/scenarios.ts';
import { Store } from '../core/Store.ts';
import type { LandingResult } from './LandingJudge.ts';
import type { ShareInfo } from './share.ts';

/** Hasil `Progress.complete` yang ditampilkan sebagai bintang. */
export interface MissionOutcome { stars: number; gained: number; unlocked: string | null }

export type DialogPart =
  | { type: 'briefing'; scenario: Scenario; isManualRudder: boolean }
  | { type: 'essentials' }
  | { type: 'controls' }
  | { type: 'logbook' }
  | { type: 'settings' }
  | { type: 'leaderboard'; date: string }
  | { type: 'rewards'; outcome: MissionOutcome | null; unlockedName?: string; stampName?: string; streak?: number }
  | { type: 'tip'; text: string }
  | { type: 'grades'; result: LandingResult }
  | { type: 'share'; info: ShareInfo };

/** Tombol pertama menjadi tombol utama. */
export type DialogButton = [label: string, act: () => void];

/** `share` menambah tombol Bagikan setelah tombol utama. `isPlain`: tombol utamanya ada di isi dialog, jadi tombol di bawah tidak ditonjolkan. */
export interface DialogContent { title: string; text?: string; body?: DialogPart[]; buttons: DialogButton[]; wide?: boolean; share?: ShareInfo | null; isPlain?: boolean }

export class DialogController {
  readonly store = new Store<{ content: DialogContent | null }>({ content: null });

  get isOpen() { return this.store.get().content !== null; }

  open(content: DialogContent) { this.store.set({ content }); }

  close() { this.store.set({ content: null }); }

  /** Buka panel berbagi, dengan tombol untuk kembali ke dialog sebelumnya. */
  openShare(info: ShareInfo) {
    const { content } = this.store.get();
    this.open({ title: 'Bagikan hasil', isPlain: true, body: [{ type: 'share', info }], buttons: [['Kembali', () => { if (content) this.open(content); }]] });
  }

  /** Tutup dialog lalu jalankan aksi tombol. */
  press([, act]: DialogButton) { this.close(); act(); }
}
