/** Pemandangan misi terpilih di belakang menu: kapan dibangun, ditunda, dan dilengkapi medan rinci. */
import type { TerrainData } from '../world/TerrainData.ts';

/** Jeda sebelum pratinjau dibangun ulang saat isian terbang bebas digeser (ms). */
const REBUILD_DELAY = 250;

export interface PreviewHost {
  isInMenu: () => boolean;
  startPosition: () => { x: number; y: number };
  /** Bangun pemandangan misi terpilih. */
  build: () => void;
}

export class MenuPreview {
  /** Peta pilih misi menutup seluruh pemandangan, jadi selama itu pemandangan tidak perlu digambar. */
  isHidden = false;
  private readonly terrain: TerrainData;
  private readonly host: PreviewHost;
  /** Misi terpilih sudah berganti, tetapi pemandangannya belum dibangun. */
  private isStale = false;
  /** Bertambah setiap kali pemandangan dibangun, untuk mengenali medan yang selesai dimuat terlambat. */
  private builds = 0;
  private timer = 0;

  constructor(terrain: TerrainData, host: PreviewHost) {
    this.terrain = terrain;
    this.host = host;
  }

  /** Dipanggil setiap kali pemandangan selesai dibangun, juga di awal penerbangan. */
  built() { this.isStale = false; this.builds++; }

  /** Tampilkan misi terpilih, atau tunda selama tertutup peta. */
  show() {
    if (!this.host.isInMenu()) return;
    if (this.isHidden) this.isStale = true;
    else this.host.build();
    void this.refine();
  }

  showLater() {
    this.cancel();
    this.timer = window.setTimeout(() => this.show(), REBUILD_DELAY);
  }

  cancel() { clearTimeout(this.timer); }

  /** Mengembalikan true bila pemandangan baru saja terlihat lagi. */
  hide(isHidden: boolean) {
    if (isHidden === this.isHidden) return false;
    this.isHidden = isHidden;
    if (!isHidden && this.isStale) this.show();
    return !isHidden;
  }

  /** Muat medan rinci di titik mulai, lalu bangun ulang bila pemandangannya masih sama. */
  async refine() {
    const { builds, terrain } = this, { x, y } = this.host.startPosition();
    if (terrain.isReady(x, y)) return;
    try {
      await terrain.loadAround(x, y);
      if (this.host.isInMenu() && this.builds === builds && !this.isHidden) this.host.build();
    } catch (error) {
      console.warn('Medan misi belum termuat', error);
    }
  }
}
