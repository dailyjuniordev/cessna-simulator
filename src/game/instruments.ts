/** Aturan panel instrumen untuk tiap jenis layar, dalam satu tempat. */
import type { ViewId } from '../render/CameraRig.ts';

/**
 * - `desktop`: keyboard, atau layar sentuh yang dipegang tegak (tablet).
 * - `touch-landscape`: tablet mendatar; instrumen ringkas menutup pesawat, jadi mati dulu.
 * - `phone`: HP mendatar; instrumen hanya lewat tombol Instrumen, juga di kokpit.
 */
export type InstrumentLayout = 'desktop' | 'touch-landscape' | 'phone';

export function instrumentLayout({ isPhone, isTouch, isLandscape }: { isPhone: boolean; isTouch: boolean; isLandscape: boolean }): InstrumentLayout {
  if (isPhone) return 'phone';
  return isTouch && isLandscape ? 'touch-landscape' : 'desktop';
}

/** Pilihan awal, dan kunci penyimpanannya; `null` berarti pilihan hanya berlaku sampai halaman ditutup. */
export const INSTRUMENT_DEFAULTS: Record<InstrumentLayout, { isOn: boolean; key: string | null }> = {
  desktop: { isOn: true, key: 'instruments' },
  'touch-landscape': { isOn: false, key: null },
  phone: { isOn: false, key: 'instruments-phone' },
};

/** Panel tampil: selalu di kokpit, kecuali di HP yang memakai tombol Instrumen. */
export function isPanelShown(layout: InstrumentLayout, isOn: boolean, view: ViewId) {
  return layout === 'phone' ? isOn : view === 'cockpit' || isOn;
}

/** Kelas CSS dek: `has-panel` untuk papan kokpit penuh, `compact` untuk baris instrumen ringkas. */
export function deckClass(layout: InstrumentLayout, isOn: boolean, view: ViewId) {
  if (layout === 'phone') return isOn ? 'compact' : '';
  if (view === 'cockpit') return 'has-panel';
  return isOn ? 'compact' : '';
}
