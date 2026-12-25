/**
 * Service worker Mengudara: menyimpan halaman, kode, data medan, dan huruf supaya game bisa dibuka tanpa internet.
 * Halaman diambil dari jaringan dulu supaya versi baru langsung terpakai; file lain dari simpanan dulu lalu diperbarui diam-diam.
 */
const CACHE = 'mengudara-v2';
const CORE = ['./', 'data/terrain.json', 'manifest.webmanifest', 'logo.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

/** Kode dan gaya yang dirujuk halaman, supaya kunjungan pertama pun sudah lengkap untuk luring. */
async function pageAssets(response) {
  const html = await response.clone().text();
  return [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|webmanifest))"/g)].map((match) => match[1]).filter((url) => !/^https?:/.test(url));
}

/** Semua petak medan, dengan alamat yang sama seperti yang diminta `TerrainData`. */
async function terrainFiles(cache) {
  const { width, height, tile, version } = await (await cache.match('data/terrain.json')).json(), names = ['overview'];
  for (let row = 0; row * tile < height; row++) for (let column = 0; column * tile < width; column++) names.push(`${row}-${column}`);
  return names.flatMap((name) => ['height', 'cover'].map((kind) => `data/terrain/${name}-${kind}.png?v=${version}`));
}

/** Lembar gaya Google Fonts beserta file huruf latinnya. Gagal di sini tidak menggagalkan pemasangan. */
async function cacheFonts(cache, response) {
  const html = await response.clone().text();
  for (const [, href] of html.matchAll(/href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/g)) {
    const url = href.replace(/&amp;/g, '&');
    try {
      const css = await fetch(url);
      await cache.put(url, css.clone());
      const text = await css.text(), files = [];
      for (const [, subset, body] of text.matchAll(/\/\* ([\w-]+) \*\/\s*@font-face\s*{([^}]*)}/g)) {
        if (subset === 'latin' || subset === 'latin-ext') files.push(...[...body.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]));
      }
      await cache.addAll([...new Set(files)]);
    } catch (error) {
      console.warn('Huruf tidak tersimpan untuk luring', error);
    }
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const page = await fetch('./', { cache: 'no-cache' });
    await cache.put('./', page.clone());
    await cache.addAll([...new Set([...CORE.slice(1), ...(await pageAssets(page))])]);
    await cache.addAll(await terrainFiles(cache));
    await cacheFonts(cache, page);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

/** Jaringan dulu; bila gagal, pakai simpanan. */
async function networkFirst(request, key) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(key, response.clone());
    return response;
  } catch {
    return (await cache.match(key)) ?? Response.error();
  }
}

/** Simpanan dulu, sambil memperbarui simpanan di belakang. */
async function cacheFirst(event) {
  const cache = await caches.open(CACHE), cached = await cache.match(event.request);
  const refresh = fetch(event.request).then((response) => {
    if (response.ok || response.type === 'opaque') return cache.put(event.request, response.clone()).then(() => response);
    return response;
  });
  if (cached) { event.waitUntil(refresh.catch(() => {})); return cached; }
  return refresh;
}

self.addEventListener('fetch', (event) => {
  const { request } = event, url = new URL(request.url);
  // Berkas server pengembangan Bun selalu diambil langsung.
  if (request.method !== 'GET' || url.pathname.startsWith('/_bun/')) return;
  if (request.mode === 'navigate') { event.respondWith(networkFirst(request, './')); return; }
  if (url.origin === location.origin || FONT_HOSTS.includes(url.hostname)) event.respondWith(cacheFirst(event));
});
