/** Pilihan suara pemain: suara pesawat, musik, bunyi tombol, dan satu volume 0–1 untuk semuanya. Disimpan di perangkat. */
import { clamp } from '../core/math.ts';
import { load, save } from '../core/storage.ts';

export interface SoundPrefs {
  /** Suara pesawat dimatikan. */
  isMuted: boolean;
  isMusicOn: boolean;
  /** Bunyi saat tombol antarmuka ditekan. */
  isTapOn: boolean;
  volume: number;
}

/** Volume 1 sama dengan kerasnya suara sebelum ada pengaturan volume. */
export const DEFAULT_SOUND: SoundPrefs = { isMuted: false, isMusicOn: true, isTapOn: true, volume: 1 };

/** Rapikan isian tersimpan yang rusak atau dari versi lama. */
export function normalizeSound(raw: unknown): SoundPrefs {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SoundPrefs, unknown>>;
  const volume = typeof value.volume === 'number' && Number.isFinite(value.volume) ? clamp(value.volume, 0, 1) : DEFAULT_SOUND.volume;
  const isMuted = value.isMuted === true;
  // Pemain yang mematikan suara sebelum ada musik dan bunyi tombol tidak tiba-tiba mendengarnya.
  const isOn = (choice: unknown) => (typeof choice === 'boolean' ? choice : !isMuted);
  return { isMuted, isMusicOn: isOn(value.isMusicOn), isTapOn: isOn(value.isTapOn), volume };
}

export const loadSound = () => normalizeSound(load<unknown>('sound', null));
export const saveSound = (prefs: SoundPrefs) => save('sound', normalizeSound(prefs));
