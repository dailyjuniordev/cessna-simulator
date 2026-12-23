/** Dua tangki sayap dengan pemilih KIRI, KANAN, atau KEDUANYA. */

export type FuelSelector = 'left' | 'right' | 'both' | 'off';

/** Ambil bahan bakar (galon) dari tangki yang dipilih; false bila tidak ada yang mengalir. */
export function drawFuel(tanks: { left: number; right: number }, selector: FuelSelector, gallons: number) {
  const usesLeft = selector === 'left' || selector === 'both';
  const usesRight = selector === 'right' || selector === 'both';
  const sources = Number(usesLeft && tanks.left > 0) + Number(usesRight && tanks.right > 0);
  if (sources === 0) return false;
  const share = gallons / sources;
  if (usesLeft) tanks.left = Math.max(tanks.left - share, 0);
  if (usesRight) tanks.right = Math.max(tanks.right - share, 0);
  return true;
}
