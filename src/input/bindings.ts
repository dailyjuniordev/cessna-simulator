/** Tombol keyboard. Kunci memakai KeyboardEvent.code supaya tidak tergantung tata letak. */
export const HELD = {
  pitchUp: ['KeyS', 'ArrowDown', 'Numpad2'], pitchDown: ['KeyW', 'ArrowUp', 'Numpad8'], rollLeft: ['KeyA', 'ArrowLeft', 'Numpad4'], rollRight: ['KeyD', 'ArrowRight', 'Numpad6'],
  yawLeft: ['KeyQ', 'Numpad0'], yawRight: ['KeyE', 'NumpadEnter'], throttleUp: ['KeyR', 'PageUp', 'F3'], throttleDown: ['KeyF', 'PageDown', 'F2'],
  trimUp: ['BracketRight', 'Numpad1'], trimDown: ['BracketLeft', 'Numpad7'], mixtureUp: ['Quote'], mixtureDown: ['Semicolon'],
  brake: ['Space', 'KeyB'], brakeLeft: ['Comma'], brakeRight: ['Period'],
};
/** Tombol yang biasa dipakai browser; dicegah supaya tidak memuat ulang, menggulir, atau membuka pencarian. */
export const BROWSER_KEYS = /^(Arrow|Space|Page|Numpad|F[23]$)/;

/** Kepekaan keyboard: pengali lama tombol ditahan sampai kemudi penuh, dan pengali batas defleksi. */
export const KEY_SENSITIVITY = {
  pelan: { label: 'Pelan', note: 'Kemudi bergerak lebih lambat dan lebih kecil. Cocok untuk koreksi halus.', ramp: 1.6, limit: 0.75 },
  normal: { label: 'Normal', note: 'Ketuk untuk koreksi kecil, tahan untuk manuver.', ramp: 1, limit: 1 },
  cepat: { label: 'Cepat', note: 'Kemudi bereaksi lebih cepat dan lebih besar. Untuk pilot yang sudah terbiasa.', ramp: 0.6, limit: 1.25 },
};

export type HeldAction = keyof typeof HELD;
export type KeySensitivity = keyof typeof KEY_SENSITIVITY;

export const PRESSED: Record<string, string> = {
  KeyG: 'flapsDown', KeyT: 'flapsUp', KeyV: 'nextView', KeyP: 'parkingBrake', KeyZ: 'autopilot', KeyN: 'map', KeyC: 'checklist', KeyX: 'systems',
  KeyM: 'mouseYoke', Escape: 'pause', KeyL: 'timeScale', KeyH: 'alignHeading', Slash: 'help', KeyI: 'instruments',
  Digit1: 'view:cockpit', Digit2: 'view:chase', Digit3: 'view:wing', Digit4: 'view:tower', Digit5: 'view:flyby', Digit6: 'view:top',
};

export type Device = 'keyboard' | 'gamepad' | 'touch';
export interface GuideGroup { title: string; rows: Array<[string, string]> }

/** Panduan kontrol per perangkat, dikelompokkan supaya mudah dicari. */
export const CONTROL_GUIDE: Record<Device, GuideGroup[]> = {
  keyboard: [
    { title: 'Kemudi', rows: [['S / ↓', 'Tarik: hidung naik'], ['W / ↑', 'Dorong: hidung turun'], ['A D / ← →', 'Miring kiri/kanan untuk berbelok'], ['Q E', 'Rudder: putar hidung kiri/kanan'], ['[ ]', 'Trim: kurangi beban kemudi'], ['M', 'Kemudi ikut posisi mouse']] },
    { title: 'Mesin', rows: [['R / PgUp', 'Tambah gas'], ['F / PgDn', 'Kurangi gas'], ['; \u2019', 'Campuran bahan bakar (mode Realistis)']] },
    { title: 'Roda, rem, flap', rows: [['Spasi / B', 'Rem (tahan)'], [', .', 'Rem kiri/kanan saja'], ['P', 'Rem parkir nyala/mati'], ['G', 'Flap turun satu tahap'], ['T', 'Flap naik satu tahap']] },
    { title: 'Kamera', rows: [['V', 'Ganti kamera'], ['I', 'Instrumen di kamera luar'], ['1–6', 'Kokpit, belakang, sayap, menara, lintas, atas'], ['Seret mouse', 'Lihat sekeliling'], ['Gulir', 'Perbesar/perkecil']] },
    { title: 'Alat', rows: [['Z', 'Autopilot'], ['X', 'Panel sistem'], ['N', 'Peta'], ['C', 'Checklist'], ['L', 'Percepat waktu'], ['H', 'Samakan penunjuk arah dengan kompas'], ['?', 'Panduan ini'], ['Esc', 'Jeda']] },
    { title: 'Gaya simulator · numpad', rows: [['Num 2 / Num 8', 'Hidung naik/turun'], ['Num 4 / Num 6', 'Miring kiri/kanan'], ['Num 0 / Num ↵', 'Rudder kiri/kanan (↵ = Enter numpad)'], ['Num 1 / Num 7', 'Trim hidung naik/turun'], ['F2 / F3', 'Kurangi/tambah gas']] },
  ],
  gamepad: [
    { title: 'Terbang', rows: [['Stik kiri', 'Kemudi: tarik, dorong, miring'], ['Stik kanan', 'Rudder'], ['RT / LT', 'Tambah/kurangi gas'], ['B', 'Rem (tahan)'], ['LB', 'Rem parkir'], ['A / X', 'Flap turun / naik'], ['D-pad ↑ ↓', 'Trim']] },
    { title: 'Kamera & alat', rows: [['Y', 'Ganti kamera'], ['RB', 'Autopilot'], ['Back', 'Peta'], ['Start', 'Jeda']] },
  ],
  touch: [
    { title: 'Kemudi', rows: [['Stik bulat', 'Seret ke bawah: hidung naik. Ke atas: hidung turun. Kiri/kanan: miring untuk berbelok'], ['Bilah Rudder', 'Seret kiri/kanan untuk memutar hidung'], ['Trim ▲ ▼', 'Kurangi beban kemudi']] },
    { title: 'Mesin, rem, flap', rows: [['Tuas Gas', 'Seret ke atas untuk tambah gas'], ['Rem', 'Tahan untuk mengerem'], ['Parkir', 'Rem parkir nyala/mati'], ['Flap + / Flap −', 'Turunkan / naikkan flap']] },
    { title: 'Layar', rows: [['Seret layar', 'Lihat sekeliling'], ['Cubit', 'Perbesar/perkecil'], ['Tombol atas', 'Kamera, Instrumen, Peta, Sistem, Checklist, Kontrol, Jeda']] },
  ],
};

