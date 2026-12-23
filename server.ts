/**
 * Server Langit Priangan. Bun membundel index.html beserta JS dan CSS-nya;
 * data medan di folder data/ dimuat game saat berjalan, jadi dilayani apa adanya.
 */
import { resolve, sep } from 'node:path';
import index from './index.html';

const DATA_DIR = resolve(import.meta.dir, 'data');
const isProduction = process.env.NODE_ENV === 'production';

/** File di dalam data/, atau null bila jalurnya keluar dari folder itu. */
function dataFile(pathname: string) {
  const path = resolve(DATA_DIR, decodeURIComponent(pathname.slice('/data/'.length)));
  return path.startsWith(DATA_DIR + sep) ? Bun.file(path) : null;
}

const server = Bun.serve({
  port: Number(process.env.PORT ?? 5173),
  development: isProduction ? false : { hmr: true, console: true },
  routes: { '/': index },
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/data/')) {
      const file = dataFile(pathname);
      if (file && (await file.exists())) return new Response(file);
    }
    return new Response('Tidak ditemukan', { status: 404 });
  },
});

console.log(`Langit Priangan berjalan di ${server.url}`);
