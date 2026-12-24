/** Saran setelah kecelakaan: satu hal yang bisa dicoba pada penerbangan berikutnya. */
import type { CrashCause } from '../sim/Simulation.ts';

const TIPS: Record<CrashCause, string> = {
  hard: 'Mulai ratakan hidung sedikit lebih awal, kira-kira setinggi rumah dua lantai. Laju turun saat menyentuh sebaiknya di bawah 300 kaki/menit.',
  wing: 'Jaga sayap tetap datar saat dekat tanah. Pakai belokan kecil dan selesaikan sebelum rendah.',
  nose: 'Jangan dorong hidung ke bawah saat dekat tanah. Kalau pendekatannya terlalu tinggi, tambah gas, naik lagi, lalu coba ulang.',
  water: 'Awasi angka Kaki dan mulai menanjak lebih awal. Buka Peta untuk mencari landasan terdekat.',
  overstress: 'Gerakkan kemudi lebih halus saat cepat. Kurangi gas dulu, baru tarik hidung pelan-pelan.',
  overspeed: 'Kurangi gas saat hidung turun, dan jaga kecepatan di bawah 129 knot.',
};
const STALL_TIP = 'Pesawat kehilangan daya angkat karena terlalu pelan. Begitu tulisan STALL muncul, turunkan hidung sedikit dan tambah gas.';

/** Stall adalah penyebab sebenarnya bila sayap sudah kehilangan daya angkat sebelum menyentuh tanah. */
export const crashTip = (cause: CrashCause, isStalled: boolean) => (isStalled && cause !== 'overstress' && cause !== 'overspeed' ? STALL_TIP : TIPS[cause]);
