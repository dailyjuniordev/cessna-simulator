/** Isi dialog yang tidak bergantung pada hasil penerbangan. Aksinya diberikan pemanggil. */
import type { Scenario } from '../config/scenarios.ts';
import { isTouchDevice } from '../core/device.ts';
import { shortDate } from './daily.ts';
import type { DailyScenario } from './daily.ts';
import type { DialogButton, DialogContent } from './DialogController.ts';

type Act = () => void;
const CLOSE: DialogButton = ['Tutup', () => {}];

export const briefingDialog = (scenario: Scenario, isManualRudder: boolean, { start, leave }: { start: Act; leave: Act }): DialogContent => ({
  title: scenario.name, text: scenario.summary, wide: true,
  body: [{ type: 'briefing', scenario, isManualRudder }],
  buttons: [['Mulai terbang', start], ['Kembali ke menu', leave]],
});

/**
 * Sambutan dari tautan tantangan harian.
 * @param date tanggal tantangan di tautan; yang dimainkan selalu tantangan hari ini
 * @param learn hanya untuk pemain yang belum membuka tantangan harian
 */
export const invitationDialog = (daily: DailyScenario, date: string, isManualRudder: boolean, { start, learn }: { start: Act; learn?: Act }): DialogContent => ({
  title: `Tantangan harian ${shortDate(daily.date)}`, wide: true,
  text: date === daily.date ? daily.summary : 'Tautanmu untuk tanggal lain. Ini tantangan hari ini, dengan bandara dan cuaca yang berbeda.',
  body: [{ type: 'briefing', scenario: daily, isManualRudder }],
  buttons: [['Mulai terbang', start], ...(learn ? [['Belajar dulu', learn] satisfies DialogButton] : []), ['Lihat menu', () => {}]],
});

export const controlsDialog = (button: DialogButton): DialogContent => ({
  title: 'Kontrol', wide: true,
  text: isTouchDevice() ? 'Kontrol ada di bagian bawah layar.' : 'Keyboard, dengan pilihan gamepad di bawah. Tombol yang sedang dibutuhkan juga tertulis di kotak tugas.',
  body: [{ type: 'controls' }], buttons: [button],
});

export const logbookDialog = (): DialogContent => ({
  title: 'Buku log pilot', wide: true, text: 'Catatan semua penerbanganmu di perangkat ini.',
  body: [{ type: 'logbook' }], buttons: [CLOSE],
});

/** @param back membuka lagi dialog sebelumnya, bila ada */
export const leaderboardDialog = (date: string, back?: Act): DialogContent => ({
  title: `Papan peringkat ${shortDate(date)}`, text: 'Semua pemain mendapat bandara dan cuaca yang sama. Nilai terbaik yang dihitung.',
  body: [{ type: 'leaderboard', date }], buttons: [back ? ['Kembali', back] : CLOSE],
});

export const pauseDialog = (name: string, speed: number, acts: { resume: Act; controls: Act; speedUp: Act; settings: Act; retry: Act; leave: Act }): DialogContent => ({
  title: 'Jeda', text: name, body: [{ type: 'essentials' }],
  buttons: [
    ['Lanjut terbang', acts.resume], ['Semua kontrol', acts.controls], [`Percepat waktu: ${speed}×`, acts.speedUp],
    ['Pengaturan', acts.settings], ['Ulangi', acts.retry], ['Menu utama', acts.leave],
  ],
});

export const settingsDialog = (name: string, back: Act): DialogContent => ({
  title: 'Pengaturan', text: name, body: [{ type: 'settings' }], buttons: [['Kembali', back]],
});

/** @param leave kembali ke menu; kosong bila pemain sudah di menu */
export const terrainFailedDialog = (retry: Act, leave?: Act): DialogContent => ({
  title: 'Medan gagal dimuat', text: 'Daerah ini belum tersimpan di perangkatmu. Sambungkan internet, lalu coba lagi.',
  buttons: [['Coba lagi', retry], leave ? ['Menu utama', leave] : CLOSE],
});
