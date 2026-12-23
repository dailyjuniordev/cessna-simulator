/** Sama bila nilainya identik, atau sama isinya untuk objek polos dan larik. Fungsi dan kelas dibandingkan identitasnya. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((item, i) => isEqual(item, b[i]));
  if (Array.isArray(b) || Object.getPrototypeOf(a) !== Object.prototype || Object.getPrototypeOf(b) !== Object.prototype) return false;
  const keys = Object.keys(a), other = b as Record<string, unknown>;
  return keys.length === Object.keys(b).length && keys.every((key) => key in other && isEqual((a as Record<string, unknown>)[key], other[key]));
}

/**
 * Keadaan kecil yang bisa dilanggani, untuk dibaca React lewat useSyncExternalStore.
 * `set` mempertahankan objek lama untuk bagian yang isinya tidak berubah, jadi pembaca bagian itu tidak ikut digambar ulang.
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
      const keep = key in previous && isEqual(previous[key], value);
      merged[key] = keep ? previous[key] : value;
      if (!keep) changed = true;
    }
    if (!changed) return;
    this.#state = merged as T;
    for (const listener of this.#listeners) listener();
  }
}
