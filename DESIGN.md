# Arah desain Mengudara

Catatan ini menulis ulang arahan yang sudah diberikan pemilik dan keputusan yang sudah ada di `styles/base.css`. Kalau ada yang berubah, ubah token di sana dan catatannya di sini.

## Identitas

- **Arahan pemilik:** "playful minimalism", dengan aksen gambar tangan (doodle) dan stiker.
- **Kiasan utama:** papan catatan pilot (kneeboard) di atas kertas berpetak. HUD dan menu adalah stiker yang ditempel di atasnya.
- **Untuk siapa:** pemula yang ingin belajar terbang di atas Jawa. Mode Realistis tersedia untuk yang sudah mahir.

Dial: ENERGY 2 / RHYTHM 2 / MOTION 1. Dial ini dibaca dari tampilan yang sekarang dan sudah dikonfirmasi pemilik (2026-12-24).
- **ENERGY 2:** ramah dan hangat, tapi pemandangan 3D tetap jadi bintangnya.
- **RHYTHM 2:** pola stiker yang konsisten, dengan beberapa jeda: kartu tantangan harian, dan coretan "mulai di sini!".
- **MOTION 1:** gerak hanya sebagai jawaban atas aksi pemain, atau untuk menarik perhatian sekali.

## Logo

- Nama game: **Mengudara**. Simbolnya huruf M berbentuk dua gunung, dengan burung walet kuning naik di antaranya. Di tulisan "Mengudara", simbol itu menjadi huruf M.
- Berkas master ada di `docs/branding/logo`. `public/logo.svg` dan `public/icons` adalah salinannya.
- Di latar gelap pakai versi terbalik. Di bawah 48 px pakai `simbol-kecil` atau `ikon-kecil`.

## Warna

Warna inti ada tiga, ditambah satu aksen. Warna lain hanya boleh dipakai sebagai kode data.

| Token | Nilai | Peran |
|---|---|---|
| `--paper` / `--paper-deep` / `--grid` | #fdfcf8 / #eef3f7 / #e3ecf2 | Kertas: latar menu, dialog, dan laci. |
| `--paper-ink` | #1f2a44 | Tinta: teks, garis tepi stiker, dan bayangan tekan. |
| `--paper-soft` | #5d6880 | Teks pendukung. Lulus 4,5:1 di semua latar kertas. |
| `--marker` | #ffd43b | **Aksen tunggal**: tombol utama, pilihan aktif, tab aktif, sorotan stabilo. |
| `--sky` / `--leaf` / `--pink` | #8ed1fc / #9be39b / #ff9ec7 | **Kode data**, tidak dipakai untuk hiasan. Biru untuk kecepatan, hijau untuk ketinggian dan hal yang "baik/selesai", merah muda untuk arah dan navigasi. Pasangan ini juga dipakai di siaran ulang, checklist, dan stempel paspor, supaya artinya sama di mana pun. |
| `--signal` | #ff5a3c | Peringatan dalam bentuk garis dan tanda, misalnya garis putus petunjuk. |
| `--signal-deep` | #c8341a | Peringatan berupa bidang yang berisi teks putih (5,30:1). |

Gradasi di ikon misi adalah identitas tiap misi, jadi tidak dipakai di tempat lain.

## Huruf

| Token | Huruf | Alasan |
|---|---|---|
| `--ui` | Plus Jakarta Sans | Huruf sans yang bulat dan ramah, dibuat di Jakarta. Dipakai untuk semua teks UI. |
| `--hand` | Caveat | Suara tulisan tangan untuk label kecil di stiker, ukurannya minimal 13 px. Di bawah ukuran itu dipakai `--ui`. |
| `--num` | B612 | Huruf yang dirancang untuk layar kokpit, supaya angka terbaca sekilas saat terbang. |

## Bentuk dan permukaan

- **Kertas berpetak (`--graph`)** hanya ada di permukaan kertas: menu, dialog, dan laci. Gunanya menjaga kiasan kneeboard. Tidak dipakai di atas pemandangan 3D.
- **Stiker (`--sticker`)**: tepi putih ditambah bayangan keras. Dipakai untuk setiap elemen yang melayang di atas pemandangan 3D, supaya tetap terbaca di atas langit maupun medan. Di atas kertas, cukup dipakai `--press`.
- **Tepi goyang (`--wobble`)**: sudut sedikit tidak rata, seperti digambar tangan. Tombol berbentuk pil hanya dipakai untuk chip dan tab.
- **Ikon**: SVG dengan isi warna tinta (`icons.tsx`, termasuk `Glyph`). Emoji tidak dipakai, karena bentuknya berbeda di tiap sistem operasi.

## Menu

- **Halaman awal menjawab satu pertanyaan: terbang apa sekarang?** Tidak ada panel penuh: logo dan satu kartu misi menempel di atas pemandangan, pesawat terlihat dari depan samping. Kartu misi berisi ringkasan, jam, cuaca, lama, dan tombol Terbang. Penerbangan lain cukup dua stiker di kanan bawah: Pilih misi (cuplikan peta dan bintang) dan Tantangan hari ini, dengan tombol kecil Papan peringkat di bawahnya. Hal baru masuk ke daftar misi atau Pengaturan, bukan ke sini.
- **Pilih misi hanya satu layar.** Daftar per kategori di kiri, peta di kanan, dan satu tombol Terbang di bawah daftar. Keduanya memilih hal yang sama: mengetuk pin menyorot kartunya, memilih kartu menyorot pinnya. Membuka tab langsung memilih misi di dalamnya, jadi tombol Terbang selalu sesuai dengan yang terlihat. Tombol kembali selalu ke halaman awal. Rute hanya digambar untuk misi yang berpindah tempat. Peta bisa digeser dan diperbesar, dan bergerak sendiri ke misi yang baru dipilih. Peta selalu memenuhi layar: diperkecil paling jauh sampai tepinya, tanpa kertas kosong di luarnya. Di layar besar, peta kecil di kanan atas memperlihatkan seluruh Jawa dan bagian yang sedang terlihat. Tempat yang dilewati misi wisata diberi nama di rutenya.
- Setelah sebuah misi selesai, misi jalur belajar berikutnya terpilih sendiri.
- Daftar misi dibagi per kategori. Hanya kartu terpilih yang menampilkan ringkasan; kartu terkunci menampilkan syaratnya setelah diketuk.

## Gerak

- Jawaban atas aksi pemain: dialog masuk, stiker alert ditempel, bintang muncul, kartu menggeleng saat terkunci. Masing-masing hanya sekali.
- Penarik perhatian (peringatan, petunjuk tugas, hembusan angin) diulang beberapa kali, lalu berhenti. Setelah itu, keadaannya tetap ditunjukkan lewat warna atau garis.
- Satu-satunya gerak yang terus berulang adalah peraga putar HP, karena itulah satu-satunya isi layar saat HP dipegang tegak.
- Semua gerak dimatikan kalau pengguna menyalakan `prefers-reduced-motion`.

## Ukuran

- Target sentuh minimal 44 px.
- Kontras teks minimal 4,5:1. Cek dengan `contrast-check.py` dari skill antislop-human.
