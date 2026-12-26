/** Bunyi kecil saat tombol antarmuka ditekan. Nadanya diambil dari tangga nada lagu tema, supaya tidak sumbang saat musik diputar. */

export type TapKind = 'tap' | 'go' | 'back' | 'locked';

const D4 = 293.66, A4 = 440, D5 = 587.33;
/** Nada tiap bunyi, dimainkan berurutan. */
const NOTES: Record<TapKind, readonly number[]> = { tap: [A4], go: [A4, D5], back: [A4, D4], locked: [D4 / 2, D4 / 2] };
/** Jarak antar nada dan lama meluruhnya (detik). */
const GAP = 0.065, DECAY = 0.09;
const LEVEL = 0.16;

const TAPPABLE = 'button, a[href], summary, select, input[type="checkbox"]';
/** Kontrol pesawat punya bunyi saklarnya sendiri. */
const COCKPIT = '#deck button:not(#phone-instruments), #systems button:not(.drawer-close), #parking-chip';
const BACK = '.drawer-close, .replay-done, [aria-label="Kembali"]';

/** Bunyi untuk elemen yang diklik, atau null bila bukan tombol antarmuka. */
export function tapKindOf(target: Element): TapKind | null {
  const control = target.closest(TAPPABLE);
  if (!control || control.matches(COCKPIT)) return null;
  if (control.matches('[aria-disabled="true"]')) return 'locked';
  if (control.matches(BACK)) return 'back';
  return control.matches('.primary') ? 'go' : 'tap';
}

export function playTap(ctx: AudioContext, kind: TapKind, volume: number) {
  NOTES[kind].forEach((frequency, i) => {
    const start = ctx.currentTime + i * GAP, tone = ctx.createOscillator(), gain = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(frequency * 1.5, start); tone.frequency.exponentialRampToValueAtTime(frequency, start + 0.012);
    gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(LEVEL * volume, start + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0005, start + DECAY); gain.gain.linearRampToValueAtTime(0, start + DECAY + 0.01);
    tone.connect(gain).connect(ctx.destination);
    tone.start(start); tone.stop(start + DECAY + 0.02);
  });
}
