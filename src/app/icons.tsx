/** Ikon SVG 24×24 untuk menu. */
import { PLANE_PATH } from '../config/theme.ts';

const LOCK_PATH = 'M7 10V7a5 5 0 0 1 10 0v3h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2 0h6V7a3 3 0 0 0-6 0z';

/** Ikon kecil pengganti emoji, berisi warna teks (currentColor) seperti ikon menu lainnya. */
const GLYPHS = {
  lock: <path d={LOCK_PATH} />,
  unlock: <path d="M7 10V7a5 5 0 0 1 9.6-2l-1.9.8A3 3 0 0 0 9 7v3h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />,
  flame: <path d="M12 2c1 3.4 5.5 5.8 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1-4 2.3-5.3.2 1.7.9 2.8 2 3.3C10.4 8 10.6 5 12 2zm0 12.2c-.9 1-1.6 1.9-1.6 3a1.6 1.6 0 0 0 3.2 0c0-1.1-.7-2-1.6-3z" />,
  stamp: <path d="M9.5 3h5l-.7 7.5H17a2 2 0 0 1 2 2V16H5v-3.5a2 2 0 0 1 2-2h3.2zM5 18h14v2.5H5z" />,
  sun: <><circle cx="12" cy="12" r="4.2" /><path className="line" d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></>,
  trophy: <><path d="M7 3h10v6.5a5 5 0 0 1-10 0zM10.8 13.5h2.4V17h-2.4zM8 17h8v3.5H8z" /><path className="line" d="M7 5H3.5c0 3.5 1.2 5.3 4 5.5M17 5h3.5c0 3.5-1.2 5.3-4 5.5" /></>,
  pencil: <path d="M15.2 3.6l5.2 5.2L9 20.2 3 21l.8-6zM5.6 15.3l-.4 3.5 3.5-.4z" />,
  map: <path className="line" d="M3.5 6.5 9 4l6 2.5L20.5 4v13.5L15 20l-6-2.5L3.5 20zM9 4v13.5M15 6.5V20" />,
  checklist: <path className="line" d="M3 6.2l1.8 1.8L8 4.6M3 12.2 4.8 14 8 10.6M3 18.2 4.8 20 8 16.6M12 6.5h9M12 12.5h9M12 18.5h9" />,
  switches: <><path className="line" d="M3 7h9M19 7h2M3 17h2M12 17h9" /><circle cx="15.5" cy="7" r="3" /><circle cx="8.5" cy="17" r="3" /></>,
  gauge: <><path className="line" d="M5 18.5a9 9 0 1 1 14 0M12 13.5l4-4.5" /><circle cx="12" cy="13.5" r="2" /></>,
  camera: <><path className="line" d="M8.6 5h6.8l1.4 2.3H20a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8.3a1 1 0 0 1 1-1h3.2z" /><circle className="line" cx="12" cy="13" r="3.3" /></>,
  pause: <><rect x="6" y="4.5" width="4.2" height="15" rx="1.3" /><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.3" /></>,
  plus: <path className="line" d="M12 5v14M5 12h14" />,
  minus: <path className="line" d="M5 12h14" />,
  next: <path className="line" d="M9 5.5 15.5 12 9 18.5" />,
  back: <path className="line" d="M15 5.5 8.5 12l6.5 6.5" />,
} satisfies Record<string, React.ReactNode>;

export type GlyphName = keyof typeof GLYPHS;

export function Glyph({ name }: { name: GlyphName }) {
  return <svg className="glyph-icon" viewBox="0 0 24 24" aria-hidden="true">{GLYPHS[name]}</svg>;
}

export const PlaneIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={PLANE_PATH} /></svg>;
export const GearIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10.6 2h2.8l.5 2.6 1.9.8 2.2-1.5 2 2-1.5 2.2.8 1.9 2.6.5v2.8l-2.6.5-.8 1.9 1.5 2.2-2 2-2.2-1.5-1.9.8-.5 2.6h-2.8l-.5-2.6-1.9-.8-2.2 1.5-2-2 1.5-2.2-.8-1.9L2 13.4v-2.8l2.6-.5.8-1.9-1.5-2.2 2-2 2.2 1.5 1.9-.8zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" fillRule="evenodd" />
  </svg>
);

