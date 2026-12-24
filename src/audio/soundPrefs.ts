/** Pilihan suara pemain: hidup atau mati dan volume 0–1, disimpan di perangkat. */
import { clamp } from '../core/math.ts';
import { load, save } from '../core/storage.ts';

export interface SoundPrefs { isMuted: boolean; volume: number }

/** Volume 1 sama dengan kerasnya suara sebelum ada pengaturan volume. */
export const DEFAULT_SOUND: SoundPrefs = { isMuted: false, volume: 1 };

/** Rapikan isian tersimpan yang rusak atau dari versi lama. */
export function normalizeSound(raw: unknown): SoundPrefs {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SoundPrefs, unknown>>;
  const volume = typeof value.volume === 'number' && Number.isFinite(value.volume) ? clamp(value.volume, 0, 1) : DEFAULT_SOUND.volume;
  return { isMuted: value.isMuted === true, volume };
}

export const loadSound = () => normalizeSound(load<unknown>('sound', null));
export const saveSound = (prefs: SoundPrefs) => save('sound', normalizeSound(prefs));
