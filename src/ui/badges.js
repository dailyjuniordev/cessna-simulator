/** Bintang, stempel bandara, dan isi buku log. Semua teks dari data dimasukkan sebagai teks. */
import { MAX_STARS, PATH } from '../game/Progress.ts';
import { el } from './dom.js';

const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';
const STAMP_INK = ['#d6293b', '#2f6bff', '#14a37f', '#6a3df0', '#e8590c'];

/** Deretan bintang; yang diraih diberi kelas `on`. @param {number} count */
export function starIcons(count, max = MAX_STARS, className = 'stars') {
  const row = el('span', { className, role: 'img', 'aria-label': `${count} dari ${max} bintang` });
  for (let i = 0; i < max; i++) {
    const star = el('i', { className: i < count ? 'on' : '' });
    star.innerHTML = STAR;
    star.style.setProperty('--i', String(i));
    row.append(star);
  }
  return row;
}

const date = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Hasil misi: bintang besar lalu hadiah yang baru didapat.
 * @param {{stars:number, gained:number, unlocked:string|null}|null} outcome @param {{unlockedName?:string, stampName?:string, streak?:number}} rewards
 */
export function missionRewards(outcome, { unlockedName, stampName, streak = 0 }) {
  const parts = [];
  if (outcome) parts.push(el('div', { className: 'result-stars' }, starIcons(outcome.stars, MAX_STARS, 'stars big'), el('p', { textContent: outcome.stars ? `${outcome.stars} bintang${outcome.gained ? `, +${outcome.gained} baru` : ''}` : 'Belum dapat bintang. Coba lagi!' })));
  const items = [];
  if (unlockedName) items.push(el('li', { className: 'reward unlock' }, el('b', { textContent: 'Misi baru terbuka' }), unlockedName));
  if (streak) items.push(el('li', { className: 'reward streak' }, el('b', { textContent: 'Tantangan harian selesai' }), streak > 1 ? `Rentetan ${streak} hari berturut-turut` : 'Hari pertama rentetanmu. Kembali besok!'));
  if (stampName) items.push(el('li', { className: 'reward stamp-new' }, el('b', { textContent: 'Stempel baru di paspor' }), stampName));
  if (items.length) parts.push(el('ul', { className: 'rewards' }, ...items));
  return parts;
}

/** @param {{code:string, name:string, city:string}} airport @param {{first:string, count:number, best:number}|null} stamp @param {number} index */
function stampCard(airport, stamp, index) {
  const card = el('li', { className: stamp ? 'stamp on' : 'stamp' },
    el('b', { textContent: airport.code }), el('span', { className: 'stamp-name', textContent: airport.name }), el('small', { textContent: stamp ? `${date(stamp.first)} · ${stamp.count}× mendarat` : airport.city }));
  card.style.setProperty('--ink', STAMP_INK[index % STAMP_INK.length]);
  card.style.setProperty('--tilt', `${((index * 7) % 9) - 4}deg`);
  return card;
}

/**
 * Buku log pilot: statistik, jalur belajar, dan paspor bandara.
 * @param {import('../game/Progress.ts').Progress} progress @param {Array<{code:string, name:string, city:string}>} airports
 */
export function logbookBody(progress, airports) {
  const { log } = progress, stamped = airports.filter((airport) => progress.stamp(airport.code)).length;
  const stat = (label, value, unit = '') => el('div', {}, el('dt', { textContent: label }), el('dd', {}, value, unit ? el('small', { textContent: ` ${unit}` }) : ''));
  const hours = Math.floor(log.seconds / 3600), minutes = Math.floor(log.seconds / 60) % 60;
  return [
    el('dl', { className: 'log-stats' },
      hours ? stat('Jam terbang', String(hours), `j ${minutes} mnt`) : stat('Jam terbang', String(minutes), 'mnt'), stat('Penerbangan', String(log.flights)), stat('Pendaratan', String(log.landings)),
      log.smoothestFpm === null ? stat('Terhalus', '–') : stat('Terhalus', String(log.smoothestFpm), 'kaki/mnt'), stat('Nilai tertinggi', log.bestScore ? String(log.bestScore) : '–'), stat('Kecelakaan', String(log.crashes)),
      stat('Rentetan harian', String(log.longestStreak), 'hari terpanjang')),
    el('h3', {}, 'Jalur belajar ', el('span', { className: 'h3-meta', textContent: `${progress.pathDone}/${PATH.length} misi` }), starIcons(1, 1, 'stars solo'), el('span', { className: 'h3-meta', textContent: `${progress.starTotal}/${PATH.length * MAX_STARS}` })),
    el('h3', {}, 'Paspor bandara ', el('span', { className: 'h3-meta', textContent: `${stamped}/${airports.length} stempel` })),
    el('p', { className: 'brief-free', textContent: 'Mendarat di landasan lalu berhenti untuk mendapat stempel. Terbang bebas juga dihitung.' }),
    el('ul', { className: 'passport' }, ...airports.map((airport, i) => stampCard(airport, progress.stamp(airport.code), i))),
  ];
}
