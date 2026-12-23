/**
 * Server Langit Priangan. Bun membundel index.html beserta JS dan CSS-nya;
 * data medan di folder data/ dan file aplikasi di public/ (manifest, service worker, ikon) dilayani apa adanya.
 */
import { resolve, sep } from 'node:path';
import index from './index.html';

const DATA_DIR = resolve(import.meta.dir, 'data');
const PUBLIC_DIR = resolve(import.meta.dir, 'public');
const isProduction = process.env.NODE_ENV === 'production';

/** File di dalam `dir`, atau null bila jalurnya keluar dari folder itu. */
function fileIn(dir: string, relative: string) {
  const path = resolve(dir, decodeURIComponent(relative));
  return path.startsWith(dir + sep) ? Bun.file(path) : null;
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 5173),
  development: isProduction ? false : { hmr: true, console: true },
  routes: { '/': index },
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const file = pathname.startsWith('/data/') ? fileIn(DATA_DIR, pathname.slice('/data/'.length)) : fileIn(PUBLIC_DIR, pathname.slice(1));
    // Service worker tidak boleh tersimpan lama di browser, supaya versi barunya cepat terpasang.
    if (file && (await file.exists())) return new Response(file, pathname === '/sw.js' ? { headers: { 'Cache-Control': 'no-cache' } } : undefined);
    return new Response('Tidak ditemukan', { status: 404 });
  },
});

console.log(`Langit Priangan berjalan di ${server.url}`);
