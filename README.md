# Langit Priangan

Simulator terbang di browser: pesawat latih mesin tunggal di atas Jawa Barat, dari Halim ke Bandung.
Seluruhnya TypeScript: antarmuka dengan React, pemandangan dengan Three.js, panel instrumen dan peta digambar di kanvas.
Dijalankan dan dibundel dengan [Bun](https://bun.sh). `bun run typecheck` memeriksa semuanya dalam mode `strict`.

## Menjalankan

Perlu Bun 1.5 atau lebih baru (`brew install oven-sh/bun/bun`).

```bash
git clone https://github.com/dailyjuniordev/cessna-simulator.git
cd cessna-simulator
bun install
bun run dev         # server pengembangan dengan hot reload: http://localhost:5173
bun test            # uji fisika terhadap angka POH, uji sistem, dan uji misi
bun run typecheck
bun run build       # situs statis siap rilis di dist/ (termasuk data/)
bun run start       # server produksi dari kode sumber
```

`server.ts` melayani halaman (dibundel Bun beserta JS dan CSS-nya) dan folder `data/` apa adanya,
karena data medan dimuat game saat berjalan. Port bisa diganti dengan `PORT=5174 bun run dev`.

## Susunan kode

| Folder | Isi | Boleh bergantung pada |
| --- | --- | --- |
| `src/config` | Data: pesawat, bandara, cuaca, misi, checklist | `core` |
| `src/core` | Vektor, satuan, loop waktu tetap, pembaca PNG, `Store`, pembantu DOM kecil | tidak ada |
| `src/sim` | Fisika dan sistem pesawat. Tidak mengenal layar | `config`, `core` |
| `src/world` | Medan, landasan, permukaan tanah | `config`, `core` |
| `src/render` | Three.js: medan, langit, pesawat, kamera | `sim` (baca saja), `world` |
| `src/input` | Keyboard, mouse, gamepad; nilai kontrol sentuh diisi dek React | `core` |
| `src/ui` | Gambar kanvas: panel instrumen dan peta | `sim`, `world` |
| `src/app` | Antarmuka React: menu, dialog, HUD, laci, dan kontrol sentuh. Membaca `game.ui` dengan `useUi`, mengirim perintah lewat `game.act` | `game/uiState`, `core` |
| `src/audio` | Suara Web Audio | `core` |
| `src/game` | Pengatur: menyambungkan semuanya, misi, penilaian | semua |
| `tests` | Berjalan di Bun (`node:test`) tanpa browser | |
| `tools` | Pembuat data medan dari sumber terbuka | |

`sim` tidak boleh mengimpor `render` atau `ui`. Itu yang membuat fisika bisa diuji tanpa layar.

## Game dan React

`Game` menjalankan simulasi dan menerbitkan ringkasan keadaan ke `game.ui` (sebuah `Store`) sekitar sepuluh kali per detik.
Komponen di `src/app` membacanya dengan `useUi(pilih)` dan hanya digambar ulang bila bagian yang dipilih berubah.
Perintah kembali lewat `game.act(nama)` atau `game.operate(ubah)`. Kanvas panel dan peta dibuat `Game`, lalu ditempelkan React lewat `CanvasSlot`.

## Mengubah sesuatu

- **Pesawat baru:** salin objek di `src/config/aircraft.ts`, lalu jalankan `bun test`.
- **Misi baru:** tambah satu objek di `src/config/scenarios.ts`.
- **Bandara baru:** tambah di `src/config/airports.ts` dan `AIRPORTS` pada `tools/build_terrain.py`, lalu bangun ulang data medan supaya sekitar landasannya rata.
- **Tombol:** `src/input/bindings.ts`.

## Sumbu dan satuan

Simulasi memakai SI dengan sumbu NED (x utara, y timur, z bawah). Three.js memakai y ke atas.
Pertemuannya hanya di `src/render/coordinates.ts`.

## Data

Copernicus DEM GLO-30, ESA WorldCover 2021 (CC BY 4.0), dan OurAirports (domain publik).
Atribusi lengkap ada di menu "Sumber data". Bukan untuk navigasi atau pelatihan sungguhan.
