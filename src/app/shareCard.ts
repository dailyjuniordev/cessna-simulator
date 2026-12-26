/** Kartu hasil 1080×1080 untuk dibagikan: foto pesawat di atas, nilai dan logo di kertas berpetak di bawahnya. */
import { STAR_PATH, THEME } from '../config/theme.ts';
import type { ShareInfo } from '../game/share.ts';
import { MAX_STARS } from '../game/Progress.ts';

const SIZE = 1080, PHOTO = 540, EDGE = 64, GRID = 44, STAR = 96;
const UI = '"Plus Jakarta Sans", sans-serif', NUMBER = 'B612, sans-serif', HAND = 'Caveat, cursive';

async function loadLogo() {
  const logo = new Image();
  logo.src = 'logo.svg';
  await logo.decode();
  return logo;
}

function drawPhoto(context: CanvasRenderingContext2D, photo: HTMLCanvasElement) {
  const scale = Math.max(SIZE / photo.width, PHOTO / photo.height), width = SIZE / scale, height = PHOTO / scale;
  context.drawImage(photo, (photo.width - width) / 2, (photo.height - height) / 2, width, height, 0, 0, SIZE, PHOTO);
}

function drawPaper(context: CanvasRenderingContext2D) {
  context.fillStyle = THEME.paper;
  context.fillRect(0, PHOTO, SIZE, SIZE - PHOTO);
  context.fillStyle = THEME.grid;
  for (let x = GRID; x < SIZE; x += GRID) context.fillRect(x, PHOTO, 2, SIZE - PHOTO);
  for (let y = PHOTO + GRID; y < SIZE; y += GRID) context.fillRect(0, y, SIZE, 2);
  context.fillStyle = THEME.ink;
  context.fillRect(0, PHOTO - 4, SIZE, 8);
}

function drawStars(context: CanvasRenderingContext2D, count: number, top: number) {
  const star = new Path2D(STAR_PATH);
  for (let i = 0; i < MAX_STARS; i++) {
    context.save();
    context.translate(SIZE - EDGE - (MAX_STARS - i) * (STAR + 8), top);
    context.scale(STAR / 24, STAR / 24);
    context.fillStyle = i < count ? THEME.marker : '#fff';
    context.strokeStyle = THEME.ink;
    context.lineWidth = 1.4;
    context.lineJoin = 'round';
    context.fill(star);
    context.stroke(star);
    context.restore();
  }
}

/** Kartu yang sama dalam dua bentuk: JPEG untuk dikirim, PNG untuk papan klip yang hanya menerima PNG. */
export interface ShareCard { file: File; png: Blob }

async function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  const blob = await new Promise<Blob | null>((done) => { canvas.toBlob(done, type, quality); });
  if (!blob) throw new Error('Kartu hasil gagal dibuat');
  return blob;
}

/** @param photo gambar pemandangan saat pesawat berhenti */
export async function createShareCard(info: ShareInfo, photo: HTMLCanvasElement, url: string): Promise<ShareCard> {
  const fonts = [`800 48px ${UI}`, `700 200px ${NUMBER}`, `700 60px ${HAND}`].map((font) => document.fonts.load(font));
  const [logo] = await Promise.all([loadLogo(), Promise.all(fonts).catch(() => [])]);
  const canvas = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), context = canvas.getContext('2d')!;
  const write = (text: string, x: number, y: number, font: string, color: string, width = SIZE - EDGE * 2) => { context.font = font; context.fillStyle = color; context.fillText(text, x, y, width); };
  drawPhoto(context, photo);
  drawPaper(context);
  write(info.title, EDGE, 630, `800 48px ${UI}`, THEME.ink);
  write(String(info.score), EDGE - 8, 826, `700 200px ${NUMBER}`, THEME.ink);
  write('dari 100', EDGE + 12 + context.measureText(String(info.score)).width, 826, `700 60px ${HAND}`, THEME.soft);
  if (info.stars !== null) drawStars(context, info.stars, 706);
  write(info.streak > 1 ? `${info.place} · rentetan ${info.streak} hari` : info.place, EDGE, 896, `700 34px ${UI}`, THEME.soft);
  context.fillStyle = THEME.ink;
  context.fillRect(EDGE, 932, SIZE - EDGE * 2, 3);
  context.drawImage(logo, EDGE - 6, 958, (76 * logo.naturalWidth) / logo.naturalHeight, 76);
  context.textAlign = 'right';
  write(url.replace(/^https?:\/\/|\/$/g, ''), SIZE - EDGE, 1006, `700 28px ${UI}`, THEME.ink, 540);
  const [jpeg, png] = await Promise.all([toBlob(canvas, 'image/jpeg', 0.9), toBlob(canvas, 'image/png')]);
  return { file: new File([jpeg], 'mengudara.jpg', { type: 'image/jpeg' }), png };
}
