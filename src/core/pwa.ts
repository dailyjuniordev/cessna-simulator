/** Bisa dipasang sebagai aplikasi: manifest, service worker untuk main tanpa internet, dan ajakan memasang dari browser. */
import { Store } from './Store.ts';

/** Event `beforeinstallprompt` dari Chrome; belum ada di tipe DOM bawaan. */
interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

export const installState = new Store({ canInstall: false });
let deferred: InstallPromptEvent | null = null;

/** Jeda supaya petak yang sedang diunduh saat service worker mulai bekerja ikut tercatat. */
const STORE_DELAY = 4000;

/** Petak medan yang dimuat sebelum service worker bekerja belum tersimpan untuk luring. Minta sekali lagi lewat service worker; isinya biasanya masih di cache HTTP. */
function storeLoadedTiles() {
  setTimeout(() => {
    for (const { name } of performance.getEntriesByType('resource')) if (name.includes('/data/terrain/')) fetch(name).catch(() => {});
  }, STORE_DELAY);
}

/** Pasang manifest dan service worker. Dilewati di server pengembangan (HMR) dan di pratinjau tertanam. */
export function setupPwa() {
  const isPreview = 'claude' in window;
  if (!isPreview) {
    // Manifest ditambahkan di sini, bukan di index.html, supaya bundler tidak mengganti namanya dan ikon di dalamnya tetap terjangkau.
    const link = Object.assign(document.createElement('link'), { rel: 'manifest', href: 'manifest.webmanifest' });
    document.head.append(link);
  }
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as InstallPromptEvent;
    installState.set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => { deferred = null; installState.set({ canInstall: false }); });
  if (import.meta.hot || isPreview || !('serviceWorker' in navigator) || !isSecureContext) return;
  navigator.serviceWorker.addEventListener('controllerchange', storeLoadedTiles);
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Service worker gagal dipasang', error)); });
}

/** Tampilkan dialog pasang dari browser. */
export async function install() {
  if (!deferred) return;
  const prompt = deferred;
  deferred = null;
  installState.set({ canInstall: false });
  await prompt.prompt();
  if ((await prompt.userChoice).outcome === 'dismissed') { deferred = prompt; installState.set({ canInstall: true }); }
}
