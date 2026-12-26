/** Lagu tema Mengudara untuk orkestra: 24 birama, 88 ketukan per menit, dalam D mayor. */
import type { Orchestra } from './orchestra.ts';

const BEAT = 60 / 88;
export const BAR = 4 * BEAT;

export type SongPart = 'menu' | 'flight' | 'landing';
export interface Song {
  bars: number;
  isLooping: boolean;
  /** Tulis satu birama yang dimulai pada detik `start`. */
  writeBar: (orchestra: Orchestra, bar: number, start: number) => void;
}

/** Nada MIDI dan panjangnya dalam ketukan. */
type Note = readonly [midi: number, beats: number];
/** Nada bas, lalu empat nada akor dari rendah ke tinggi. */
type Chord = readonly [bass: number, ...notes: number[]];
type Hit = readonly [beat: number, volume: number];

const D: Chord = [38, 57, 62, 66, 69], D_F: Chord = [42, 57, 62, 66, 69], A_C: Chord = [37, 57, 61, 64, 69], A: Chord = [45, 57, 61, 64, 69];
const BM: Chord = [47, 59, 62, 66, 71], G: Chord = [43, 59, 62, 67, 71], EM: Chord = [40, 59, 64, 67, 71];

/** Susunan lagu menu: birama pertama tiap bagian. */
const THEME = 4, BUILD = 8, PEAK = 12, OUTRO = 20;
const CHORDS: readonly Chord[] = [D, G, D, A, D, A_C, BM, G, D_F, EM, G, A, G, A, BM, D_F, G, A, D, D, G, D, EM, A];
/** Melodi dari birama THEME sampai OUTRO, satu baris tiap birama. */
const TUNE: ReadonlyArray<readonly Note[]> = [
  [[69, 1], [74, 2], [76, 1]],
  [[76, 2], [73, 1], [69, 1]],
  [[78, 2.5], [76, 0.5], [74, 1]],
  [[71, 3], [74, 1]],
  [[78, 1.5], [79, 0.5], [81, 2]],
  [[79, 1.5], [78, 0.5], [76, 2]],
  [[74, 1], [71, 1], [79, 1.5], [78, 0.5]],
  [[76, 3], [78, 1]],
  [[83, 2], [81, 1], [79, 1]],
  [[81, 2.5], [78, 0.5], [76, 1]],
  [[78, 1], [81, 1], [86, 2]],
  [[85, 0.5], [86, 0.5], [81, 3]],
  [[83, 1.5], [81, 0.5], [79, 1], [78, 1]],
  [[76, 1], [78, 1], [79, 1], [81, 1]],
  [[86, 4]],
  [],
];
/** Nada akor yang dimainkan tiap setengah ketukan. */
const ARPEGGIO = [1, 2, 3, 4, 3, 2, 4, 3], PULSE = [1, 3, 2, 3, 4, 3, 2, 3];
const BUILD_DRUMS: readonly Hit[] = [[0, 0.22], [2.5, 0.12]], PEAK_DRUMS: readonly Hit[] = [[0, 0.3], [2, 0.26], [3, 0.16], [3.5, 0.2]];
/** Tangga piano yang menutup puncak lagu. */
const PIANO_RUN = [62, 66, 69, 74, 78, 81, 86, 90];

/** Timpani dan nada bas piano tidak lebih rendah dari E2. */
const raise = (midi: number) => (midi < 40 ? midi + 12 : midi);

function playLine(notes: readonly Note[], start: number, play: (at: number, midi: number, length: number) => void) {
  let at = start;
  for (const [midi, beats] of notes) { play(at, midi, beats * BEAT * 0.97); at += beats * BEAT; }
}

function writeMelody(orchestra: Orchestra, bar: number, start: number) {
  playLine(TUNE[bar - THEME] ?? [], start, (at, midi, length) => {
    if (bar >= PEAK) {
      orchestra.violins(at, midi, length, 0.08); orchestra.violins(at, midi - 12, length, 0.05);
      orchestra.horn(at, midi - 12, length, 0.15, 1.6);
      return;
    }
    orchestra.horn(at, midi - 12, length, 0.2, 1.15); orchestra.horn(at, midi, length, 0.045, 1.3);
    if (bar >= BUILD) orchestra.violins(at, midi, length, 0.04);
  });
}

function writeDrums(orchestra: Orchestra, bar: number, start: number) {
  const isPeak = bar >= PEAK;
  for (const [beat, volume] of isPeak ? PEAK_DRUMS : BUILD_DRUMS) orchestra.drum(start + beat * BEAT, volume);
  if (isPeak) orchestra.timpani(start, raise(CHORDS[bar][0]), 0.3);
  if (bar === PEAK || bar === PEAK + 6) orchestra.crash(start, 0.16);
  if (bar === PEAK - 1) {
    for (let i = 0; i < 8; i++) orchestra.timpani(start + (2 + i / 4) * BEAT, 45, 0.08 + i * 0.025);
    orchestra.cymbalRise(start + BEAT, 3 * BEAT, 0.13);
  }
  if (bar === PEAK + 5) orchestra.cymbalRise(start + 2 * BEAT, 2 * BEAT, 0.11);
}

