/** Membaca bagian layar yang tertutup menu, dek, atau tombol, supaya kamera menaruh pesawat di ruang yang tersisa. */
import { isPhone } from '../core/device.ts';
import type { Game } from './Game.ts';

/** Ruang untuk label status dan kotak tugas yang sudah mengecil (px). Di HP kotak tugas biasanya dua baris. */
const TASK_ROOM = 70, PHONE_TASK_ROOM = 56;
/** Layar sentuh mendatar serendah ini memakai panel tembus pandang (px). */
const LOW_SCREEN = 600;

const boxOf = (id: string) => document.getElementById(id)?.getBoundingClientRect();
const heightOf = (id: string) => document.getElementById(id)?.offsetHeight ?? 0;
const spaceBelow = (box: DOMRect | undefined) => (box ? innerHeight - box.top : 0);

/** Ruang gerak panel instrumen di HP: di bawah baris atas, sampai tepi luar kemudi kiri dan kanan. */
export function readPanelArea() {
  const stick = boxOf('stick');
  return { left: boxOf('left-controls')?.left ?? 0, top: (boxOf('topbar')?.bottom ?? 0) + 6, right: stick?.right ?? innerWidth, bottom: stick?.bottom ?? innerHeight };
}

/** Teruskan tepi baris atas dan dek ke CSS. */
export function publishEdges() {
  const publish = (name: string, value: number) => document.body.style.setProperty(name, `${Math.round(value)}px`);
  publish('--hud-bottom', boxOf('topbar')?.bottom ?? 0);
  const deck = boxOf('deck');
  if (deck) publish('--deck-top', deck.top);
}

interface PanelState { canvas: HTMLElement; isShown: boolean; isMoved: boolean }

/** Tepi layar yang tertutup (px) pada mode saat ini. */
export function coveredArea(mode: Game['mode'], panel: PanelState) {
  if (mode === 'menu') return coveredByMenu();
  if (mode === 'replay') return { left: 0, top: 0, bottom: heightOf('replay') };
  return { left: 0, top: coveredByTopbar(), bottom: coveredByDeck(panel) };
}

function coveredByMenu() {
  const menu = document.querySelector('#menu .menu-cover')?.getBoundingClientRect(), isPortrait = innerWidth < innerHeight;
  return { left: isPortrait ? 0 : menu?.right ?? 0, top: 0, bottom: isPortrait ? spaceBelow(menu) : 0 };
}

const isTouchLayout = () => document.body.classList.contains('touch');

/** Di layar sentuh, angka dan toolbar di atas ikut dihitung supaya pesawat tidak tersembunyi di baliknya. */
function coveredByTopbar() {
  return isTouchLayout() ? (boxOf('topbar')?.bottom ?? 0) + (isPhone() ? PHONE_TASK_ROOM : TASK_ROOM) : 0;
}

function coveredByDeck({ canvas, isShown, isMoved }: PanelState) {
  // HP: kemudi ada di sudut, jadi tengah bawah hanya tertutup tombol instrumen, atau panelnya bila dibuka di tempat asalnya.
  if (isPhone()) return spaceBelow(isShown && !isMoved ? canvas.getBoundingClientRect() : boxOf('phone-instruments'));
  const deck = document.getElementById('deck'), isTouch = isTouchLayout();
  if (!deck) return 0;
  const isCompact = deck.classList.contains('compact'), hasPanel = isCompact || deck.classList.contains('has-panel');
  // Panel tembus pandang: yang menutup hanya strip instrumen sampai ke bawah.
  if (isTouch && hasPanel && innerWidth >= innerHeight && innerHeight <= LOW_SCREEN) return spaceBelow(canvas.getBoundingClientRect());
  return isCompact && !isTouch ? 0 : deck.offsetHeight;
}
