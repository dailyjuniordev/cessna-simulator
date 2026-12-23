/** Penyimpanan kecil di browser pemain. Gagal dengan tenang bila tidak tersedia. */
const PREFIX = 'langit-priangan:';
export function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(PREFIX + key) ?? 'null') ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* mode privat */ }
}