/** Kontrol paling penting untuk penerbangan pertama. */
export const ESSENTIALS: Record<'keyboard' | 'touch', Array<[string, string]>> = {
  keyboard: [['P', 'Lepas rem parkir'], ['R / F', 'Tambah/kurangi gas'], ['S / W', 'Tarik/dorong kemudi'], ['A / D', 'Miring untuk berbelok'], ['G / T', 'Flap turun / naik'], ['Spasi', 'Rem'], ['?', 'Semua kontrol']],
  touch: [['Parkir', 'Lepas rem parkir'], ['Tuas Gas', 'Seret ke atas untuk tambah gas'], ['Stik bulat', 'Seret ke bawah untuk naik, ke samping untuk belok'], ['Flap + / Flap −', 'Flap turun / naik'], ['Rem', 'Tahan untuk mengerem']],
};

/**
 * Daftar kontrol sentuh untuk HP: Parkir menjadi chip Rem parkir, tombol Instrumen ada di bawah,
 * Sistem/Checklist/Kontrol ada di ⋯, dan bilah Rudder hanya tampil di Realistis.
 */
export function phoneRows(rows: Array<[string, string]>, isRealistic: boolean): Array<[string, string]> {
  return rows.flatMap(([key, use]): Array<[string, string]> => {
    if (key === 'Bilah Rudder') return isRealistic ? [[key, use]] : [];
    if (key === 'Parkir') return [['Chip Rem parkir', use]];
    if (key === 'Tombol atas') return [[key, 'Kamera, Peta, Jeda. Sistem, Checklist, Kontrol ada di ⋯'], ['Instrumen', 'Buka/tutup baris instrumen di bawah']];
    return [[key, use]];
  });
}

/** Petunjuk tombol untuk tugas misi, menurut `step.action`. */
export const TASK_HINTS = {
  parkingBrake: { keyboard: 'Tekan P', touch: 'Ketuk Parkir' },
  throttle: { keyboard: 'R tambah gas · F kurangi', touch: 'Seret tuas Gas' },
  pitch: { keyboard: 'Tahan S/↓ untuk naik · W/↑ untuk turun', touch: 'Seret stik ke bawah untuk naik' },
  roll: { keyboard: 'A/← miring kiri · D/→ miring kanan', touch: 'Seret stik ke kiri/kanan' },
  flaps: { keyboard: 'G flap turun · T flap naik', touch: 'Ketuk Flap + / −' },
  brakes: { keyboard: 'Tahan Spasi', touch: 'Tahan Rem' },
  rudder: { keyboard: 'Q rudder kiri · E rudder kanan', touch: 'Seret bilah Rudder' },
  trim: { keyboard: '[ dan ] untuk trim', touch: 'Ketuk Trim ▲ / ▼' },
  systems: { keyboard: 'Tekan X atau tombol Sistem', touch: 'Ketuk Sistem di atas' },
  mixture: { keyboard: '; kurangi campuran · \u2019 tambah', touch: 'Ketuk Sistem, lalu geser Campuran' },
};
