/** Sama bila nilainya identik, atau keduanya objek polos dengan isi tingkat pertama yang identik. */
function isSame(a: unknown, b: unknown) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

/**
 * Keadaan kecil yang bisa dilanggani, untuk dibaca React lewat useSyncExternalStore.
 * `set` mempertahankan objek lama untuk bagian yang tidak berubah, jadi pembaca bagian itu tidak ikut digambar ulang.
 */
export class Store<T extends object> {
  #state: T;
  readonly #listeners = new Set<() => void>();

  constructor(initial: T) { this.#state = initial; }

  readonly get = (): T => this.#state;

  readonly subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  };

  set(next: T) {
    const previous = this.#state as Record<string, unknown>, merged: Record<string, unknown> = {};
    let changed = Object.keys(previous).length !== Object.keys(next).length;
    for (const [key, value] of Object.entries(next)) {
      const keep = key in previous && isSame(previous[key], value);
      merged[key] = keep ? previous[key] : value;
      if (!keep) changed = true;
    }
    if (!changed) return;
    this.#state = merged as T;
    for (const listener of this.#listeners) listener();
  }
}
