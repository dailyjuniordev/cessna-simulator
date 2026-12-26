/** Lagu tema Mengudara: 12 birama, 98 ketukan per menit, dalam D mayor. */
import type { SongBand } from './songBand.ts';

const BEAT = 60 / 98, BAR = 4 * BEAT;
/** Gema dan nada terakhir masih terdengar selama ini setelah lagu habis (detik). */
export const SONG_TAIL = 3;

export type SongPart = 'menu' | 'flight' | 'landing';
export interface Song {
  /** Panjang tanpa ekor gema (detik). */
  seconds: number;
  isLooping: boolean;
  write: (band: SongBand) => void;
}

/** Nada MIDI dan panjangnya dalam ketukan. */
type Note = readonly [midi: number, beats: number];
type Chord = readonly number[];

const D: Chord = [50, 57, 62, 66, 69], BM: Chord = [47, 54, 59, 62, 66], G: Chord = [43, 50, 59, 62, 67], A: Chord = [45, 52, 57, 61, 64];
/** Akor tiap birama: untuk paruh pertama dan paruh kedua. */
const CHORDS: ReadonlyArray<readonly [Chord, Chord]> = [[D, D], [G, G], [D, D], [A, A], [D, D], [BM, BM], [G, G], [A, A], [D, D], [BM, BM], [G, A], [D, D]];
/** Empat birama pertama hanya gitar, angklung, dan marimba; tepuk tangan menyusul di birama ketiga. */
const INTRO_BARS = 4, CLAP_BAR = 2;
/** Motif lagu, menanjak seperti lepas landas: sol do re mi sol. */
const MOTIF: readonly Note[] = [[69, 0.5], [74, 0.5], [76, 0.5], [78, 0.5], [81, 2]];
const INTRO_ANSWER: readonly Note[] = [[71, 0.5], [74, 0.5], [76, 0.5], [78, 0.5], [76, 2]];
const HALF_CLOSE: readonly Note[] = [[81, 1], [78, 0.5], [76, 2.5]];
/** Melodi suling setelah pembuka, satu baris tiap birama. */
const TUNE: ReadonlyArray<readonly Note[]> = [
  MOTIF,
  [[83, 1], [81, 0.5], [78, 2.5]],
  [[71, 0.5], [74, 0.5], [76, 0.5], [79, 0.5], [83, 2]],
  HALF_CLOSE,
  MOTIF,
  [[86, 1], [83, 0.5], [81, 0.5], [78, 2]],
  [[79, 1], [83, 1], [81, 1], [76, 0.5], [78, 0.5]],
  [[74, 3.2]],
];
/** Jawaban angklung di paruh kedua birama melodi: birama, lalu dua nada. */
const ANSWERS = [[1, 74, 78], [3, 73, 76], [4, 66, 69], [5, 66, 71], [6, 67, 71], [7, 66, 69]] as const;
/** Urutan senar yang dipetik tiap setengah ketukan. */
const PICKING = [0, 2, 3, 4, 1, 3, 4, 3];

const chordAt = (bar: number, beat: number) => CHORDS[bar][beat < 2 ? 0 : 1];
/** Akor yang berganti di tengah birama dimulai dari senar basnya. */
const stringAt = (bar: number, beat: number, string: number) => chordAt(bar, beat)[beat === 2 && CHORDS[bar][0] !== CHORDS[bar][1] ? 0 : string];

function playLine(play: SongBand['flute'], notes: readonly Note[], start: number, volume: number) {
  let at = start;
  for (const [midi, beats] of notes) { play(at, midi, beats * BEAT * 0.96, volume); at += beats * BEAT; }
}

/** Marimba menggandakan melodi, digeser `shift` nada. */
const playMarimba = (band: SongBand, notes: readonly Note[], start: number, volume: number, shift = 0) =>
  playLine((at, midi, _, loud) => band.marimba(at, midi + shift, loud), notes, start, volume);

