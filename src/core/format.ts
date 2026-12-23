/** Jam desimal sebagai teks jam.menit, misalnya 9,5 menjadi "09.30". */
export const clock = (hour: number) => `${String(Math.floor(hour)).padStart(2, '0')}.${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`;
