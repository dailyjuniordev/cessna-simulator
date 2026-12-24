/** Layar sentuh: ditandai `main.ts` dengan kelas `touch` di body. */
export const isTouchDevice = () => document.body.classList.contains('touch');

/** Sisi pendek layar (px) di bawah ini dianggap HP. HP hanya dimainkan mendatar; tablet bebas. */
export const PHONE_SHORT_SIDE = 500;

export const isPhoneScreen = (width: number, height: number) => Math.min(width, height) < PHONE_SHORT_SIDE;

/** HP: ditandai `main.ts` dengan kelas `phone` di body. */
export const isPhone = () => document.body.classList.contains('phone');
