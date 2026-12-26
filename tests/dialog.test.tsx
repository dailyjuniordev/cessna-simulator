/** Dialog sebagai data: tombol menutup lalu bertindak, dan isi hasil tergambar lengkap. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToString } from 'react-dom/server';
import { Grades, Rewards } from '../src/app/results.tsx';
import { DialogController } from '../src/game/DialogController.ts';

test('Tombol dialog menutup dialog sebelum menjalankan aksinya', () => {
  const dialog = new DialogController();
  let wasOpen: boolean | null = null;
  dialog.open({ title: 'Jeda', buttons: [['Lanjut', () => { wasOpen = dialog.isOpen; }]] });
  assert.ok(dialog.isOpen);
  dialog.press(dialog.store.get().content!.buttons[0]);
  assert.equal(wasOpen, false);
  assert.equal(dialog.isOpen, false);
});

test('Bagikan: panel terbuka dari dialog hasil, dan Kembali membuka hasil itu lagi', () => {
  const dialog = new DialogController(), info = { title: 'Mendarat di Halim', score: 80, stars: 2, place: 'Halim, landasan 24', streak: 0, date: null };
  const result = { title: 'Mulus', buttons: [['Ulangi', () => {}] as [string, () => void]], share: info };
  dialog.open(result);
  dialog.openShare(info);
  assert.deepEqual(dialog.store.get().content!.body, [{ type: 'share', info }]);
  dialog.press(dialog.store.get().content!.buttons[0]);
  assert.equal(dialog.store.get().content, result);
});

test('Hasil misi: bintang, hadiah, dan rincian nilai', () => {
  const rewards = renderToString(<Rewards outcome={{ stars: 2, gained: 1, unlocked: 'angin-samping' }} unlockedName="Angin samping di Bandung" streak={3} />);
  assert.match(rewards, /2 dari 3 bintang/);
  assert.match(rewards, /2 bintang, \+1 baru/);
  assert.match(rewards, /Misi baru terbuka.*Angin samping di Bandung/);
  assert.match(rewards, /Rentetan 3 hari/);
  const grades = renderToString(<Grades result={{ total: 82, verdict: 'Mulus', place: 'Halim 24', code: 'WIHH', isOnRunway: true, fpm: 120, tip: 'Ratakan lebih awal.', rows: [{ label: 'Sentuhan', value: '120 kaki/mnt', points: 20, max: 25 }] }} />);
  assert.match(grades, /82<small>dari 100, Halim 24<\/small>/);
  assert.match(grades, /--part:80%/);
});
