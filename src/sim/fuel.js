/** Dua tangki sayap dengan pemilih KIRI, KANAN, atau KEDUANYA. */

/** @param {{left:number,right:number}} tanks galon @param {'left'|'right'|'both'|'off'} selector */
export function drawFuel(tanks, selector, gallons) {
  const usesLeft = selector === 'left' || selector === 'both';
  const usesRight = selector === 'right' || selector === 'both';
  const sources = Number(usesLeft && tanks.left > 0) + Number(usesRight && tanks.right > 0);
  if (sources === 0) return false;
  const share = gallons / sources;
  if (usesLeft) tanks.left = Math.max(tanks.left - share, 0);
  if (usesRight) tanks.right = Math.max(tanks.right - share, 0);
  return true;
}
