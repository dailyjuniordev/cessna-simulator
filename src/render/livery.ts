/** Corak badan pesawat, digambar di canvas: sisi kanan di separuh kiri, sisi kiri di separuh kanan. */
import * as THREE from 'three';

export const LIVERY = { white: '#f3f2ec', teal: '#0f5257', coral: '#ff6b4a', glass: '#16262b' };
/** Rentang badan pesawat yang tercakup tekstur (m). */
export const BODY = { front: -2.1, back: 5.9, bottom: -0.78, top: 1.08 };
const W = 1024, H = 256;

export function createLiveryTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = W * 2; canvas.height = H;
  const g = (canvas.getContext('2d') as CanvasRenderingContext2D);
  drawSide(g, 0, false);
  g.save(); g.translate(W, 0); drawSide(g, 0, true); g.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

function drawSide(g: CanvasRenderingContext2D, offset: number, isLeft: boolean) {
  const X = (z: number) => ((z - BODY.front) / (BODY.back - BODY.front)) * W, Y = (y: number) => ((BODY.top - y) / (BODY.top - BODY.bottom)) * H;
  const shape = (points: number[][], color: string) => { g.fillStyle = color; g.beginPath(); points.forEach(([z, y], i) => (i ? g.lineTo(X(z), Y(y)) : g.moveTo(X(z), Y(y)))); g.closePath(); g.fill(); };
  g.fillStyle = LIVERY.white; g.fillRect(offset, 0, W, H);
  // Perut berwarna hijau laut dengan garis koral yang menyapu ke ekor.
  shape([[-2.2, -0.12], [-0.6, -0.16], [1.4, -0.2], [3.2, 0.12], [6, 0.62], [6, -1], [-2.2, -1]], LIVERY.teal);
  shape([[-2.2, -0.02], [-0.6, -0.06], [1.4, -0.1], [3.2, 0.24], [6, 0.8], [6, 0.66], [3.2, 0.15], [1.4, -0.17], [-0.6, -0.13], [-2.2, -0.09]], LIVERY.coral);
  // Kaca depan, pintu, samping, dan belakang.
  shape([[-0.92, 0.42], [-0.4, 0.92], [-0.24, 0.92], [-0.3, 0.36]], LIVERY.glass);
  shape([[-0.2, 0.36], [-0.14, 0.84], [0.62, 0.84], [0.68, 0.36]], LIVERY.glass);
  shape([[0.8, 0.36], [0.77, 0.84], [1.5, 0.8], [1.78, 0.38]], LIVERY.glass);
  shape([[1.92, 0.44], [1.66, 0.82], [2.1, 0.8], [2.5, 0.5]], LIVERY.glass);
  g.strokeStyle = 'rgba(20,40,45,.35)'; g.lineWidth = 1.5;
  g.strokeRect(X(-0.26), Y(0.88), X(0.74) - X(-0.26), Y(-0.42) - Y(0.88));
  g.beginPath(); g.moveTo(X(-0.95), 0); g.lineTo(X(-0.95), H); g.stroke();
  g.save();
  g.translate(X(3.15), Y(0.33));
  if (!isLeft) g.scale(-1, 1); // sisi kanan dilihat dari arah sebaliknya
  g.fillStyle = LIVERY.teal; g.font = '700 40px "Barlow Semi Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText('PK-WLT', 0, 0);
  g.restore();
}
