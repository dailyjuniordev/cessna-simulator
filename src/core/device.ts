/** Layar sentuh: ditandai `main.ts` dengan kelas `touch` di body. */
export const isTouchDevice = () => document.body.classList.contains('touch');

/** Sisi pendek layar (px) di bawah ini dianggap HP. HP hanya dimainkan mendatar; tablet bebas. */
export const PHONE_SHORT_SIDE = 500;

export const isPhoneScreen = (width: number, height: number) => Math.min(width, height) < PHONE_SHORT_SIDE;

/** Ukuran yang dibaca saat halaman dimuat, untuk `detectPhone`. */
export interface ScreenInfo { screenWidth: number; screenHeight: number; innerWidth: number; innerHeight: number; pixelRatio: number }

/**
 * Apakah layar sentuh ini HP. Selain ukuran layar, dipakai juga:
 * - ukuran layar dibagi rasio piksel, untuk browser yang melaporkan `screen` dalam piksel fisik;
 * - tinggi jendela saat mendatar, supaya HP yang tetap terbaca besar tetap mendapat tata letak HP.
 */
export function detectPhone({ screenWidth, screenHeight, innerWidth, innerHeight, pixelRatio }: ScreenInfo) {
  const isPhysical = pixelRatio > 1 && Math.max(screenWidth, screenHeight) > Math.max(innerWidth, innerHeight) * 1.5;
  const scale = isPhysical ? pixelRatio : 1;
  if (isPhoneScreen(screenWidth / scale, screenHeight / scale)) return true;
  return innerWidth > innerHeight && innerHeight < PHONE_SHORT_SIDE;
}

/** HP: ditandai `main.ts` dengan kelas `phone` di body. */
export const isPhone = () => document.body.classList.contains('phone');
