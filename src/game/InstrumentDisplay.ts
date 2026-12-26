/** Pilihan pemain untuk panel instrumen, disimpan terpisah untuk tiap jenis layar. */
import { isPhone, isTouchDevice } from '../core/device.ts';
import { load, save } from '../core/storage.ts';
import type { ViewId } from '../render/CameraRig.ts';
import { deckClass, INSTRUMENT_DEFAULTS, instrumentLayout, isPanelShown } from './instruments.ts';
import type { InstrumentLayout } from './instruments.ts';

/** Penanda bahwa petunjuk menggeser panel instrumen sudah pernah tampil. */
const DRAG_HINT_KEY = 'instruments-phone-hint';

const readLayout = () => instrumentLayout({ isPhone: isPhone(), isTouch: isTouchDevice(), isLandscape: innerWidth > innerHeight });

export class InstrumentDisplay {
  private layout = readLayout();
  private readonly choices = Object.fromEntries(Object.entries(INSTRUMENT_DEFAULTS).map(([layout, { isOn, key }]) => [layout, key ? load(key, isOn) : isOn])) as Record<InstrumentLayout, boolean>;

  get isOn() { return this.choices[this.layout]; }

  toggle() {
    const { key } = INSTRUMENT_DEFAULTS[this.layout], isOn = !this.isOn;
    this.choices[this.layout] = isOn;
    if (key) save(key, isOn);
  }

  /** Periksa ulang jenis layar. Mengembalikan true bila berganti. */
  refreshLayout() {
    const before = this.layout;
    this.layout = readLayout();
    return this.layout !== before;
  }

  isPanelShown(view: ViewId) { return isPanelShown(this.layout, this.isOn, view); }
  deckClass(view: ViewId) { return deckClass(this.layout, this.isOn, view); }

  /** True sekali saja: saat panel pertama kali dibuka di HP, tempat panel bisa digeser. */
  takeDragHint() {
    if (this.layout !== 'phone' || !this.isOn || load(DRAG_HINT_KEY, false)) return false;
    save(DRAG_HINT_KEY, true);
    return true;
  }
}
