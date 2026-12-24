/**
 * Corak badan pesawat ala stiker di papan lutut, digambar di canvas: sisi kanan di separuh kiri, sisi kiri di separuh kanan.
 * Warna dari tema kertas: perut tinta biru tua, garis stabilo bertepi tinta, tulisan tangan di kap mesin, dan stiker logo.
 */
import * as THREE from 'three';
import { PLANE_PATH, THEME } from '../config/theme.ts';

export const LIVERY = { white: '#f7f6f1', ink: THEME.ink, marker: THEME.marker, sky: THEME.sky, glass: '#1b2638' };
/** Rentang badan pesawat yang tercakup tekstur (m). */
export const BODY = { front: -2.1, back: 5.9, bottom: -0.78, top: 1.08 };
const W = 1024, H = 256;
/** Garis atas perut dari hidung ke ekor: [z, y] (m). Garis stabilo dan biru langit mengikutinya. */
const BELLY = [[-2.2, -0.12], [-0.6, -0.16], [1.4, -0.2], [3.2, 0.12], [6, 0.62]];

export function createLiveryTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = W * 2; canvas.height = H;
  const g = (canvas.getContext('2d') as CanvasRenderingContext2D);
  drawSide(g, false);
  g.save(); g.translate(W, 0); drawSide(g, true); g.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

function drawSide(g: CanvasRenderingContext2D, isLeft: boolean) {
  const X = (z: number) => ((z - BODY.front) / (BODY.back - BODY.front)) * W, Y = (y: number) => ((BODY.top - y) / (BODY.top - BODY.bottom)) * H;
  const trace = (points: number[][]) => { g.beginPath(); points.forEach(([z, y], i) => (i ? g.lineTo(X(z), Y(y)) : g.moveTo(X(z), Y(y)))); g.closePath(); };
  const shape = (points: number[][], color: string) => { trace(points); g.fillStyle = color; g.fill(); };
  /** Pita yang mengikuti garis perut, dari `low` sampai `high` meter di atasnya. */
  const band = (low: number, high: number) => [...BELLY.map(([z, y]) => [z, y + high]), ...BELLY.map(([z, y]) => [z, y + low]).reverse()];
  /** Tulisan atau gambar yang dibaca dari luar: sisi kanan dilihat dari arah sebaliknya, jadi dibalik. */
  const decal = (z: number, y: number, turnDeg: number, draw: () => void) => {
    g.save(); g.translate(X(z), Y(y)); if (!isLeft) g.scale(-1, 1); g.rotate(turnDeg * Math.PI / 180); draw(); g.restore();
  };

  g.fillStyle = LIVERY.white; g.fillRect(0, 0, W, H);
  shape([...BELLY.map(([z, y]) => [z, y]), [6, -1], [-2.2, -1]], LIVERY.ink);
  // Garis stabilo dengan tepi tinta tipis, lalu garis biru langit di atasnya.
  shape(band(0.035, 0.13), LIVERY.marker);
  g.strokeStyle = LIVERY.ink; g.lineWidth = 2.5; g.lineJoin = 'round'; trace(band(0.035, 0.13)); g.stroke();
  shape(band(0.165, 0.19), LIVERY.sky);
  // Kaca depan, pintu, samping, dan belakang, bertepi tinta.
  const windows = [
    [[-0.92, 0.42], [-0.4, 0.92], [-0.24, 0.92], [-0.3, 0.36]], [[-0.2, 0.36], [-0.14, 0.84], [0.62, 0.84], [0.68, 0.36]],
    [[0.8, 0.36], [0.77, 0.84], [1.5, 0.8], [1.78, 0.38]], [[1.92, 0.44], [1.66, 0.82], [2.1, 0.8], [2.5, 0.5]],
  ];
  for (const points of windows) { shape(points, LIVERY.glass); g.strokeStyle = LIVERY.ink; g.lineWidth = 3; trace(points); g.stroke(); }
  g.strokeStyle = 'rgba(31,42,68,.4)'; g.lineWidth = 1.5;
  g.strokeRect(X(-0.26), Y(0.88), X(0.74) - X(-0.26), Y(-0.42) - Y(0.88));
  g.beginPath(); g.moveTo(X(-0.95), 0); g.lineTo(X(-0.95), H); g.stroke();

  decal(-1.32, 0.15, -4, () => { g.fillStyle = LIVERY.ink; g.font = '700 42px Caveat, "Comic Sans MS", cursive'; g.textAlign = 'center'; g.fillText('Walet 180', 0, 0); });
  decal(3.15, 0.38, 0, () => { g.fillStyle = LIVERY.ink; g.font = '700 40px "Barlow Semi Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText('PK-WLT', 0, 0); });
  decal(4.05, 0.33, -10, () => sticker(g, 34));
}

/** Stiker logo seperti di menu: kotak stabilo bertepi tinta, tepi potong putih, dan siluet pesawat. */
function sticker(g: CanvasRenderingContext2D, size: number) {
  const box = (grow: number) => { g.beginPath(); g.roundRect(-size / 2 - grow, -size / 2 - grow, size + grow * 2, size + grow * 2, size * 0.3 + grow); };
  g.shadowColor = 'rgba(31,42,68,.25)'; g.shadowOffsetX = 2; g.shadowOffsetY = 3;
  box(6); g.fillStyle = '#ffffff'; g.fill();
  g.shadowColor = 'transparent';
  box(0); g.fillStyle = LIVERY.marker; g.fill(); g.strokeStyle = LIVERY.ink; g.lineWidth = 3; g.stroke();
  g.save(); g.rotate(Math.PI / 4); const scale = (size * 0.62) / 24; g.scale(scale, scale); g.translate(-12, -12);
  g.fillStyle = LIVERY.ink; g.fill(new Path2D(PLANE_PATH)); g.restore();
}
