/** Titik masuk: muat data medan, bangun dunia, lalu buka menu. */
import { Game } from './game/Game.ts';
import { invitedDate } from './game/daily.ts';
import { TerrainData } from './world/TerrainData.ts';
import { World } from './world/World.ts';
import { $ } from './core/dom.ts';
import { mountUi } from './app/mount.tsx';
import { detectPhone, isTouchDevice } from './core/device.ts';
import { applyMotion, isMotionOn } from './core/motion.ts';
import { setupPwa } from './core/pwa.ts';
import { track } from './core/stats.ts';
import type { GameSnapshot } from './game/Game.ts';

/** Penyimpan keadaan saat halaman dimuat ulang, bila tersedia di lingkungan pratinjau. */
interface HotReload {
  data?: GameSnapshot | null;
  ready?: (callback: (data: GameSnapshot | null) => void) => void;
  snapshot?: (take: () => GameSnapshot | null) => void;
}
const hot = (window as Window & { claude?: { hot?: HotReload } }).claude?.hot;

/** `?touch` di localhost meniru HP sentuh untuk diuji di browser desktop. */
const isDevTouch = location.hostname === 'localhost' && new URLSearchParams(location.search).has('touch');
if (isDevTouch || matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
const screenInfo = isDevTouch
  ? { screenWidth: innerWidth, screenHeight: innerHeight, innerWidth, innerHeight, pixelRatio: 1 }
  : { screenWidth: screen.width, screenHeight: screen.height, innerWidth, innerHeight, pixelRatio: devicePixelRatio };
if (isTouchDevice() && detectPhone(screenInfo)) document.body.classList.add('phone');
applyMotion();
setupPwa();

/** Layar muat memudar ke menu; ketukan sudah diteruskan ke menu selama memudar. */
async function hideLoading() {
  const loading = $('#loading');
  loading.inert = true;
  loading.style.pointerEvents = 'none';
  if (isMotionOn()) await loading.animate({ opacity: [1, 0] }, { duration: 260, easing: 'ease-out' }).finished.catch(() => {});
  loading.hidden = true;
  loading.inert = false;
  loading.style.pointerEvents = '';
}

async function boot(saved: GameSnapshot | null | undefined) {
  try {
    const showProgress = (fraction: number) => { $<HTMLProgressElement>('#loading-bar').value = fraction; };
    const terrain = await TerrainData.load();
    showProgress(0.2);
    $('#loading-text').textContent = 'Menyusun gunung dan kota';
    const fonts = Promise.all([document.fonts.load('700 40px "Barlow Semi Condensed"'), document.fonts.load('700 42px Caveat')]);
    await Promise.race([fonts, new Promise((done) => setTimeout(done, 1500))]).catch(() => {});
    await new Promise((done) => setTimeout(done, 30)); // beri layar kesempatan memperbarui teks
    const game = new Game(new World(terrain));
    // Tanpa petak awal, menu tetap bisa dibuka dengan peta ringkas.
    await game.loadStart((fraction) => showProgress(0.2 + 0.8 * fraction)).catch((error) => console.warn('Medan misi belum termuat', error));
    game.start();
    mountUi(game, $('#ui-root'));
    void hideLoading();
    if (location.hostname === 'localhost') Object.assign(window, { game });
    hot?.snapshot?.(() => game.snapshot());
    const date = invitedDate(location.search);
    track('buka', document.referrer);
    if (date) track('buka/tautan-tantangan');
    if (date && !saved) game.invite(date);
    await game.restore(saved ?? null);
  } catch (error) {
    console.error(error);
    $('#loading-bar').hidden = true;
    $('#loading-text').textContent = /WebGL/i.test(String(error)) ? 'Browser ini tidak bisa menampilkan grafis 3D. Coba nyalakan akselerasi perangkat keras.' : 'Medan gagal dimuat. Periksa koneksi, lalu muat ulang halaman.';
  }
}

if (hot?.ready) hot.ready((data) => boot(data)); else boot(hot?.data);
