/** Layar pemuatan medan sebelum terbang. */
import { $ } from '../core/dom.ts';
import type { TerrainData } from '../world/TerrainData.ts';

/** Muat medan di sekitar satu titik sambil menampilkan kemajuannya. Mengembalikan false bila gagal. */
export async function loadTerrainWithScreen(terrain: TerrainData, x: number, y: number) {
  const screen = $('#loading'), bar = $<HTMLProgressElement>('#loading-bar');
  $('#loading-text').textContent = 'Memuat medan di sekitar bandara';
  bar.value = 0; screen.hidden = false;
  try {
    await terrain.loadAround(x, y, { onProgress: (fraction) => { bar.value = fraction; } });
    return true;
  } catch (error) {
    console.warn('Medan gagal dimuat', error);
    return false;
  } finally {
    screen.hidden = true;
  }
}