/** Ukulele, bas, dan drum yang mengiringi suling. */
function writeRhythm(band: SongBand, bar: number) {
  const at = (beat: number) => bar * BAR + beat * BEAT;
  for (const beat of [0.5, 1.5, 2.5, 3.5]) chordAt(bar, beat).slice(2).forEach((midi, i) => band.ukulele(at(beat) + 0.006 * i, midi + 12, 0.05));
  for (const [beat, beats] of [[0, 1.2], [1.5, 0.4], [2, 1.2], [3.5, 0.4]]) {
    const [root] = chordAt(bar, beat);
    band.bass(at(beat), root > 47 ? root - 12 : root, beats * BEAT, 0.22);
  }
  for (const beat of [0, 2]) band.kick(at(beat), 0.36);
}

function writeMenu(band: SongBand) {
  for (let bar = 0; bar < CHORDS.length; bar++) {
    const start = bar * BAR, isIntro = bar < INTRO_BARS;
    PICKING.forEach((string, i) => band.guitar(start + (i * BEAT) / 2, stringAt(bar, i / 2, string), i % 4 ? 0.2 : 0.3));
    for (let i = 0; i < 8; i++) band.shaker(start + (i * BEAT) / 2, (i % 2 ? 0.06 : 0.032) * (isIntro ? 0.7 : 1));
    if (bar >= CLAP_BAR) for (const beat of [1, 3]) band.clap(start + beat * BEAT, isIntro ? 0.16 : 0.3);
    if (!isIntro) writeRhythm(band, bar);
  }
  const entrance = INTRO_BARS * BAR;
  [50, 47, 45].forEach((midi, i) => band.tom(entrance + (i / 2 - 1.5) * BEAT, midi, 0.18));
  band.crash(entrance, 0.07);
  for (const [notes, bar] of [[MOTIF, 0], [INTRO_ANSWER, 2]] as const) {
    playLine(band.angklung, notes, bar * BAR, 0.13);
    playMarimba(band, notes, bar * BAR, 0.12);
  }
  TUNE.forEach((notes, i) => {
    playLine(band.flute, notes, entrance + i * BAR, 0.2);
    playMarimba(band, notes, entrance + i * BAR, 0.1, -12);
  });
  for (const [bar, low, high] of ANSWERS) {
    const at = entrance + bar * BAR + 2 * BEAT;
    band.angklung(at, low, BEAT * 1.7, 0.09); band.angklung(at, high, BEAT * 1.7, 0.11);
  }
}

/** Tipis dan pelan, supaya suara mesin tetap jelas. */
function writeFlight(band: SongBand) {
  for (let bar = 0; bar < CHORDS.length; bar++) [0, 2, 3, 4].forEach((string, beat) => band.guitar(bar * BAR + beat * BEAT, stringAt(bar, beat, string), beat ? 0.12 : 0.18));
  playLine(band.flute, MOTIF, 4 * BAR, 0.07);
  playMarimba(band, MOTIF, 4 * BAR, 0.04, -12);
  playLine(band.flute, HALF_CLOSE, 7 * BAR, 0.06);
  playMarimba(band, HALF_CLOSE, 7 * BAR, 0.035, -12);
  playLine(band.angklung, [[74, 2]], 11 * BAR, 0.04);
}

/** Motif yang dipercepat, ditutup satu akor. */
function writeLanding(band: SongBand) {
  const step = BEAT / 4, close = 4 * step;
  MOTIF.slice(0, 4).forEach(([midi], i) => { band.angklung(i * step, midi, 0.09, 0.2); band.marimba(i * step, midi, 0.14); band.guitar(i * step, midi - 12, 0.2); });
  D.forEach((midi, i) => band.guitar(close + i * 0.018, midi, 0.24));
  band.bass(close, 38, 1.6, 0.17);
  band.kick(close, 0.3); band.clap(close, 0.22); band.crash(close, 0.06);
  band.flute(close, 81, 1.5, 0.17);
  band.angklung(close, 78, 1.3, 0.07); band.angklung(close, 81, 1.3, 0.07);
}

export const SONGS: Record<SongPart, Song> = {
  menu: { seconds: CHORDS.length * BAR, isLooping: true, write: writeMenu },
  flight: { seconds: CHORDS.length * BAR, isLooping: false, write: writeFlight },
  landing: { seconds: 2.4, isLooping: false, write: writeLanding },
};
