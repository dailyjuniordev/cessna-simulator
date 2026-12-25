/** Nama pemain di papan peringkat: aturan bentuk dan saringan kata. Dipakai game dan server papan peringkat. */
export const NAME_MIN = 2, NAME_MAX = 16;

/** Dilarang di mana pun dalam satu kata, termasuk dengan imbuhan. Hanya kata yang tidak muncul di dalam nama wajar. */
const BANNED_PARTS = [
  'kontol', 'kntl', 'memek', 'ngentot', 'ngentod', 'entot', 'jembut', 'bangsat', 'bajingan', 'anjing', 'anjir', 'anjrit', 'goblok', 'goblog', 'tolol',
  'jancok', 'jancuk', 'dancok', 'cukimai', 'pukimak', 'pantek', 'pelacur', 'lonte', 'ngewe', 'bokep', 'kampret', 'keparat', 'brengsek', 'kehed', 'bencong',
  'fuck', 'motherf', 'bitch', 'asshole', 'cunt', 'nigger', 'nigga', 'faggot', 'whore', 'slut', 'porn', 'penis', 'vagina', 'hitler', 'bastard', 'dickhead',
];

/** Dilarang hanya sebagai kata utuh, karena juga bagian nama wajar seperti Asuka, Santai, Nazira, atau Dickson. */
const BANNED_WORDS = [
  'asu', 'tai', 'taik', 'babi', 'monyet', 'pepek', 'puki', 'perek', 'jablay', 'itil', 'titit', 'coli', 'ewe', 'silit', 'bego', 'idiot', 'banci', 'kimak', 'ajg', 'anjg', 'anj', 'bgst', 'mmk', 'jnck',
  'shit', 'dick', 'cock', 'pussy', 'ass', 'sex', 'seks', 'rape', 'nazi', 'fag', 'cum', 'tits', 'boobs', 'fck', 'fuk', 'admin', 'moderator',
];

/** Angka yang biasa dipakai sebagai pengganti huruf. */
const LOOKALIKES: Record<string, string> = { a: '4', b: '8', e: '3', g: '69', i: '1', l: '1', o: '0', s: '5', t: '7', z: '2' };

/** Pola satu kata: huruf boleh diulang atau diganti angka yang mirip. */
const pattern = (word: string) => [...word].map((letter) => `[${letter}${LOOKALIKES[letter] ?? ''}]+`).join('');
const PART = new RegExp(BANNED_PARTS.map(pattern).join('|'));
const WHOLE = new RegExp(`^\\d*(?:${[...BANNED_PARTS, ...BANNED_WORDS].map(pattern).join('|')})\\d*$`);

/** Apakah nama memuat kata terlarang, juga bila dipisah spasi atau tanda baca. */
function isRude(name: string) {
  const words = name.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // Gabungan kata hanya dicocokkan utuh, supaya "Bang Satria" dan "Rian Jingga" tetap boleh.
  return words.some((word, start) => PART.test(word) || words.slice(start).some((_, i) => WHOLE.test(words.slice(start, start + i + 1).join(''))));
}

export type NameCheck = { name: string; problem: null } | { name: null; problem: string };

/** Rapikan spasi, lalu periksa nama. `problem` adalah pesan untuk pemain. */
export function checkName(input: string): NameCheck {
  const name = input.normalize('NFKC').trim().replace(/\s+/g, ' '), length = [...name].length;
  const reject = (problem: string) => ({ name: null, problem });
  if (length < NAME_MIN || length > NAME_MAX) return reject(`Nama harus ${NAME_MIN} sampai ${NAME_MAX} huruf.`);
  if (!/^[\p{Script=Latin}\d .'_-]+$/u.test(name) || !/\p{L}/u.test(name)) return reject('Pakai huruf, angka, spasi, titik, atau tanda hubung saja.');
  if (isRude(name)) return reject('Nama itu tidak bisa dipakai. Coba nama lain.');
  return { name, problem: null };
}
