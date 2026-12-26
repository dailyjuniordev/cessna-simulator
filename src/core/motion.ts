/** Animasi antarmuka: pilihan pemain di Pengaturan, atau pengaturan perangkatnya bila belum memilih. */
import { load, save } from './storage.ts';

let isOn: boolean | null = null;

export function isMotionOn() {
  isOn ??= load<boolean | null>('motion', null) ?? !matchMedia('(prefers-reduced-motion: reduce)').matches;
  return isOn;
}

/** Teruskan pilihan ke CSS; kelas `still` mematikan semua animasi dan transisi. */
export function applyMotion() { document.documentElement.classList.toggle('still', !isMotionOn()); }

export function setMotion(on: boolean) {
  isOn = on;
  save('motion', on);
  applyMotion();
}