function writePulse(orchestra: Orchestra, bar: number, start: number) {
  const [bass] = CHORDS[bar], isPeak = bar >= PEAK;
  PULSE.forEach((note, i) => {
    const at = start + (i / 2) * BEAT, volume = (i % 4 === 0 ? 0.1 : i % 2 ? 0.055 : 0.07) * (isPeak ? 1.25 : 1);
    orchestra.spiccato(at, CHORDS[bar][note], volume);
    if (isPeak) orchestra.spiccato(at, bass + 12, volume * 0.7);
  });
}

/** Dibuka piano, horn membawa melodi, seluruh orkestra naik ke puncak, lalu kembali ke piano. */
function writeMenuBar(orchestra: Orchestra, bar: number, start: number) {
  const chord = CHORDS[bar], [bass, ...notes] = chord;
  const isPeak = bar >= PEAK && bar < OUTRO, isQuiet = bar < THEME || bar >= OUTRO;
  ARPEGGIO.forEach((note, i) => orchestra.piano(start + (i / 2) * BEAT, chord[note] + (isQuiet ? 12 : 0), (isQuiet ? 0.15 : 0.085) * (i % 4 ? 0.75 : 1)));
  orchestra.piano(start, raise(bass), 0.16);
  for (const midi of notes) orchestra.strings(start, midi, BAR - 0.5, isPeak ? 0.03 : isQuiet ? 0.018 : 0.022);
  if (bar >= 2 && bar < OUTRO + 2) orchestra.bass(start, bass, BAR - 0.2, isPeak ? 0.12 : 0.085);
  if (bar >= PEAK && bar < OUTRO + 2) for (const midi of notes.slice(1)) orchestra.choir(start, midi, BAR - 0.4, isPeak ? 0.07 : 0.04);
  writeMelody(orchestra, bar, start);
  if (bar >= BUILD && bar < OUTRO) { writePulse(orchestra, bar, start); writeDrums(orchestra, bar, start); }
  if (bar === OUTRO - 1) PIANO_RUN.forEach((midi, i) => orchestra.piano(start + (2 + i / 4) * BEAT, midi, 0.1));
}

const FLIGHT_CHORDS: readonly Chord[] = [D, G, D, A, D, A_C, BM, G, G, A, D, D];
/** Piano dan gesekan senar yang tipis, supaya suara mesin tetap jelas. */
function writeFlightBar(orchestra: Orchestra, bar: number, start: number) {
  const chord = FLIGHT_CHORDS[bar], [, ...notes] = chord;
  [1, 2, 3, 4].forEach((note, beat) => orchestra.piano(start + beat * BEAT, chord[note] + 12, beat ? 0.11 : 0.15));
  for (const midi of notes) orchestra.strings(start, midi, BAR - 0.5, 0.014);
  if (bar >= THEME && bar < BUILD) playLine(TUNE[bar - THEME], start, (at, midi, length) => orchestra.violins(at, midi, length, 0.035));
}

/** Tangga naik ke nada puncak lagu, ditutup satu akor penuh. */
function writeLandingBar(orchestra: Orchestra, bar: number, start: number) {
  if (bar > 0) return;
  const close = start + BEAT, length = 4 * BEAT, [bass, ...notes] = D;
  [76, 78, 79, 81].forEach((midi, i) => {
    const at = start + (i / 4) * BEAT;
    orchestra.violins(at, midi, BEAT * 0.24, 0.08); orchestra.horn(at, midi - 12, BEAT * 0.24, 0.13, 1.6); orchestra.piano(at, midi, 0.12);
  });
  orchestra.violins(close, 86, length, 0.08); orchestra.violins(close, 78, length, 0.05); orchestra.horn(close, 74, length, 0.15, 1.6);
  for (const midi of notes) { orchestra.strings(close, midi, length, 0.03); orchestra.choir(close, midi, length, 0.05); orchestra.piano(close, midi + 12, 0.1); }
  orchestra.bass(close, bass, length, 0.12);
  orchestra.timpani(close, raise(bass), 0.3); orchestra.drum(close, 0.3); orchestra.crash(close, 0.14);
}

export const SONGS: Record<SongPart, Song> = {
  menu: { bars: CHORDS.length, isLooping: true, writeBar: writeMenuBar },
  flight: { bars: FLIGHT_CHORDS.length, isLooping: false, writeBar: writeFlightBar },
  landing: { bars: 2, isLooping: false, writeBar: writeLandingBar },
};
