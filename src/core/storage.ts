/** Penyimpanan kecil di browser pemain. Gagal dengan tenang bila tidak tersedia. */
const PREFIX = 'langit-priangan:';
export function load<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') ?? fallback; } catch { return fallback; }
}
export function save(key: string, value: unknown) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* mode privat */ }
}
