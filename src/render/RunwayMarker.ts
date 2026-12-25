/** Stiker melayang di atas ambang landasan atau tempat wisata tujuan, supaya mudah ditemukan dari jauh. */
import * as THREE from 'three';
import { THEME } from '../config/theme.ts';
import { smoothstep } from '../core/math.ts';
import { NM } from '../core/units.ts';
import { toScene } from './coordinates.ts';

/** Titik di tanah yang ditandai (m), dengan tulisannya. */
export interface MarkerTarget { x: number; y: number; elevation: number; label: string; rangeNm: number }

const TEXTURE = { width: 880, height: 176, card: 120, minCard: 372 };
/** Tinggi stiker di layar (px), termasuk jarumnya. */
const SCREEN_HEIGHT = { regular: 66, compact: 52 };

/** Kejelasan penanda 0–1 menurut jarak (m), jarak pandang cuaca (m), dan awan di sekitar kamera (0–1). */
export function markerOpacity(distance: number, visibility: number, cloud: number, rangeNm = 10) {
  const nm = distance / NM;
  return smoothstep(0.6, 1, nm) * smoothstep(rangeNm, rangeNm - 0.5, nm) * smoothstep(visibility, visibility * 0.9, distance) * smoothstep(0.5, 0.2, cloud);
}

/** Tulisan penanda; jarak dibulatkan ke 0,5 NM supaya tekstur jarang digambar ulang. */
export const markerLabel = (id: string, distance: number) => `${id} · ${(Math.max(Math.round((distance / NM) * 2), 1) / 2).toFixed(1).replace('.', ',')} NM`;

export class RunwayMarker {
  readonly sprite: THREE.Sprite;
  private readonly canvas = Object.assign(document.createElement('canvas'), { width: TEXTURE.width, height: TEXTURE.height });
  private readonly texture = new THREE.CanvasTexture(this.canvas);
  private label = '';

  constructor() {
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, sizeAttenuation: false }));
    this.sprite.center.set(0.5, 0);
    this.sprite.renderOrder = 100;
    this.sprite.visible = false;
  }

  update(target: MarkerTarget | null, camera: THREE.PerspectiveCamera, { visibility, cloud, screenHeight }: { visibility: number; cloud: number; screenHeight: number }) {
    const { sprite } = this;
    sprite.visible = false;
    if (!target) return;
    toScene({ x: target.x, y: target.y, z: -(target.elevation + 8) }, sprite.position);
    const distance = sprite.position.distanceTo(camera.position), opacity = markerOpacity(distance, visibility, cloud, target.rangeNm);
    if (opacity < 0.01) return;
    this.#draw(markerLabel(target.label, distance));
    const pixels = screenHeight < 500 ? SCREEN_HEIGHT.compact : SCREEN_HEIGHT.regular;
    const scale = (pixels / screenHeight) * 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / camera.zoom;
    sprite.scale.set((scale * TEXTURE.width) / TEXTURE.height, scale, 1);
    sprite.material.opacity = opacity;
    sprite.visible = true;
  }

  #draw(label: string) {
    if (label === this.label) return;
    this.label = label;
    const g = this.canvas.getContext('2d')!, { width, height, card, minCard } = TEXTURE, middle = width / 2;
    g.clearRect(0, 0, width, height);
    g.lineJoin = 'round';
    const outline = new Path2D();
    g.font = '800 58px "Plus Jakarta Sans", sans-serif';
    const cardWidth = Math.min(Math.max(g.measureText(label).width + 60, minCard), width - 28);
    outline.roundRect(middle - cardWidth / 2, 14, cardWidth, card - 14, 26);
    const pin = new Path2D();
    pin.moveTo(middle - 20, card - 4); pin.lineTo(middle, height - 10); pin.lineTo(middle + 20, card - 4);
    for (const path of [pin, outline]) { g.strokeStyle = THEME.paper; g.lineWidth = 20; g.stroke(path); }
    for (const path of [pin, outline]) { g.strokeStyle = THEME.ink; g.lineWidth = 8; g.stroke(path); g.fillStyle = THEME.pink; g.fill(path); }
    g.fillStyle = THEME.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, middle, card / 2 + 9, cardWidth - 32);
    this.texture.needsUpdate = true;
  }
}
