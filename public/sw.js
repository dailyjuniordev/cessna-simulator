/**
 * Service worker Mengudara: menyimpan halaman, kode, peta ringkas, huruf, dan petak medan yang pernah dimuat, supaya game bisa dibuka tanpa internet.
 * Halaman dan indeks medan diambil dari jaringan dulu supaya versi baru langsung terpakai; file lain dari simpanan dulu lalu diperbarui diam-diam.
 */
const CACHE = 'mengudara-v2';
const CORE = ['./', 'data/terrain.json', 'manifest.webmanifest', 'logo.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
/** Petak medan disimpan terpisah menurut versi datanya, jadi tidak ikut terhapus saat `CACHE` berganti. */
const TERRAIN = 'mengudara-medan-';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

/** Kode dan gaya yang dirujuk halaman, supaya kunjungan pertama pun sudah lengkap untuk luring. */
async function pageAssets(response) {
  const html = await response.clone().text();
  return [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css|png|svg|webmanifest))"/g)].map((match) => match[1]).filter((url) => !/^https?:/.test(url));
}

/** Peta ringkas seluruh wilayah. Petak rinci baru disimpan saat dimuat pemain. */
async function cacheOverview(cache) {
  const { version } = await (await cache.match('data/terrain.json')).json(), terrain = await caches.open(TERRAIN + version);
  await terrain.addAll(['height', 'cover'].map((kind) => `data/terrain/overview-${kind}.png?v=${version}`));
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
    await cacheOverview(cache);
    await cacheFonts(cache, page);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE && !key.startsWith(TERRAIN)) await caches.delete(key);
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

/** Isi petak tidak pernah berubah untuk versi yang sama, jadi cukup diunduh sekali. Petak versi lain dibuang. */
async function terrainTile(event, version) {
  const name = TERRAIN + version, cache = await caches.open(name), cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil((async () => {
      await cache.put(event.request, copy);
      for (const key of await caches.keys()) if (key.startsWith(TERRAIN) && key !== name) await caches.delete(key);
    })().catch((error) => console.warn('Petak medan tidak tersimpan', error)));
  }
  return response;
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
  if (url.origin === location.origin && url.pathname.endsWith('/data/terrain.json')) { event.respondWith(networkFirst(request, 'data/terrain.json')); return; }
  const version = url.searchParams.get('v');
  if (url.origin === location.origin && version && url.pathname.includes('/data/terrain/')) { event.respondWith(terrainTile(event, version)); return; }
  if (url.origin === location.origin || FONT_HOSTS.includes(url.hostname)) event.respondWith(cacheFirst(event));
});
