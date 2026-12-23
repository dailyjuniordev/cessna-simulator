/** Titik masuk: muat data medan, bangun dunia, lalu buka menu. */
import { Game } from './game/Game.js';
import { TerrainData } from './world/TerrainData.js';
import { World } from './world/World.js';
import { $ } from './ui/dom.js';

if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');

async function boot(saved) {
  try {
    const terrain = await TerrainData.load((fraction) => { $('#loading-bar').value = fraction; });
    $('#loading-text').textContent = 'Menyusun gunung dan kota';
    await Promise.race([document.fonts.load('700 40px "Barlow Semi Condensed"'), new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
    await new Promise((done) => setTimeout(done, 30)); // beri layar kesempatan memperbarui teks
    const game = new Game(new World(terrain));
    game.start();
    $('#loading').hidden = true;
    if (location.hostname === 'localhost') Object.assign(window, { game });
    const hot = /** @type {any} */ (window).claude?.hot;
    hot?.snapshot?.(() => game.snapshot());
    game.restore(saved);
  } catch (error) {
    console.error(error);
    $('#loading-bar').hidden = true;
    $('#loading-text').textContent = /WebGL/i.test(String(error)) ? 'Browser ini tidak bisa menampilkan grafis 3D. Coba nyalakan akselerasi perangkat keras.' : 'Medan gagal dimuat. Periksa koneksi, lalu muat ulang halaman.';
  }
}

const hot = /** @type {any} */ (window).claude?.hot;
if (hot?.ready) hot.ready((data) => boot(data)); else boot(hot?.data);