/** Isi ikon tiap misi dan dua warna gradasi kotaknya. */
const MISSION_ICONS: Record<string, { colors: [string, string]; art: React.ReactNode }> = {
  perdana: { colors: ['#ffb341', '#ff6a3d'], art: <><path d="M3 21h18" className="line" /><path d={PLANE_PATH} transform="rotate(50 12 12) scale(.82) translate(2.6 1)" /></> },
  mendarat: { colors: ['#5ec8ff', '#2f6bff'], art: <><path d="M3 21h18" className="line" /><path d={PLANE_PATH} transform="rotate(130 12 12) scale(.82) translate(2.6 2)" /></> },
  'angin-samping': { colors: ['#7ee3b5', '#14a37f'], art: <path className="line" d="M3 8h10.5a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7" /> },
  'mesin-mati': { colors: ['#ff8a80', '#d6293b'], art: <path className="line" d="M12 3v8M6.4 6.6a8 8 0 1 0 11.2 0" /> },
  lintas: { colors: ['#c79bff', '#6a3df0'], art: <><circle cx="5" cy="18" r="2.2" /><circle cx="19" cy="6" r="2.2" /><path className="line dash" d="M6.5 16.5C10 14 8 10 12 10s4-2 5.5-2.5" /></> },
  malam: { colors: ['#4b5a9c', '#141a3d'], art: <><path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10z" /><path d="M17 3l.6 1.6L19 5l-1.4.5L17 7l-.6-1.5L15 5l1.4-.4z" /></> },
  ils: { colors: ['#a9bccb', '#43586a'], art: <><circle className="line" cx="12" cy="12" r="8.5" /><path className="line" d="M10.5 4v16M4 13.5h16" /></> },
  'batal-mendarat': { colors: ['#ffc46b', '#c2447a'], art: <path className="line" d="M3 21h18M3 8c4 7 9 9 12 5l4-7M14.5 6.5 19 6l1 4.5" /> },
  'turun-ijen': { colors: ['#8fe3c0', '#1f7d8c'], art: <path className="line" d="M2 6l4-3 3 4 11 10M20 11.5V17h-5.5M3 21h18" /> },
  'celah-merbabu': { colors: ['#b7d98a', '#4b7a3a'], art: <><path className="line" d="M1.5 19 6 8l4 11M14 19l4-13 4.5 13" /><path className="line dash" d="M12 21V5" /></> },
  'wisata-kawah': { colors: ['#ffb8a1', '#c4553b'], art: <><path className="line" d="M2 20 8.5 8l2 2.5h3l2-2.5L22 20z" /><path className="line" d="M10.5 6c0-1.5 1.5-1.5 1.5-3M13.5 6.5c0-1 1-1 1-2.2" /></> },
  'wisata-waduk': { colors: ['#8ed1fc', '#1f7fc4'], art: <path className="line" d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0" /> },
  'wisata-gunung': { colors: ['#ffe27a', '#e58a2b'], art: <><path className="line" d="M2 20 8.5 9l4 6 2.5-3.5L22 20z" /><circle cx="17" cy="6" r="2.6" /></> },
  'wisata-merapi': { colors: ['#ff9f7a', '#8f3b5c'], art: <><path className="line" d="M1.5 20 7 10.5l3.2 5M8.5 20l6-11h2L22.5 20z" /><path className="line" d="M15.5 6c0-1.6 1.8-1.6 1.8-3.4" /></> },
  'wisata-pesisir': { colors: ['#7fe0d6', '#1b8f9e'], art: <><path className="line" d="M3 17.5c3-3 6 3 9 0s6 3 9 0M4 13c3-5.5 8-7 16-7" /><circle cx="6.5" cy="6" r="2.4" /></> },
  'wisata-semeru': { colors: ['#ffd9a0', '#a4622f'], art: <><path className="line" d="M9 20l6-12h2.5L23 20M1.5 20l3.5-6h4l2 3.2M1 20h22" /><path className="line" d="M16.3 5.2c0-1.4 1.6-1.4 1.6-3" /></> },
  'wisata-ijen': { colors: ['#f3ec86', '#2a9a92'], art: <><path className="line" d="M2 20 7 7l2.5 3h5L17 7l5 13z" /><path className="line" d="M7.5 15c1.5-1.5 3 1.5 4.5 0s3 1.5 4.5 0" /></> },
  harian: { colors: ['#ffd76a', '#f0873a'], art: <><circle cx="12" cy="12" r="4.2" /><path className="line" d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8" /></> },
  bebas: { colors: ['#d8f06a', '#5bb83a'], art: <><circle className="line" cx="12" cy="12" r="9" /><path d="M15.8 8.2 13.4 13.4 8.2 15.8 10.6 10.6z" /></> },
};

export function MissionIcon({ id }: { id: string }) {
  const { colors, art } = MISSION_ICONS[id] ?? MISSION_ICONS.bebas;
  return (
    <span className="mission-icon" aria-hidden="true" style={{ '--from': colors[0], '--to': colors[1] } as React.CSSProperties}>
      <svg viewBox="0 0 24 24">{art}</svg>
      <span className="lock-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={LOCK_PATH} /></svg></span>
    </span>
  );
}

export const ScribbleArrow = () => (
  <svg className="scribble-arrow" viewBox="0 0 60 40" aria-hidden="true"><path d="M4 6c14-4 34 2 42 22" /><path d="M38 24l8 5 2-9" /></svg>
);
