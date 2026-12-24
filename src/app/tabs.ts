/** Tab tujuan setelah tombol keyboard di daftar tab, atau `null` bila tombol itu bukan untuk berpindah tab. */
export function tabAfter<T>(tabs: readonly T[], current: T, key: string): T | null {
  const i = Math.max(tabs.indexOf(current), 0), n = tabs.length;
  switch (key) {
    case 'ArrowRight': return tabs[(i + 1) % n];
    case 'ArrowLeft': return tabs[(i - 1 + n) % n];
    case 'Home': return tabs[0];
    case 'End': return tabs[n - 1];
    default: return null;
  }
}
